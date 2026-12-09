-- Playdeck: groups with their own leaderboards (December 2026).
-- Run once on the database (as the owner), first as a dry run:
--   infaris-guard hosting db change mdb6dfc753e178025e03172 --summary "<what it adds>" --file server/migrations/2026-12-groups.sql --dry-run
--   (then the same with --ack-risks --yes instead of --dry-run; add --org <workspaceId> if the database is in another workspace)
-- Then expose sk_group_create, sk_group_join, sk_group_leave, sk_groups and sk_group_board in the Data API.
-- The same statements are in server/schema.sql, so re-running that file later is fine. Safe to run more than once.

-- ---------- groups: your own leaderboards with family or friends, on every device ----------
-- A group has a name, an icon (the name of one of the app's drawn icons, see S.GROUP_ICONS) and an invite code. Players join with the code (or a link with it), on any device;
-- the group's leaderboards (XP this week, all-time XP, today's daily challenges) show only its members.
-- Who is in which group is readable (ids only); a group's name and code only to its members, or to whoever just
-- typed its code: sk_group_join and sk_group_create put that code in sk.group for the policy, like sk.claim.
-- Unlike the public leaderboards, groups also work without signing in: you choose who sees you.
create table if not exists sk_groups (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null check (char_length(name) between 1 and 30),
  icon text not null default 'groups' check (icon ~ '^[a-z]{1,12}$'),
  owner_id uuid not null references sk_players(id) on delete cascade,
  created_at timestamptz not null default now()
);;
create table if not exists sk_group_members (
  group_id uuid not null references sk_groups(id) on delete cascade,
  player_id uuid not null references sk_players(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, player_id)
);;
create index if not exists sk_group_members_player on sk_group_members (player_id);;
-- XP at the start of each week (Monday), written by sk_update_profile: "XP this week" = xp - xp_start
create table if not exists sk_xp_week (
  player_id uuid not null references sk_players(id) on delete cascade,
  week date not null,
  xp_start integer not null,
  primary key (player_id, week)
);;
alter table sk_groups enable row level security;;
alter table sk_group_members enable row level security;;
alter table sk_xp_week enable row level security;;

drop policy if exists sk_group_members_read on sk_group_members;;
create policy sk_group_members_read on sk_group_members for select to authenticated using (true);;
drop policy if exists sk_group_members_insert on sk_group_members;;
create policy sk_group_members_insert on sk_group_members for insert to authenticated with check (
  exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid()))
  and exists (select 1 from sk_groups g where g.id = group_id));;
drop policy if exists sk_group_members_delete on sk_group_members;;
create policy sk_group_members_delete on sk_group_members for delete to authenticated
  using (exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid())));;

drop policy if exists sk_groups_read on sk_groups;;
create policy sk_groups_read on sk_groups for select to authenticated using (
  exists (select 1 from sk_group_members m join sk_players p on p.id = m.player_id where m.group_id = sk_groups.id and p.owner_id = (select auth.uid()))
  or code = nullif(current_setting('sk.group', true), ''));;
drop policy if exists sk_groups_insert on sk_groups;;
create policy sk_groups_insert on sk_groups for insert to authenticated
  with check (exists (select 1 from sk_players p where p.id = sk_groups.owner_id and p.owner_id = (select auth.uid())));;
-- delete: only by its last member (sk_group_leave)
drop policy if exists sk_groups_delete on sk_groups;;
create policy sk_groups_delete on sk_groups for delete to authenticated using (
  exists (select 1 from sk_group_members m join sk_players p on p.id = m.player_id where m.group_id = sk_groups.id and p.owner_id = (select auth.uid()))
  and (select count(*) from sk_group_members m where m.group_id = sk_groups.id) <= 1);;

drop policy if exists sk_xp_week_read on sk_xp_week;;
create policy sk_xp_week_read on sk_xp_week for select to authenticated using (true);;
drop policy if exists sk_xp_week_insert on sk_xp_week;;
create policy sk_xp_week_insert on sk_xp_week for insert to authenticated
  with check (exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid())));;

revoke all on sk_groups from anon, authenticated;;
revoke all on sk_group_members from anon, authenticated;;
revoke all on sk_xp_week from anon, authenticated;;
grant select, insert, delete on sk_groups to authenticated;;
grant select, insert, delete on sk_group_members to authenticated;;
grant select, insert on sk_xp_week to authenticated;;

-- new group with you as its first member; at most 20 groups per player
create or replace function sk_group_create(p_id uuid, p_name text, p_icon text) returns json
language plpgsql security invoker set search_path = public as $$
declare v_code text; v_id uuid; v_name text := left(coalesce(nullif(trim(p_name), ''), 'Groep'), 30); v_icon text := case when lower(trim(coalesce(p_icon, ''))) ~ '^[a-z]{1,12}$' then lower(trim(p_icon)) else 'groups' end;
begin
  perform sk_me(p_id);
  if (select count(*) from sk_group_members where player_id = p_id) >= 20 then raise exception 'too many groups'; end if;
  loop
    v_code := upper(substr(translate(encode(gen_random_bytes(6), 'base64'), '+/=0O1Il', 'XYZABCDE'), 1, 6));
    perform set_config('sk.group', v_code, true);
    begin
      insert into sk_groups (code, name, icon, owner_id) values (v_code, v_name, v_icon, p_id) returning id into v_id;
      exit;
    exception when unique_violation then null; -- code taken (by a group we cannot see): try another
    end;
  end loop;
  insert into sk_group_members (group_id, player_id) values (v_id, p_id);
  perform set_config('sk.group', '', true);
  return json_build_object('id', v_id, 'code', v_code, 'name', v_name, 'icon', v_icon, 'owner', true, 'members', 1);
