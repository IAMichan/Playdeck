-- Playdeck: ratings in the gallery, the level of the week and thumbs up or down per game (December 2026).
-- Run once on the database (as the owner), after 2026-12-creations.sql, first as a dry run:
--   infaris-guard hosting db change mdb6dfc753e178025e03172 --summary "Ratings, level of the week and game votes" --file server/migrations/2026-12-ratings.sql --dry-run
--   (then the same with --ack-risks --yes instead of --dry-run; add --org <workspaceId> if the database is in another workspace)
-- Then expose sk_creation_rate and sk_game_vote (authenticated) and sk_game_votes, sk_level_week and
-- sk_level_week_pick (anon, authenticated) in the Data API. sk_gallery gets two more columns (rating, ratings), so it
-- is dropped and created again: check afterwards that it is still exposed for anon and authenticated.
-- The app keeps working before this runs (it hides ratings, the level of the week and the vote totals), and the
-- likes stay as they were. The same statements are in server/schema.sql, so re-running that file later is fine.
-- Safe to run more than once.

-- ratings: 1 to 5 stars per player per creation, only after playing it (a row in sk_creation_plays), changeable and
-- removable, with up to 3 quick tags from a fixed list (no free text: nothing to moderate). Likes stay as they were.
create table if not exists sk_creation_ratings (
  creation_id uuid not null references sk_creations(id) on delete cascade,
  player_id uuid not null references sk_players(id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  tags text[] not null default '{}' check (cardinality(tags) <= 3 and tags <@ array['fun', 'clever', 'hard', 'easy', 'creative', 'relaxing']::text[]),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (creation_id, player_id)
);;
create index if not exists sk_creation_ratings_player on sk_creation_ratings (player_id, updated_at);;
alter table sk_creation_ratings enable row level security;;
drop policy if exists sk_creation_ratings_read on sk_creation_ratings;;
create policy sk_creation_ratings_read on sk_creation_ratings for select to anon, authenticated using (true);;
drop policy if exists sk_creation_ratings_insert on sk_creation_ratings;;
create policy sk_creation_ratings_insert on sk_creation_ratings for insert to authenticated with check (
  exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid()))
  and exists (select 1 from sk_creation_plays pl where pl.creation_id = sk_creation_ratings.creation_id and pl.player_id = sk_creation_ratings.player_id));;
drop policy if exists sk_creation_ratings_update on sk_creation_ratings;;
create policy sk_creation_ratings_update on sk_creation_ratings for update to authenticated
  using (exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid())))
  with check (exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid())));;
drop policy if exists sk_creation_ratings_delete on sk_creation_ratings;;
create policy sk_creation_ratings_delete on sk_creation_ratings for delete to authenticated
  using (exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid())));;
revoke all on sk_creation_ratings from anon, authenticated;;
grant select (creation_id, stars, tags, updated_at) on sk_creation_ratings to anon;;
grant select on sk_creation_ratings to authenticated;;
grant insert (creation_id, player_id, stars, tags), update (stars, tags, updated_at), delete on sk_creation_ratings to authenticated;;

-- the gallery. p_sort: 'trending' (plays and likes of the last 7 days), 'rated' (best rated: a weighted average that
-- counts 5 extra votes of 3.5 stars, so one vote of 5 does not top the list; unrated last), 'likes', 'played'
-- (finished by the most players), 'new'. p_game null = every game. p_with_data false leaves out the data (and thumbnail).
-- Since the ratings (server/migrations/2026-12-ratings.sql) it also returns rating (average, 1 decimal) and ratings
-- (how many): a new return type, so the old function is dropped first.
drop function if exists sk_gallery(text, text, integer, integer, boolean);;
create or replace function sk_gallery(p_sort text, p_game text, p_limit integer default 24, p_offset integer default 0, p_with_data boolean default true)
returns table (code text, game text, title text, data jsonb, created_at timestamptz, author text, avatar text, author_code text,
  plays bigint, finishes bigint, likes bigint, trend bigint, rating numeric, ratings bigint)
