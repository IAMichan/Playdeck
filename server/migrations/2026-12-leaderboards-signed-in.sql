-- Playdeck: leaderboards only for signed-in players (December 2026).
-- Without signing in you can read the leaderboards (the app shows your own place on your device only), but
-- your results are not on them. Run once on the database (as the owner), first as a dry run:
--   infaris-guard hosting db change mdb6dfc753e178025e03172 --summary "<what it adds>" --file server/migrations/2026-12-leaderboards-signed-in.sql --dry-run
--   (then the same with --ack-risks --yes instead of --dry-run; add --org <workspaceId> if the database is in another workspace)
-- The same statements are in server/schema.sql, so re-running that file later is fine. Safe to run more than once.

-- ---------- leaderboards: only signed-in players ----------
-- Without signing in you play with an anonymous Infaris account: you can play online and read leaderboards,
-- but you are not on them. "registered" follows the token of whoever last wrote the player (sk_me runs on
-- every call, so it is current); a trigger sets it, the client cannot. Signed in means: the token is not
-- marked anonymous, and it carries an email address or the user keeps progress in the cloud (sk_cloud, only
-- for signed-in users). So it holds whether or not the token carries is_anonymous.
-- Without JWT claims (the owner running a migration or backfill) the statement decides.
alter table sk_players add column if not exists registered boolean not null default false;;
create or replace function sk_players_registered() returns trigger
language plpgsql security invoker set search_path = public as $$
declare c jsonb := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
begin
  if c is null then return new; end if;
  new.registered := not coalesce((c ->> 'is_anonymous')::boolean, false)
    and (coalesce(c ->> 'email', '') <> '' or exists (select 1 from sk_cloud where user_id = new.owner_id and new.owner_id = (select auth.uid())));
  return new;
end $$;;
drop trigger if exists sk_players_registered on sk_players;;
create trigger sk_players_registered before insert or update on sk_players for each row execute function sk_players_registered();;

-- the board readers need the new column
grant select (id, name, avatar, friend_code, xp, level, created_at, last_seen, registered) on sk_players to anon;;
grant select (id, name, avatar, friend_code, xp, level, created_at, last_seen, owner_id, registered) on sk_players to authenticated;;

-- players of users who keep progress in the cloud are signed in (the rest follow on their next call)
update sk_players set registered = true where not registered and owner_id in (select user_id from sk_cloud);;

create or replace function sk_submit_daily(p_id uuid, p_game text, p_day date, p_win boolean, p_score integer, p_hints integer) returns json
language plpgsql security invoker set search_path = public as $$
begin
  perform sk_me(p_id);
  -- leaderboards are for signed-in players only (an anonymous account sees them, but is not on them);
  -- sk_me just updated the player, so the trigger has set registered from this caller's token
  if not (select registered from sk_players where id = p_id) then
    raise exception 'sign in required' using errcode = '28000';
  end if;
  if p_day < current_date - 1 or p_day > current_date + 1 then raise exception 'invalid day'; end if;
  insert into sk_daily (player_id, game, day, win, score, hints)
  values (p_id, p_game, p_day, p_win, p_score, greatest(coalesce(p_hints, 0), 0))
  on conflict do nothing;
  return json_build_object('ok', true);
end $$;;

-- leaderboard of a daily challenge; p_better = 'min' or 'max'
create or replace function sk_daily_board(p_game text, p_day date, p_better text, p_limit integer default 50)
returns table (rank bigint, name text, avatar text, score integer, hints integer, friend_code text)
language sql security invoker set search_path = public stable as $$
  select row_number() over (order by case when p_better = 'min' then d.score end asc, case when p_better = 'max' then d.score end desc, d.hints, d.created_at),
         pl.name, pl.avatar, d.score, d.hints, pl.friend_code
  from sk_daily d join sk_players pl on pl.id = d.player_id
  where d.game = p_game and d.day = p_day and d.win and pl.registered
  order by 1 limit least(coalesce(p_limit, 50), 200)
$$;;

create or replace function sk_top_players(p_limit integer default 50)
returns table (rank bigint, name text, avatar text, level integer, xp integer)
language sql security invoker set search_path = public stable as $$
  select row_number() over (order by xp desc, created_at), name, avatar, level, xp
  from sk_players where last_seen > now() - interval '30 days' and registered
  order by xp desc, created_at limit least(coalesce(p_limit, 50), 200)
$$;;
