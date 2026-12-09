-- Playdeck: Realtime and moves from the background (December 2026).
-- Run once on the database (as the owner), after Realtime is on for it, first as a dry run:
--   infaris-guard hosting db realtime set mdb6dfc753e178025e03172 --enabled true --auth-project ap_aezz4yyvolxeh8b4r1qo \
--     --tables '[{"schema":"public","table":"sk_messages"},{"schema":"public","table":"sk_rooms"},{"schema":"public","table":"sk_async"},{"schema":"public","table":"sk_cloud"}]'
--   infaris-guard hosting db change mdb6dfc753e178025e03172 --summary "<what it adds>" --file server/migrations/2026-12-realtime-background-moves.sql --dry-run
--   (then the same with --ack-risks --yes instead of --dry-run; add --org <workspaceId> if the database is in another workspace)
-- The same statements are in server/schema.sql, so re-running that file later is fine. Safe to run more than once.

-- ---------- Realtime ----------
-- The app (js/core/realtime.js) listens to inserts and updates of sk_messages, sk_rooms, sk_async and sk_cloud, only as a
-- signal: on a change it fetches the news through the usual sk_* functions right away, instead of waiting for the next
-- poll. Every change still passes the RLS of its table, so a player only hears about their own rooms, games and cloud rows.
-- Realtime channels are private: joining one needs a SELECT policy on realtime.messages. Playdeck's channels start with
-- 'pd:'. Only reading: there is no INSERT policy, so a client can't broadcast on these channels.
-- Skipped (without error) while Realtime is still off for the database: then there is no realtime schema yet.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'realtime') then
    drop policy if exists pd_realtime_read on realtime.messages;
    create policy pd_realtime_read on realtime.messages for select to authenticated
      using ((select realtime.topic()) like 'pd:%');
  end if;
end $$;;

-- ---------- At your pace: a move from the service worker ----------
-- A move made without a connection waits in the app's outbox. Where the browser supports Background Sync the service
-- worker sends it as soon as there is a connection again, also with the app closed. The service worker has no token
-- (like sk_async_inbox), so this works with the player's id and secret, checked inside the function: hence SECURITY
-- DEFINER. The secret already lets its holder take over the player (sk_claim), so this gives it no new power.
-- Idempotent: a move the server already has (sent before, the answer got lost) counts as sent.
create or replace function sk_async_move_secret(p_id uuid, p_secret text, p_game uuid, p_n integer, p_move jsonb, p_next integer, p_winner integer)
returns json
language plpgsql security definer set search_path = public as $$
declare a sk_async; seat int;
begin
  if p_id is null or coalesce(p_secret, '') = ''
    or not exists (select 1 from sk_players where id = p_id and secret_hash = encode(digest(p_secret, 'sha256'), 'hex')) then
    raise exception 'unauthorized' using errcode = '28000';
  end if;
  select * into a from sk_async where id = p_game and (p0 = p_id or p1 = p_id) for update;
  if not found then raise exception 'game not found'; end if;
  if p_n < a.n and a.moves -> p_n = p_move then return json_build_object('n', a.n, 'sent', true); end if;
  if a.status <> 'active' then raise exception 'game not active'; end if;
  seat := case when a.p0 = p_id then 0 else 1 end;
  if a.turn <> seat then raise exception 'not your turn'; end if;
  if p_n <> a.n then raise exception 'out of sync'; end if;
  if pg_column_size(p_move) > 2048 then raise exception 'move too large'; end if;
  if p_next not in (0, 1) or (p_winner is not null and p_winner not in (-1, 0, 1)) then raise exception 'invalid'; end if;
  update sk_async set moves = moves || jsonb_build_array(p_move), n = n + 1, turn = p_next,
    status = case when p_winner is null then 'active' else 'done' end, winner = p_winner, updated_at = now(),
    seen0 = case when seat = 0 then n + 1 else seen0 end, seen1 = case when seat = 1 then n + 1 else seen1 end
  where id = a.id;
  return json_build_object('n', a.n + 1, 'sent', true);
end $$;;
revoke all on function sk_async_move_secret(uuid, text, uuid, integer, jsonb, integer, integer) from public;;
grant execute on function sk_async_move_secret(uuid, text, uuid, integer, jsonb, integer, integer) to anon, authenticated;;