language sql security invoker set search_path = public stable as $$
  select c.code, c.game, c.title, case when p_with_data then c.data end, c.created_at, pl.name, pl.avatar, pl.friend_code,
    s.plays, s.finishes, s.likes, s.trend, case when s.ratings > 0 then round(s.stars::numeric / s.ratings, 1) end, s.ratings
  from sk_creations c
  join sk_players pl on pl.id = c.player_id
  cross join lateral (
    select
      (select count(*) from sk_creation_plays p where p.creation_id = c.id) as plays,
      (select count(*) from sk_creation_plays p where p.creation_id = c.id and p.finished_at is not null) as finishes,
      (select count(*) from sk_creation_likes l where l.creation_id = c.id) as likes,
      (select count(*) from sk_creation_plays p where p.creation_id = c.id and p.started_at > now() - interval '7 days')
        + 3 * (select count(*) from sk_creation_likes l where l.creation_id = c.id and l.created_at > now() - interval '7 days') as trend,
      (select count(*) from sk_creation_ratings r where r.creation_id = c.id) as ratings,
      (select coalesce(sum(r.stars), 0) from sk_creation_ratings r where r.creation_id = c.id) as stars
  ) s
  where c.status = 'public' and (p_game is null or c.game = p_game)
    and (c.reviewed or (select count(*) from sk_creation_reports r where r.creation_id = c.id and r.counts) < 3)
  order by
    case when p_sort = 'trending' then s.trend end desc nulls last,
    case when p_sort = 'rated' and s.ratings > 0 then (5 * 3.5 + s.stars) / (5 + s.ratings) end desc nulls last,
    case when p_sort = 'rated' then s.ratings end desc nulls last,
    case when p_sort = 'likes' then s.likes end desc nulls last,
    case when p_sort = 'played' then s.finishes end desc nulls last,
    c.created_at desc
  limit least(greatest(coalesce(p_limit, 24), 1), 60) offset greatest(coalesce(p_offset, 0), 0)
$$;;

