-- Playdeck: the icon of an AI game goes into the gallery with it (December 2026).
-- Needs 2026-12-ai-gallery.sql first. A fresh install gets it from server/schema.sql.
-- Run once on the database (as the owner), first as a dry run:
--   infaris-guard hosting db change mdb6dfc753e178025e03172 --summary "AI game icons in the gallery" --file server/migrations/2026-12-ai-gallery-icon.sql --dry-run
--   (then the same with --ack-risks --yes instead of --dry-run; add --org <workspaceId> if the database is in another workspace)
-- Then expose the new sk_ai_publish (six arguments, authenticated) in the Data API, next to the one with five.
-- Deploy the game-builder function at the same time: its tickets for a game with an icon cover the icon too.
-- The same statements are in server/schema.sql, so re-running that file later is fine. Safe to run more than once.

-- publish an AI game; returns { id, code }. p_test: what the app's tests found, e.g.
-- { "v": 3, "works": true, "played": true, "seen": true, "changed": true, "errors": 0 }
-- p_art: the game's icon or null, { "type": "svg" | "emoji", "data": "..." } (server/functions/game-builder/icon.js).
-- The reviewer judged it too, and the ticket covers it: the HMAC is then over "<sha html>.<sha 'type:data'>.<user>.<expiry>".
-- It goes into data.art; the app shows an SVG only as an image, never as markup. A photo never comes here.
create or replace function sk_ai_publish(p_id uuid, p_title text, p_html text, p_test jsonb, p_ticket text, p_art jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := (select auth.uid()); v_secret text; v_exp bigint; v_sha text; v_art text; v_art_sha text; v_code text; v_id uuid; i integer := 0;
begin
  perform sk_me(p_id);
  if not (select registered from sk_players where id = p_id) then
    raise exception 'sign in required' using errcode = '28000';
  end if;
  if (select count(*) from sk_creations where owner_id = v_uid and game = 'ai' and created_at > now() - interval '1 day') >= 5 then
    raise exception 'too many creations today';
  end if;
  if p_html is null or char_length(p_html) not between 50 and 409600 then raise exception 'invalid data'; end if;
  if p_title is null or char_length(btrim(p_title)) not between 2 and 40 then raise exception 'invalid title'; end if;
  if p_test is null or jsonb_typeof(p_test) <> 'object' or pg_column_size(p_test) >= 2048
    or (p_test ->> 'works') is distinct from 'true' or (p_test ->> 'played') is distinct from 'true' then
    raise exception 'not tested';
  end if;
  if p_art is not null and jsonb_typeof(p_art) <> 'null' then
    if jsonb_typeof(p_art) <> 'object' or coalesce(p_art ->> 'type', '') not in ('svg', 'emoji') or jsonb_typeof(p_art -> 'data') is distinct from 'string' then
      raise exception 'invalid icon';
    end if;
    v_art := p_art ->> 'data';
    if (p_art ->> 'type') = 'svg' and (char_length(v_art) > 16384 or v_art !~ '^<svg xmlns="http://www.w3.org/2000/svg"[^>]*>.*</svg>$'
      or v_art ~* '(script|href|[[:space:]]on[a-z]+[[:space:]]*=|foreignobject|<image|<style|javascript:)') then
      raise exception 'invalid icon';
    end if;
    if (p_art ->> 'type') = 'emoji' and (char_length(v_art) not between 1 and 16 or v_art ~ '[<>"''&\\]') then
      raise exception 'invalid icon';
    end if;
    v_art_sha := encode(digest(convert_to((p_art ->> 'type') || ':' || v_art, 'UTF8'), 'sha256'), 'hex');
  end if;
  select v into v_secret from sk_ai_keys where k = 'publish';
  if v_secret is null then raise exception 'not configured'; end if;
  if p_ticket is null or p_ticket !~ '^[0-9]{10}\.[0-9a-f]{64}$' then raise exception 'not reviewed'; end if;
  v_exp := split_part(p_ticket, '.', 1)::bigint;
  if v_exp < extract(epoch from now()) then raise exception 'review expired'; end if;
  v_sha := encode(digest(convert_to(p_html, 'UTF8'), 'sha256'), 'hex');
  if encode(hmac(convert_to(v_sha || coalesce('.' || v_art_sha, '') || '.' || v_uid::text || '.' || v_exp::text, 'UTF8'), convert_to(v_secret, 'UTF8'), 'sha256'), 'hex')
    <> split_part(p_ticket, '.', 2) then
    raise exception 'not reviewed';
  end if;
  -- the same game twice: point to the one that is already up
  select c.code into v_code from sk_creation_html h join sk_creations c on c.id = h.creation_id
    where h.sha = v_sha and c.owner_id = v_uid and c.status = 'public' limit 1;
  if v_code is not null then raise exception 'already published %', v_code; end if;
  -- someone else's game from the gallery, unchanged (a remix must be changed first)
  if exists (select 1 from sk_creation_html h join sk_creations c on c.id = h.creation_id where h.sha = v_sha and c.status = 'public') then
    raise exception 'copy of a gallery game';
  end if;
  loop
    v_code := lower(substr(translate(encode(gen_random_bytes(8), 'base64'), '+/=ILOilo01', ''), 1, 7));
    exit when length(v_code) = 7 and not exists (select 1 from sk_creations where code = v_code);
    i := i + 1;
    if i > 20 then raise exception 'no code'; end if;
  end loop;
  insert into sk_creations (code, game, player_id, owner_id, title, data, check_kind, proof)
  values (v_code, 'ai', p_id, v_uid, btrim(p_title), jsonb_strip_nulls(jsonb_build_object('v', 1, 'kb', round(char_length(p_html) / 1024.0),
    'art', case when v_art_sha is null then null else jsonb_build_object('type', p_art ->> 'type', 'data', v_art) end)), 'tested', p_test)
  returning id into v_id;
  insert into sk_creation_html (creation_id, html, sha) values (v_id, p_html, v_sha);
  return json_build_object('id', v_id, 'code', v_code);
end $$;;

-- without an icon (apps from before the icon): the same, with p_art null. Two functions instead of a default, so the
-- Data API never has to choose between them.
create or replace function sk_ai_publish(p_id uuid, p_title text, p_html text, p_test jsonb, p_ticket text) returns json
language sql security invoker set search_path = public as $$
  select sk_ai_publish(p_id, p_title, p_html, p_test, p_ticket, null::jsonb)
$$;;

revoke all on function sk_ai_publish(uuid, text, text, jsonb, text) from public, anon;;
grant execute on function sk_ai_publish(uuid, text, text, jsonb, text) to authenticated;;
revoke all on function sk_ai_publish(uuid, text, text, jsonb, text, jsonb) from public, anon;;
grant execute on function sk_ai_publish(uuid, text, text, jsonb, text, jsonb) to authenticated;;
