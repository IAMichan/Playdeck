-- Playdeck: growth (December 2026): anonymous weekly counts, notifications from groups and for makers.
-- Run once on the database (as the owner), first as a dry run:
--   infaris-guard hosting db change mdb6dfc753e178025e03172 --summary "Growth: counts, group and maker notifications" --file server/migrations/2026-12-growth.sql --dry-run
--   (then the same with --ack-risks --yes instead of --dry-run; add --org <workspaceId> if the database is in another workspace)
-- Then expose sk_push_prefs and sk_push_pref in the Data API (authenticated), and sk_push_groups (anon, like
-- sk_push_remind: it checks the push token itself). Deploy turn-push again afterwards: it calls sk_push_groups and knows
-- the new kinds. An older turn-push keeps working with this database (it skips what it does not know).
-- Do NOT expose sk_growth: only the owner reads it (infaris-guard hosting db sql <databaseId> --query "select sk_growth(12)",
-- or npm run growth). The same statements are in server/schema.sql, so re-running that file later is fine. Safe to run more than once.

-- ---------- notifications from groups and for makers ----------
-- New kinds in sk_push_queue: 'passed' (someone in your group passed you in XP this week), 'week' (Monday: last week's
-- winner of your group), 'gdaily' (evening: others in your group did today's daily challenge, you not yet), 'plays' and
-- 'likes' (your creation in the gallery reached 1, 5, 10, 25, … players or likes). title is the group name or the
-- creation's title, ref the creation's code, num the XP or the count. Only devices that already allowed notifications
-- get them (sk_push_subs), and every topic can be turned off in the app (sk_push_off, sk_push_pref).
alter table sk_push_queue add column if not exists title text;;
alter table sk_push_queue add column if not exists ref text;;
alter table sk_push_queue add column if not exists num integer;;
alter table sk_push_queue drop constraint if exists sk_push_queue_kind_check;;
alter table sk_push_queue add constraint sk_push_queue_kind_check check (kind in ('challenge', 'join', 'turn', 'resign', 'end', 'streak', 'passed', 'week', 'gdaily', 'plays', 'likes'));;

-- sk_push_take hands the new columns to turn-push (same signature; only the json gets three more fields)
create or replace function sk_push_take(p_token text, p_limit integer default 200) returns json
language plpgsql security definer set search_path = public as $$
declare v json; ids bigint[];
begin
  if p_token is null or not exists (select 1 from sk_push_config c where c.k = 'token_sha256' and c.v = encode(digest(p_token, 'sha256'), 'hex')) then
    raise exception 'unauthorized' using errcode = '28000';
  end if;
  delete from sk_push_queue where created_at < now() - interval '1 day';
  select array_agg(id) into ids from (select id from sk_push_queue order by id limit least(coalesce(p_limit, 200), 500) for update skip locked) q;
  if ids is null then return '[]'::json; end if;
  select coalesce(json_agg(json_build_object('id', q.id, 'game_id', q.game_id, 'game', q.game, 'kind', q.kind, 'from', q.from_name, 'result', q.result, 'streak', q.streak,
    'title', q.title, 'ref', q.ref, 'num', q.num,
    'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth) order by q.id), '[]'::json)
    into v from sk_push_queue q join sk_push_subs s on s.player_id = q.player_id where q.id = any(ids);
  delete from sk_push_queue where id = any(ids);
  return v;
end $$;;

-- what a player turned off: 'groups' (all groups), 'group:<id>' (one group) or 'made' (news about your creations).
-- A row means off; no row means on.
create table if not exists sk_push_off (
  player_id uuid not null references sk_players(id) on delete cascade,
  topic text not null check (topic ~ '^(groups|made|group:[0-9a-f-]{36})$'),
  created_at timestamptz not null default now(),
  primary key (player_id, topic)
);;
alter table sk_push_off enable row level security;;
drop policy if exists sk_push_off_own on sk_push_off;;
create policy sk_push_off_own on sk_push_off for all to authenticated
  using (exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid())))
  with check (exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid())));;
revoke all on sk_push_off from anon, authenticated;;
grant select, insert, delete on sk_push_off to authenticated;;

-- what was already sent once (one 'passed' per player per day, one weekly result per group and week, one message per
-- milestone of a creation). Only the SECURITY DEFINER functions below read and write it.
create table if not exists sk_push_once (
  player_id uuid not null references sk_players(id) on delete cascade,
  key text not null check (char_length(key) <= 120),
  created_at timestamptz not null default now(),
  primary key (player_id, key)
);;
create index if not exists sk_push_once_old on sk_push_once (created_at);;
alter table sk_push_once enable row level security;;
revoke all on sk_push_once from anon, authenticated;;