-- one creation by its code (also hidden ones: a link someone shared keeps working), with counts, its rating
-- (average, how many, and how often each quick tag was given) and the top 10 of signed-in players.
-- p_better = 'min' or 'max' (from the game's score), null = no board.
create or replace function sk_creation_get(p_code text, p_better text default null) returns json
language sql security invoker set search_path = public stable as $$
  select json_build_object(
    'code', c.code, 'game', c.game, 'title', c.title, 'data', c.data, 'check', c.check_kind, 'proof', c.proof,
    'created_at', c.created_at, 'author', pl.name, 'avatar', pl.avatar, 'author_code', pl.friend_code,
    'plays', (select count(*) from sk_creation_plays p where p.creation_id = c.id),
    'finishes', (select count(*) from sk_creation_plays p where p.creation_id = c.id and p.finished_at is not null),
    'likes', (select count(*) from sk_creation_likes l where l.creation_id = c.id),
    'rating', (select round(avg(r.stars), 1) from sk_creation_ratings r where r.creation_id = c.id),
    'ratings', (select count(*) from sk_creation_ratings r where r.creation_id = c.id),
    'tags', (select coalesce(json_object_agg(t.tag, t.n), '{}'::json) from (
      select tag, count(*) as n from sk_creation_ratings r cross join unnest(r.tags) as tag where r.creation_id = c.id group by tag) t),
    'hidden', not c.reviewed and (select count(*) from sk_creation_reports r where r.creation_id = c.id and r.counts) >= 3,
    'board', case when p_better in ('min', 'max') then coalesce((
      select json_agg(b) from (
        select bp.name, bp.avatar, bp.friend_code, p.score
        from sk_creation_plays p join sk_players bp on bp.id = p.player_id
        where p.creation_id = c.id and p.finished_at is not null and p.score is not null and bp.registered
        order by case when p_better = 'min' then p.score end asc, case when p_better = 'max' then p.score end desc, p.finished_at
        limit 10) b), '[]'::json) end)
  from sk_creations c join sk_players pl on pl.id = c.player_id
  where c.code = p_code and c.status = 'public'
$$;;

-- what you did with a creation: played, finished, best score, liked, your stars and tags, made it yourself
-- (whether you reported it stays on the device)
create or replace function sk_creation_me(p_id uuid, p_code text) returns json
language plpgsql security invoker set search_path = public as $$
declare v uuid; v_owner uuid; p sk_creation_plays; r sk_creation_ratings;
begin
  perform sk_me(p_id);
  select id, owner_id into v, v_owner from sk_creations where code = p_code and status = 'public';
  if v is null then raise exception 'not found'; end if;
  select * into p from sk_creation_plays where creation_id = v and player_id = p_id;
  select * into r from sk_creation_ratings where creation_id = v and player_id = p_id;
  return json_build_object(
    'played', p.creation_id is not null, 'finished', p.finished_at is not null, 'score', p.score,
    'liked', exists (select 1 from sk_creation_likes where creation_id = v and player_id = p_id),
    'stars', r.stars, 'tags', coalesce(r.tags, '{}'::text[]),
    'mine', v_owner = (select auth.uid()));
end $$;;


-- rate a creation you played: 1 to 5 stars and up to 3 quick tags (unknown tags are left out); p_stars null removes
-- your rating. At most 60 ratings an hour per player. Returns the new { rating, ratings, tags }.
create or replace function sk_creation_rate(p_id uuid, p_code text, p_stars integer, p_tags text[]) returns json
language plpgsql security invoker set search_path = public as $$
declare v uuid; v_tags text[];
begin
  perform sk_me(p_id);
  select id into v from sk_creations where code = p_code and status = 'public';
  if v is null then raise exception 'not found'; end if;
  if p_stars is null then
    delete from sk_creation_ratings where creation_id = v and player_id = p_id;
  else
    if p_stars not between 1 and 5 then raise exception 'invalid rating'; end if;
    if not exists (select 1 from sk_creation_plays where creation_id = v and player_id = p_id) then raise exception 'play first'; end if;
    if (select count(*) from sk_creation_ratings where player_id = p_id and updated_at > now() - interval '1 hour') >= 60 then
      raise exception 'too many ratings';
    end if;
    select coalesce((array_agg(t order by t))[1:3], '{}'::text[]) into v_tags
    from (select distinct t from unnest(coalesce(p_tags, '{}'::text[])) as t
          where t = any (array['fun', 'clever', 'hard', 'easy', 'creative', 'relaxing'])) x;
    insert into sk_creation_ratings (creation_id, player_id, stars, tags) values (v, p_id, p_stars, v_tags)
    on conflict (creation_id, player_id) do update set stars = excluded.stars, tags = excluded.tags, updated_at = now();
  end if;
  return json_build_object(
    'rating', (select round(avg(r.stars), 1) from sk_creation_ratings r where r.creation_id = v),
    'ratings', (select count(*) from sk_creation_ratings r where r.creation_id = v),
    'tags', (select coalesce(json_object_agg(t.tag, t.n), '{}'::json) from (
      select tag, count(*) as n from sk_creation_ratings r cross join unnest(r.tags) as tag where r.creation_id = v group by tag) t));
end $$;;

-- your own creations (all your players of this user), newest first, with counts and rating
create or replace function sk_creations_mine(p_id uuid) returns json
language plpgsql security invoker set search_path = public as $$
begin
  perform sk_me(p_id);
  return coalesce((select json_agg(x order by x.created_at desc) from (
    select c.code, c.game, c.title, c.created_at,
      (select count(*) from sk_creation_plays p where p.creation_id = c.id) as plays,
      (select count(*) from sk_creation_plays p where p.creation_id = c.id and p.finished_at is not null) as finishes,
      (select count(*) from sk_creation_likes l where l.creation_id = c.id) as likes,
      (select round(avg(r.stars), 1) from sk_creation_ratings r where r.creation_id = c.id) as rating,
      (select count(*) from sk_creation_ratings r where r.creation_id = c.id) as ratings,
      not c.reviewed and (select count(*) from sk_creation_reports r where r.creation_id = c.id and r.counts) >= 3 as hidden
    from sk_creations c where c.owner_id = (select auth.uid()) and c.status = 'public' limit 200) x), '[]'::json);
end $$;;

grant execute on function sk_gallery(text, text, integer, integer, boolean) to anon, authenticated;;
grant execute on function sk_creation_get(text, text) to anon, authenticated;;
revoke all on function sk_creation_me(uuid, text) from public, anon;;
grant execute on function sk_creation_me(uuid, text) to authenticated;;
revoke all on function sk_creations_mine(uuid) from public, anon;;
grant execute on function sk_creations_mine(uuid) to authenticated;;
revoke all on function sk_creation_rate(uuid, text, integer, text[]) from public, anon;;
grant execute on function sk_creation_rate(uuid, text, integer, text[]) to authenticated;;

-- ---------- what players think of a game: thumbs up or down ----------
-- One vote per player per game (+1 or -1), changeable and removable. The app keeps your own vote on the device and
-- sends it when it can; everyone can read the totals (sk_game_votes). Game ids are only checked for their form: the
-- list of games lives in the app, which ignores ids it does not know.
create table if not exists sk_game_votes (
  game text not null check (game ~ '^[a-z0-9-]{1,40}$'),
  player_id uuid not null references sk_players(id) on delete cascade,
  vote smallint not null check (vote in (-1, 1)),
  updated_at timestamptz not null default now(),
  primary key (game, player_id)
);;
create index if not exists sk_game_votes_player on sk_game_votes (player_id, updated_at);;
alter table sk_game_votes enable row level security;;
drop policy if exists sk_game_votes_read on sk_game_votes;;
create policy sk_game_votes_read on sk_game_votes for select to anon, authenticated using (true);;
drop policy if exists sk_game_votes_insert on sk_game_votes;;
create policy sk_game_votes_insert on sk_game_votes for insert to authenticated
  with check (exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid())));;
