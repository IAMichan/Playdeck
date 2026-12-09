-- Playdeck: games made with Build with AI in the gallery, only after they pass three tests (December 2026).
-- Needs 2026-12-creations.sql and 2026-12-ai-builder.sql first. A fresh install gets it from server/schema.sql.
-- Run once on the database (as the owner), first as a dry run:
--   infaris-guard hosting db change mdb6dfc753e178025e03172 --summary "<what it adds>" --file server/migrations/2026-12-ai-gallery.sql --dry-run
--   (then the same with --ack-risks --yes instead of --dry-run; add --org <workspaceId> if the database is in another workspace)
-- Then expose sk_ai_publish (authenticated) and sk_ai_game (anon, authenticated) in the Data API, and give the
-- database and the game-builder function the same publish secret (server/README.md, "game-builder setup", step 4).
-- The same statements are in server/schema.sql, so re-running that file later is fine. Safe to run more than once.

-- ---------- AI games in the gallery ----------
-- An AI game is a creation (sk_creations) with game 'ai' and check 'tested': plays, likes, reports, hiding after
-- reports and the gallery work as for puzzles and maps. Its HTML lives in sk_creation_html. Before a game goes up:
--   1. the app runs it in the sandbox: it starts, shows something, responds to taps and keys, and has no errors,
--   2. the maker played this version to the end (window.playdeck.gameOver) on their device,
--   3. the game-builder function had an AI read the code and texts (suitable for everyone, no personal data, no
--      links out, nothing hidden). Only when that passes does the function hand out a ticket: an HMAC over the
--      SHA-256 of the exact HTML, the user and an expiry time, with a secret only it and this database know.
-- sk_ai_publish checks the ticket, so a game can't reach the gallery without the content check, and the HTML can't be
-- changed after it. 1 and 2 run in the app (the server can't run a browser); their result goes along as the proof and
-- must say both passed. Players can't write these rows themselves: the insert policy keeps 'ai' out and only
-- sk_ai_publish (SECURITY DEFINER, it needs the secret) inserts them. At most 5 AI games a day per user.
alter table sk_creations drop constraint if exists sk_creations_check_kind_check;;
alter table sk_creations add constraint sk_creations_check_kind_check check (check_kind in ('unique', 'beaten', 'valid', 'tested'));;
drop policy if exists sk_creations_insert on sk_creations;;
create policy sk_creations_insert on sk_creations for insert to authenticated with check (
  owner_id = (select auth.uid()) and status = 'public' and not reviewed and game <> 'ai' and check_kind <> 'tested'
  and exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid()) and p.registered));;

create table if not exists sk_creation_html (
  creation_id uuid primary key references sk_creations(id) on delete cascade,
  html text not null check (char_length(html) between 50 and 409600),
  sha text not null check (sha ~ '^[0-9a-f]{64}$')
);;
create index if not exists sk_creation_html_sha on sk_creation_html (sha);;
alter table sk_creation_html enable row level security;;
revoke all on sk_creation_html from anon, authenticated;;

-- the shared secret for the tickets: set it once, the same value as PUBLISH_SECRET of the game-builder function
--   insert into sk_ai_keys (k, v) values ('publish', '<64 random hex characters>') on conflict (k) do update set v = excluded.v;
create table if not exists sk_ai_keys (k text primary key, v text not null check (char_length(v) >= 32));;
alter table sk_ai_keys enable row level security;;
revoke all on sk_ai_keys from anon, authenticated;;

-- publish an AI game; returns { id, code }. p_test: what the app's tests found, e.g.
-- { "v": 3, "works": true, "played": true, "seen": true, "changed": true, "errors": 0 }
create or replace function sk_ai_publish(p_id uuid, p_title text, p_html text, p_test jsonb, p_ticket text) returns json
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := (select auth.uid()); v_secret text; v_exp bigint; v_sha text; v_code text; v_id uuid; i integer := 0;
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
  select v into v_secret from sk_ai_keys where k = 'publish';
  if v_secret is null then raise exception 'not configured'; end if;
  if p_ticket is null or p_ticket !~ '^[0-9]{10}\.[0-9a-f]{64}$' then raise exception 'not reviewed'; end if;
  v_exp := split_part(p_ticket, '.', 1)::bigint;
  if v_exp < extract(epoch from now()) then raise exception 'review expired'; end if;
  v_sha := encode(digest(convert_to(p_html, 'UTF8'), 'sha256'), 'hex');
  if encode(hmac(convert_to(v_sha || '.' || v_uid::text || '.' || v_exp::text, 'UTF8'), convert_to(v_secret, 'UTF8'), 'sha256'), 'hex')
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
  values (v_code, 'ai', p_id, v_uid, btrim(p_title), jsonb_build_object('v', 1, 'kb', round(char_length(p_html) / 1024.0)), 'tested', p_test)
  returning id into v_id;
  insert into sk_creation_html (creation_id, html, sha) values (v_id, p_html, v_sha);
  return json_build_object('id', v_id, 'code', v_code);
end $$;;

-- the HTML of a public AI game, by its code (also a hidden one: a link someone shared keeps working, as with sk_creation_get)
create or replace function sk_ai_game(p_code text) returns json
language sql security definer set search_path = public stable as $$
  select json_build_object('code', c.code, 'html', h.html)
  from sk_creations c join sk_creation_html h on h.creation_id = c.id
  where c.code = p_code and c.status = 'public' and c.game = 'ai'
$$;;

-- rename: the title of an AI game was part of the content check, so it stays as it was checked
create or replace function sk_creation_update(p_id uuid, p_code text, p_title text, p_delete boolean) returns json
language plpgsql security invoker set search_path = public as $$
begin
  perform sk_me(p_id);
  update sk_creations set
    title = case when game = 'ai' then title else coalesce(nullif(btrim(p_title), ''), title) end,
    status = case when p_delete then 'deleted' else status end
  where code = p_code and owner_id = (select auth.uid()) and status = 'public';
  if not found then raise exception 'not found'; end if;
  return json_build_object('ok', true);
end $$;;

revoke all on function sk_ai_publish(uuid, text, text, jsonb, text) from public, anon;;
grant execute on function sk_ai_publish(uuid, text, text, jsonb, text) to authenticated;;
revoke all on function sk_ai_game(text) from public;;
grant execute on function sk_ai_game(text) to anon, authenticated;;