-- your settings: the topics you turned off
create or replace function sk_push_prefs(p_id uuid) returns json
language plpgsql security invoker set search_path = public as $$
begin
  perform sk_me(p_id);
  return json_build_object('off', coalesce((select json_agg(topic order by topic) from sk_push_off where player_id = p_id), '[]'::json));
end $$;;
revoke all on function sk_push_prefs(uuid) from public, anon;;
grant execute on function sk_push_prefs(uuid) to authenticated;;

-- turn one topic on or off
create or replace function sk_push_pref(p_id uuid, p_topic text, p_on boolean) returns json
language plpgsql security invoker set search_path = public as $$
begin
  perform sk_me(p_id);
  if p_topic is null or p_topic !~ '^(groups|made|group:[0-9a-f-]{36})$' then raise exception 'invalid topic'; end if;
  if coalesce(p_on, true) then
    delete from sk_push_off where player_id = p_id and topic = p_topic;
  else
    if (select count(*) from sk_push_off where player_id = p_id) >= 40 then raise exception 'too many topics'; end if;
    insert into sk_push_off (player_id, topic) values (p_id, p_topic) on conflict do nothing;
  end if;
  return sk_push_prefs(p_id);
end $$;;
revoke all on function sk_push_pref(uuid, text, boolean) from public, anon;;
grant execute on function sk_push_pref(uuid, text, boolean) to authenticated;;

-- 'passed': when your XP goes up (sk_update_profile), everyone in your groups whom you just passed in "XP this week"
-- hears it, at most once a day per person. Players of the same user (family profiles on one device) don't count.
create or replace function sk_push_passed() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_week date := date_trunc('week', current_date)::date; v_start integer; v_old integer; v_new integer;
begin
  if new.xp <= old.xp then return new; end if;
  select w.xp_start into v_start from sk_xp_week w where w.player_id = new.id and w.week = v_week;
  if v_start is null then return new; end if;
  v_old := greatest(old.xp - v_start, 0);
  v_new := greatest(new.xp - v_start, 0);
  with rivals as (
    select g.id as group_id, g.name as group_name, m.player_id, greatest(o.xp - w.xp_start, 0) as wk
    from sk_group_members me
    join sk_groups g on g.id = me.group_id
    join sk_group_members m on m.group_id = me.group_id and m.player_id <> new.id
    join sk_players o on o.id = m.player_id and o.owner_id is distinct from new.owner_id
    join sk_xp_week w on w.player_id = m.player_id and w.week = v_week
    where me.player_id = new.id
  ), due as (
    select distinct on (r.player_id) r.player_id, r.group_id, r.group_name
    from rivals r
    where r.wk > 0 and r.wk >= v_old and r.wk < v_new
      and exists (select 1 from sk_push_subs s where s.player_id = r.player_id)
      and not exists (select 1 from sk_push_off f where f.player_id = r.player_id and f.topic in ('groups', 'group:' || r.group_id))
      and not exists (select 1 from sk_push_once x where x.player_id = r.player_id and x.key = 'passed:' || current_date)
    order by r.player_id, r.wk desc
  ), marked as (
    insert into sk_push_once (player_id, key) select d.player_id, 'passed:' || current_date from due d
    on conflict do nothing returning player_id
  )
  insert into sk_push_queue (player_id, game_id, game, kind, from_name, title, num)
  select d.player_id, d.group_id, 'group', 'passed', new.name, d.group_name, v_new
  from due d join marked k on k.player_id = d.player_id;
  return new;
end $$;;
revoke all on function sk_push_passed() from public;;
drop trigger if exists sk_players_passed on sk_players;;
create trigger sk_players_passed after update of xp on sk_players for each row when (new.xp > old.xp) execute function sk_push_passed();;

-- 'plays' and 'likes': the maker hears when a creation reaches a milestone (the maker's own plays and likes don't count)
create or replace function sk_push_made() returns trigger
language plpgsql security definer set search_path = public as $$
declare c record; n integer; k text := case when tg_table_name = 'sk_creation_likes' then 'likes' else 'plays' end;
begin
  select x.id, x.code, x.title, x.game, x.player_id into c from sk_creations x where x.id = new.creation_id and x.status = 'public';
  if not found or c.player_id = new.player_id then return new; end if;
  if k = 'likes' then select count(*) into n from sk_creation_likes l where l.creation_id = c.id and l.player_id <> c.player_id;
  else select count(*) into n from sk_creation_plays p where p.creation_id = c.id and p.player_id <> c.player_id; end if;
  if n not in (1, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000) then return new; end if;
  if not exists (select 1 from sk_push_subs s where s.player_id = c.player_id)
    or exists (select 1 from sk_push_off f where f.player_id = c.player_id and f.topic = 'made') then return new; end if;
  insert into sk_push_once (player_id, key) values (c.player_id, k || ':' || c.id || ':' || n) on conflict do nothing;
  if not found then return new; end if;
  insert into sk_push_queue (player_id, game, kind, title, ref, num) values (c.player_id, c.game, k, c.title, c.code, n);
  return new;