drop policy if exists sk_game_votes_update on sk_game_votes;;
create policy sk_game_votes_update on sk_game_votes for update to authenticated
  using (exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid())))
  with check (exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid())));;
drop policy if exists sk_game_votes_delete on sk_game_votes;;
create policy sk_game_votes_delete on sk_game_votes for delete to authenticated
  using (exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid())));;
revoke all on sk_game_votes from anon, authenticated;;
grant select (game, vote) on sk_game_votes to anon;;
grant select on sk_game_votes to authenticated;;
grant insert (game, player_id, vote), update (vote, updated_at), delete on sk_game_votes to authenticated;;

-- your vote on a game: 1 (thumbs up), -1 (thumbs down), 0 or null removes it. At most 60 votes an hour and 400 games
-- per player. Returns the game's new totals { game, up, down }.
create or replace function sk_game_vote(p_id uuid, p_game text, p_vote integer) returns json
language plpgsql security invoker set search_path = public as $$
begin
  perform sk_me(p_id);
  if p_game is null or p_game !~ '^[a-z0-9-]{1,40}$' then raise exception 'invalid game'; end if;
  if coalesce(p_vote, 0) = 0 then
    delete from sk_game_votes where game = p_game and player_id = p_id;
  else
    if p_vote not in (-1, 1) then raise exception 'invalid vote'; end if;
    if (select count(*) from sk_game_votes where player_id = p_id and updated_at > now() - interval '1 hour') >= 60 then
      raise exception 'too many votes';
    end if;
    if not exists (select 1 from sk_game_votes where game = p_game and player_id = p_id)
      and (select count(*) from sk_game_votes where player_id = p_id) >= 400 then
      raise exception 'too many votes';
    end if;
    insert into sk_game_votes (game, player_id, vote) values (p_game, p_id, p_vote)
    on conflict (game, player_id) do update set vote = excluded.vote, updated_at = now();
  end if;
  return json_build_object('game', p_game,
    'up', (select count(*) from sk_game_votes where game = p_game and vote = 1),
    'down', (select count(*) from sk_game_votes where game = p_game and vote = -1));
end $$;;

-- the totals of every game with votes: { "<game>": [up, down], ... }; also without a token
create or replace function sk_game_votes() returns json
language sql security invoker set search_path = public stable as $$
  select coalesce(json_object_agg(game, json_build_array(up, down)), '{}'::json) from (
    select game, count(*) filter (where vote = 1) as up, count(*) filter (where vote = -1) as down
    from sk_game_votes group by game) v
$$;;

revoke all on function sk_game_vote(uuid, text, integer) from public, anon;;
grant execute on function sk_game_vote(uuid, text, integer) to authenticated;;
grant execute on function sk_game_votes() to anon, authenticated;;