end $$;;

-- join with an invite code; at most 50 members per group
create or replace function sk_group_join(p_id uuid, p_code text) returns json
language plpgsql security invoker set search_path = public as $$
declare g sk_groups; v_code text := upper(trim(coalesce(p_code, '')));
begin
  perform sk_me(p_id);
  perform set_config('sk.group', v_code, true);
  select * into g from sk_groups where code = v_code;
  if not found then perform set_config('sk.group', '', true); raise exception 'unknown group'; end if;
  if not exists (select 1 from sk_group_members where group_id = g.id and player_id = p_id) then
    if (select count(*) from sk_group_members where group_id = g.id) >= 50 then raise exception 'group full'; end if;
    if (select count(*) from sk_group_members where player_id = p_id) >= 20 then raise exception 'too many groups'; end if;
    insert into sk_group_members (group_id, player_id) values (g.id, p_id);
  end if;
  perform set_config('sk.group', '', true);
  return json_build_object('id', g.id, 'code', g.code, 'name', g.name, 'icon', g.icon, 'owner', g.owner_id = p_id,
    'members', (select count(*) from sk_group_members where group_id = g.id));
end $$;;

-- leave a group; the last member to leave removes it
create or replace function sk_group_leave(p_id uuid, p_group uuid) returns void
language plpgsql security invoker set search_path = public as $$
begin
  perform sk_me(p_id);
  if not exists (select 1 from sk_group_members where group_id = p_group and player_id = p_id) then raise exception 'not a member'; end if;
  if (select count(*) from sk_group_members where group_id = p_group) <= 1 then
    delete from sk_groups where id = p_group;
  else
    delete from sk_group_members where group_id = p_group and player_id = p_id;
  end if;
end $$;;

-- your groups, oldest membership first
create or replace function sk_groups(p_id uuid) returns json
language plpgsql security invoker set search_path = public as $$
declare v json;
begin
  perform sk_me(p_id);
  select coalesce(json_agg(json_build_object('id', g.id, 'code', g.code, 'name', g.name, 'icon', g.icon, 'owner', g.owner_id = p_id,
           'members', (select count(*) from sk_group_members m2 where m2.group_id = g.id)) order by m.joined_at), '[]'::json)
    into v
  from sk_group_members m join sk_groups g on g.id = m.group_id
  where m.player_id = p_id;
  return v;
end $$;;

-- one group with its members: XP this week, all-time XP, level and today's daily challenges (p_day)
create or replace function sk_group_board(p_id uuid, p_group uuid, p_day date) returns json
language plpgsql security invoker set search_path = public as $$
declare v json; v_week date := date_trunc('week', current_date)::date;
begin
  perform sk_me(p_id);
  if not exists (select 1 from sk_group_members where group_id = p_group and player_id = p_id) then raise exception 'not a member'; end if;
  select json_build_object('id', g.id, 'code', g.code, 'name', g.name, 'icon', g.icon, 'owner', g.owner_id = p_id,
    'members', (select coalesce(json_agg(json_build_object(
        'name', pl.name, 'avatar', pl.avatar, 'friend_code', pl.friend_code, 'xp', pl.xp, 'level', pl.level, 'last_seen', pl.last_seen,
        'me', pl.id = p_id, 'owner', pl.id = g.owner_id,
        'week_xp', greatest(pl.xp - coalesce((select w.xp_start from sk_xp_week w where w.player_id = pl.id and w.week = v_week), pl.xp), 0),
        'today', (select coalesce(json_object_agg(d.game, json_build_object('win', d.win, 'score', d.score, 'hints', d.hints)), '{}'::json)
                  from sk_daily d where d.player_id = pl.id and d.day = p_day)) order by m.joined_at), '[]'::json)
      from sk_group_members m join sk_players pl on pl.id = m.player_id where m.group_id = g.id))
    into v
  from sk_groups g where g.id = p_group;
  return v;
end $$;;

revoke all on function sk_group_create(uuid, text, text) from public, anon;;
grant execute on function sk_group_create(uuid, text, text) to authenticated;;
revoke all on function sk_group_join(uuid, text) from public, anon;;
grant execute on function sk_group_join(uuid, text) to authenticated;;
revoke all on function sk_group_leave(uuid, uuid) from public, anon;;
grant execute on function sk_group_leave(uuid, uuid) to authenticated;;
revoke all on function sk_groups(uuid) from public, anon;;
grant execute on function sk_groups(uuid) to authenticated;;
revoke all on function sk_group_board(uuid, uuid, date) from public, anon;;
grant execute on function sk_group_board(uuid, uuid, date) to authenticated;;

-- sk_update_profile now also remembers the XP a player starts each week with (sk_xp_week)
create or replace function sk_update_profile(p_id uuid, p_name text, p_avatar text, p_xp integer, p_level integer) returns json
language plpgsql security invoker set search_path = public as $$
declare v_code text;
begin
  perform sk_me(p_id);
  -- the first update of a week remembers the XP it started with, for "XP this week" in groups (sk_group_board)
  insert into sk_xp_week (player_id, week, xp_start)
  select id, date_trunc('week', current_date)::date, xp from sk_players where id = p_id
  on conflict do nothing;
  update sk_players set
    name = left(coalesce(nullif(trim(p_name), ''), name), 20),
    avatar = left(coalesce(p_avatar, avatar), 8),
    xp = greatest(xp, least(coalesce(p_xp, xp), 10000000)),
    level = greatest(level, least(coalesce(p_level, level), 999))
  where id = p_id returning friend_code into v_code;
  return json_build_object('friend_code', v_code);
end $$;;