end $$;;
revoke all on function sk_push_made() from public;;
drop trigger if exists sk_creation_plays_push on sk_creation_plays;;
create trigger sk_creation_plays_push after insert on sk_creation_plays for each row execute function sk_push_made();;
drop trigger if exists sk_creation_likes_push on sk_creation_likes;;
create trigger sk_creation_likes_push after insert on sk_creation_likes for each row execute function sk_push_made();;

-- Only for the edge function (with its token, like sk_push_remind), every minute after sk_push_remind:
-- * 'week': on Monday from 07:00 UTC, last week's winner of every group where at least two members earned XP, to
--   every member (result 1 for the winner). XP last week = XP at the start of this week (or now, for whoever hasn't
--   played yet this week) minus XP at the start of last week.
-- * 'gdaily': players with the evening reminder on (sk_reminders), after their hour, who haven't done a daily challenge
--   today and got no reminder yet: when at least two others in one of their groups did, they hear it (instead of
--   nothing; the streak reminder of sk_push_remind goes first and marks the day as sent).
-- Returns how many messages it queued.
create or replace function sk_push_groups(p_token text) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer := 0; m integer; v_week date := date_trunc('week', timezone('UTC', now()))::date;
begin
  if p_token is null or not exists (select 1 from sk_push_config c where c.k = 'token_sha256' and c.v = encode(digest(p_token, 'sha256'), 'hex')) then
    raise exception 'unauthorized' using errcode = '28000';
  end if;
  delete from sk_push_once where created_at < now() - interval '60 days';

  if extract(isodow from timezone('UTC', now())) = 1 and extract(hour from timezone('UTC', now())) >= 7 then
    with last as (
      select m.group_id, g.name as group_name, m.player_id, p.name,
        greatest(coalesce(wn.xp_start, p.xp) - wl.xp_start, 0) as wk
      from sk_group_members m
      join sk_groups g on g.id = m.group_id
      join sk_players p on p.id = m.player_id
      join sk_xp_week wl on wl.player_id = m.player_id and wl.week = v_week - 7
      left join sk_xp_week wn on wn.player_id = m.player_id and wn.week = v_week
    ), win as (
      select distinct on (l.group_id) l.group_id, l.group_name, l.player_id as winner, l.name, l.wk
      from last l
      where l.wk > 0 and (select count(*) from last x where x.group_id = l.group_id and x.wk > 0) >= 2
      order by l.group_id, l.wk desc, l.name
    ), due as (
      select w.*, m.player_id
      from win w join sk_group_members m on m.group_id = w.group_id
      where exists (select 1 from sk_push_subs s where s.player_id = m.player_id)
        and not exists (select 1 from sk_push_off f where f.player_id = m.player_id and f.topic in ('groups', 'group:' || w.group_id))
        and not exists (select 1 from sk_push_once x where x.player_id = m.player_id and x.key = 'week:' || w.group_id || ':' || v_week)
    ), marked as (
      insert into sk_push_once (player_id, key) select d.player_id, 'week:' || d.group_id || ':' || v_week from due d
      on conflict do nothing returning player_id, key
    )
    insert into sk_push_queue (player_id, game_id, game, kind, from_name, title, num, result)
    select d.player_id, d.group_id, 'group', 'week', d.name, d.group_name, d.wk, case when d.player_id = d.winner then 1 else 0 end
    from due d join marked k on k.player_id = d.player_id and k.key = 'week:' || d.group_id || ':' || v_week;
    get diagnostics m = row_count;
    n := n + m;
  end if;

  with due as (
    select r.player_id, (timezone('UTC', now()) + make_interval(mins => r.tz_min))::date as today
    from sk_reminders r
    where extract(hour from timezone('UTC', now()) + make_interval(mins => r.tz_min)) >= r.hour
      and (r.sent_on is null or r.sent_on < (timezone('UTC', now()) + make_interval(mins => r.tz_min))::date)
      and exists (select 1 from sk_push_subs s where s.player_id = r.player_id)
      and not exists (select 1 from sk_push_off f where f.player_id = r.player_id and f.topic = 'groups')
  ), busy as (
    select distinct on (d.player_id) d.player_id, d.today, g.id as group_id, g.name as group_name,
      (select count(distinct o.player_id) from sk_group_members o join sk_daily x on x.player_id = o.player_id and x.day = d.today
        where o.group_id = g.id and o.player_id <> d.player_id) as done
    from due d
    join sk_group_members m on m.player_id = d.player_id
    join sk_groups g on g.id = m.group_id
    where not exists (select 1 from sk_daily x where x.player_id = d.player_id and x.day = d.today)
      and not exists (select 1 from sk_push_off f where f.player_id = d.player_id and f.topic = 'group:' || g.id)
    order by d.player_id, 5 desc
  ), pick as (
    update sk_reminders r set sent_on = b.today
    from busy b
    where r.player_id = b.player_id and b.done >= 2
    returning r.player_id, b.group_id, b.group_name, b.done
  )
  insert into sk_push_queue (player_id, game_id, game, kind, title, num)
  select player_id, group_id, 'group', 'gdaily', group_name, done from pick;
  get diagnostics m = row_count;
  return n + m;