-- ---------- level of the week ----------
-- One gallery creation per ISO week (Monday 00:00 to Sunday, Europe/Amsterdam), picked by sk_level_week_pick from
-- the data as it was when the week started, so the same week always gives the same pick. A candidate:
--   public, published before the week, not reported by a signed-in player (unless the team reviewed it), published
--   or played in the 28 days before the week, at least 5 players and 3 ratings, and never picked before;
--   never the author of the previous pick, and preferably another game than the previous pick.
-- The best weighted rating wins (5 extra votes of 3.5 stars, as in the gallery's "Best rated"); ties go to more
-- ratings, more players, then the oldest. The first call of sk_level_week in a week stores the pick in
-- sk_level_weeks (also as anon, without a token); the insert policy only allows the current week with exactly the
-- pick of that function, so nobody can choose it by hand. A week without a candidate stores null (no level that week).
create table if not exists sk_level_weeks (
  week date primary key check (extract(isodow from week) = 1),
  creation_id uuid references sk_creations(id) on delete set null,
  picked_at timestamptz not null default now()
);;
alter table sk_level_weeks enable row level security;;

-- the pick for the week that starts on p_week (a Monday). Read only; also exposed (harmless), since the insert
-- policy below calls it and the platform revokes rights on functions outside the API
create or replace function sk_level_week_pick(p_week date) returns uuid
language sql security invoker set search_path = public stable as $$
  with t as (select (p_week::timestamp at time zone 'Europe/Amsterdam') as t0),
  prev as (
    select c.player_id, c.game from sk_level_weeks w join sk_creations c on c.id = w.creation_id
    where w.week < p_week order by w.week desc limit 1),
  cand as (
    select c.id, c.code, c.game, c.created_at,
      (select count(*) from sk_creation_plays p where p.creation_id = c.id and p.started_at < t.t0) as plays,
      (select count(*) from sk_creation_ratings r where r.creation_id = c.id and r.updated_at < t.t0) as n,
      (select coalesce(sum(r.stars), 0) from sk_creation_ratings r where r.creation_id = c.id and r.updated_at < t.t0) as s
    from sk_creations c cross join t
    where c.status = 'public' and c.created_at < t.t0
      and (c.reviewed or not exists (select 1 from sk_creation_reports r where r.creation_id = c.id and r.counts))
      and (c.created_at >= t.t0 - interval '28 days'
        or exists (select 1 from sk_creation_plays p where p.creation_id = c.id and p.started_at >= t.t0 - interval '28 days' and p.started_at < t.t0))
      and not exists (select 1 from sk_level_weeks w where w.creation_id = c.id and w.week <> p_week)
      and c.player_id is distinct from (select player_id from prev))
  select id from cand
  where plays >= 5 and n >= 3
  order by coalesce(game = (select game from prev), false), (5 * 3.5 + s) / (5 + n) desc, n desc, plays desc, created_at, code
  limit 1
$$;;
grant execute on function sk_level_week_pick(date) to anon, authenticated;;

drop policy if exists sk_level_weeks_read on sk_level_weeks;;
create policy sk_level_weeks_read on sk_level_weeks for select to anon, authenticated using (true);;
drop policy if exists sk_level_weeks_insert on sk_level_weeks;;
create policy sk_level_weeks_insert on sk_level_weeks for insert to anon, authenticated with check (
  week = (date_trunc('week', now() at time zone 'Europe/Amsterdam'))::date
  and creation_id is not distinct from sk_level_week_pick(week));;
revoke all on sk_level_weeks from anon, authenticated;;
grant select on sk_level_weeks to anon, authenticated;;
grant insert (week, creation_id) on sk_level_weeks to anon, authenticated;;

-- this week's level and the previous weeks (at most p_limit, up to 26), without a token:
-- { week, current: { week, code, game, title, data, author, avatar, plays, finishes, rating, ratings } | null,
--   archive: [{ week, code, game, title, author, avatar, rating, ratings }] }
-- A pick that was removed or hidden after reports since then shows as no level.
create or replace function sk_level_week(p_limit integer default 8) returns json
language plpgsql security invoker set search_path = public as $$
declare w date := (date_trunc('week', now() at time zone 'Europe/Amsterdam'))::date;
begin
  if not exists (select 1 from sk_level_weeks where week = w) then
    insert into sk_level_weeks (week, creation_id) values (w, sk_level_week_pick(w)) on conflict (week) do nothing;
  end if;
  return json_build_object('week', w,
    'current', (select json_build_object('week', lw.week, 'code', c.code, 'game', c.game, 'title', c.title, 'data', c.data,
        'author', pl.name, 'avatar', pl.avatar,
        'plays', (select count(*) from sk_creation_plays p where p.creation_id = c.id),
        'finishes', (select count(*) from sk_creation_plays p where p.creation_id = c.id and p.finished_at is not null),
        'rating', (select round(avg(r.stars), 1) from sk_creation_ratings r where r.creation_id = c.id),
        'ratings', (select count(*) from sk_creation_ratings r where r.creation_id = c.id))
      from sk_level_weeks lw join sk_creations c on c.id = lw.creation_id join sk_players pl on pl.id = c.player_id
      where lw.week = w and c.status = 'public'
        and (c.reviewed or (select count(*) from sk_creation_reports r where r.creation_id = c.id and r.counts) < 3)),
    'archive', (select coalesce(json_agg(x order by x.week desc), '[]'::json) from (
      select lw.week, c.code, c.game, c.title, pl.name as author, pl.avatar,
        (select round(avg(r.stars), 1) from sk_creation_ratings r where r.creation_id = c.id) as rating,
        (select count(*) from sk_creation_ratings r where r.creation_id = c.id) as ratings
      from sk_level_weeks lw join sk_creations c on c.id = lw.creation_id join sk_players pl on pl.id = c.player_id
      where lw.week < w and c.status = 'public'
        and (c.reviewed or (select count(*) from sk_creation_reports r where r.creation_id = c.id and r.counts) < 3)
      order by lw.week desc limit least(greatest(coalesce(p_limit, 8), 0), 26)) x));
end $$;;
grant execute on function sk_level_week(integer) to anon, authenticated;;