end $$;;
revoke all on function sk_push_groups(text) from public, authenticated;;
grant execute on function sk_push_groups(text) to anon;;

-- ---------- anonymous weekly counts, for the team ----------
-- Totals only: no ids, names or devices leave the database. Players only exist on the server once they did something
-- online (a group, a friend, Online, a leaderboard, the gallery), so a player who only plays offline is not counted;
-- the numbers show the social part of Playdeck. "came_back" counts players of that week whose last online visit was at
-- least 7 days after their first: the latest weeks are not complete yet. Run as the owner:
--   infaris-guard hosting db sql <databaseId> --query "select sk_growth(12)"   (or: npm run growth)
create or replace function sk_growth(p_weeks integer default 12) returns json
language sql security invoker set search_path = public stable as $$
  with w as (
    select d::date as week
    from generate_series(date_trunc('week', current_date)::date - 7 * (least(greatest(coalesce(p_weeks, 12), 1), 104) - 1),
      date_trunc('week', current_date)::date, interval '7 days') d
  )
  select json_build_object(
    'at', now(),
    'now', json_build_object(
      'players', (select count(*) from sk_players),
      'signed_in', (select count(*) from sk_players where registered),
      'seen_7d', (select count(*) from sk_players where last_seen > now() - interval '7 days'),
      'seen_30d', (select count(*) from sk_players where last_seen > now() - interval '30 days'),
      'groups', (select count(*) from sk_groups),
      'groups_3plus', (select count(*) from (select group_id from sk_group_members group by group_id having count(*) >= 3) x),
      'groups_active', (select count(*) from (select m.group_id from sk_group_members m join sk_players p on p.id = m.player_id
        where p.last_seen > now() - interval '7 days' group by m.group_id having count(*) >= 2) x),
      'push_players', (select count(distinct player_id) from sk_push_subs),
      'reminders', (select count(*) from sk_reminders),
      'creations', (select count(*) from sk_creations where status = 'public')
    ),
    'weeks', (select json_agg(json_build_object(
      'week', w.week,
      'new_players', (select count(*) from sk_players p where p.created_at >= w.week and p.created_at < w.week + 7),
      'came_back', (select count(*) from sk_players p where p.created_at >= w.week and p.created_at < w.week + 7 and p.last_seen >= p.created_at + interval '7 days'),
      'daily_players', (select count(distinct d.player_id) from sk_daily d where d.day >= w.week and d.day < w.week + 7),
      'daily_results', (select count(*) from sk_daily d where d.day >= w.week and d.day < w.week + 7),
      'new_groups', (select count(*) from sk_groups g where g.created_at >= w.week and g.created_at < w.week + 7),
      'group_joins', (select count(*) from sk_group_members m join sk_groups g on g.id = m.group_id
        where m.player_id <> g.owner_id and m.joined_at >= w.week and m.joined_at < w.week + 7),
      'online_rooms', (select count(*) from sk_rooms r where r.created_at >= w.week and r.created_at < w.week + 7),
      'pace_games', (select count(*) from sk_async a where a.created_at >= w.week and a.created_at < w.week + 7),
      'friendships', (select count(*) from sk_friends f where f.created_at >= w.week and f.created_at < w.week + 7) / 2,
      'creations', (select count(*) from sk_creations c where c.created_at >= w.week and c.created_at < w.week + 7),
      'creation_plays', (select count(*) from sk_creation_plays p where p.started_at >= w.week and p.started_at < w.week + 7),
      'creation_likes', (select count(*) from sk_creation_likes l where l.created_at >= w.week and l.created_at < w.week + 7)
    ) order by w.week desc) from w)
  )
$$;;
revoke all on function sk_growth(integer) from public, anon, authenticated;;
