-- ---------- Make: puzzles, levels and maps that players make themselves, with a public gallery ----------
-- A creation is the data of one puzzle or map for one game (data jsonb, built and checked by that game's editor,
-- see js/core/creator.js). Publishing needs a signed-in player (sk_players.registered); playing, liking and
-- reporting can be done by everyone with an online player. The server stores and counts; the game rules (and
-- the solver that proves there is exactly one solution) run in the app, like everywhere else in Playdeck.
-- Moderation: a creation goes live at once. Reports from 3 different signed-in players hide it from the gallery
-- until someone of the team looks at it (set reviewed = true to keep it up, or status = 'deleted').
-- Same rules as the rest: SECURITY INVOKER, RLS decides. Safe to run more than once.
--   infaris-guard hosting db change mdb6dfc753e178025e03172 --summary "<what it adds>" --file server/migrations/2026-12-creations.sql --dry-run
--   (then the same with --ack-risks --yes instead of --dry-run; add --org <workspaceId> if the database is in another workspace)

create table if not exists sk_creations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9]{6,12}$'),
  game text not null check (game ~ '^[a-z0-9-]{1,40}$'),
  player_id uuid not null references sk_players(id) on delete cascade,
  owner_id uuid not null,
  title text not null check (char_length(title) between 2 and 40),
  data jsonb not null check (pg_column_size(data) < 32768),
  check_kind text not null check (check_kind in ('unique', 'beaten', 'valid')),
  proof jsonb check (proof is null or pg_column_size(proof) < 2048),
  status text not null default 'public' check (status in ('public', 'deleted')),
  reviewed boolean not null default false,
  created_at timestamptz not null default now()
);;
create index if not exists sk_creations_new on sk_creations (created_at desc) where status = 'public';;
create index if not exists sk_creations_game on sk_creations (game, created_at desc) where status = 'public';;
create index if not exists sk_creations_player on sk_creations (player_id, created_at desc);;
alter table sk_creations enable row level security;;

-- one row per player per creation: started (played), finished (win), best score
create table if not exists sk_creation_plays (
  creation_id uuid not null references sk_creations(id) on delete cascade,
  player_id uuid not null references sk_players(id) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  score integer,
  primary key (creation_id, player_id)
);;
create index if not exists sk_creation_plays_recent on sk_creation_plays (started_at);;
alter table sk_creation_plays enable row level security;;

create table if not exists sk_creation_likes (
  creation_id uuid not null references sk_creations(id) on delete cascade,
  player_id uuid not null references sk_players(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (creation_id, player_id)
);;
create index if not exists sk_creation_likes_recent on sk_creation_likes (created_at);;
alter table sk_creation_likes enable row level security;;

create table if not exists sk_creation_reports (
  creation_id uuid not null references sk_creations(id) on delete cascade,
  player_id uuid not null references sk_players(id) on delete cascade,
  reason text not null check (reason in ('offensive', 'broken', 'spam', 'other')),
  counts boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (creation_id, player_id)
);;
alter table sk_creation_reports enable row level security;;
-- only reports of signed-in players count towards hiding (anonymous accounts are too easy to make); a trigger sets it, the client cannot
create or replace function sk_creation_reports_counts() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  new.counts := coalesce((select registered from sk_players where id = new.player_id), false);
  return new;
end $$;;
drop trigger if exists sk_creation_reports_counts on sk_creation_reports;;
create trigger sk_creation_reports_counts before insert on sk_creation_reports for each row execute function sk_creation_reports_counts();;

-- creations: public ones readable by everyone; only a signed-in player of your own can publish; you can rename or delete your own
drop policy if exists sk_creations_read on sk_creations;;
create policy sk_creations_read on sk_creations for select to anon, authenticated using (status = 'public' or owner_id = (select auth.uid()));;
drop policy if exists sk_creations_insert on sk_creations;;
create policy sk_creations_insert on sk_creations for insert to authenticated with check (
  owner_id = (select auth.uid()) and status = 'public' and not reviewed
  and exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid()) and p.registered));;
drop policy if exists sk_creations_update on sk_creations;;
create policy sk_creations_update on sk_creations for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));;
revoke all on sk_creations from anon, authenticated;;
grant select (id, code, game, player_id, title, data, check_kind, proof, status, reviewed, created_at) on sk_creations to anon;;
grant select (id, code, game, player_id, owner_id, title, data, check_kind, proof, status, reviewed, created_at) on sk_creations to authenticated;;
grant insert (code, game, player_id, owner_id, title, data, check_kind, proof) on sk_creations to authenticated;;
grant update (title, status) on sk_creations to authenticated;;

-- plays and likes: counts are public, only your own player writes them
drop policy if exists sk_creation_plays_read on sk_creation_plays;;
create policy sk_creation_plays_read on sk_creation_plays for select to anon, authenticated using (true);;
drop policy if exists sk_creation_plays_write on sk_creation_plays;;
create policy sk_creation_plays_write on sk_creation_plays for insert to authenticated
  with check (exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid())));;
drop policy if exists sk_creation_plays_update on sk_creation_plays;;
create policy sk_creation_plays_update on sk_creation_plays for update to authenticated
  using (exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid())))
  with check (exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid())));;
revoke all on sk_creation_plays from anon, authenticated;;
grant select on sk_creation_plays to anon, authenticated;;
grant insert (creation_id, player_id) on sk_creation_plays to authenticated;;
grant update (finished_at, score) on sk_creation_plays to authenticated;;

drop policy if exists sk_creation_likes_read on sk_creation_likes;;
create policy sk_creation_likes_read on sk_creation_likes for select to anon, authenticated using (true);;
drop policy if exists sk_creation_likes_insert on sk_creation_likes;;
create policy sk_creation_likes_insert on sk_creation_likes for insert to authenticated
  with check (exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid())));;
drop policy if exists sk_creation_likes_delete on sk_creation_likes;;
create policy sk_creation_likes_delete on sk_creation_likes for delete to authenticated
  using (exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid())));;
revoke all on sk_creation_likes from anon, authenticated;;
grant select on sk_creation_likes to anon, authenticated;;
grant insert (creation_id, player_id), delete on sk_creation_likes to authenticated;;

-- reports: everyone may count them (to hide a creation), nobody can read who reported it
drop policy if exists sk_creation_reports_read on sk_creation_reports;;
create policy sk_creation_reports_read on sk_creation_reports for select to anon, authenticated using (true);;
drop policy if exists sk_creation_reports_insert on sk_creation_reports;;
create policy sk_creation_reports_insert on sk_creation_reports for insert to authenticated
  with check (exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid())));;
revoke all on sk_creation_reports from anon, authenticated;;
grant select (creation_id, counts) on sk_creation_reports to anon, authenticated;;
grant insert (creation_id, player_id, reason) on sk_creation_reports to authenticated;;

-- Visible in the gallery: public, and not reported by 3 or more different signed-in players (unless the team reviewed it).
-- Written out in each function below instead of a helper: the platform revokes rights on functions outside the API.

-- publish; returns { id, code }. At most 20 per day per user.
create or replace function sk_creation_publish(p_id uuid, p_game text, p_title text, p_data jsonb, p_check text, p_proof jsonb) returns json
language plpgsql security invoker set search_path = public as $$
declare v_code text; v_id uuid; i integer := 0;
begin
  perform sk_me(p_id);
  if not (select registered from sk_players where id = p_id) then
    raise exception 'sign in required' using errcode = '28000';
  end if;
  if (select count(*) from sk_creations where owner_id = (select auth.uid()) and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too many creations today';
  end if;
  if jsonb_typeof(p_data) <> 'object' then raise exception 'invalid data'; end if;
  loop
    v_code := substr(translate(encode(gen_random_bytes(8), 'base64'), '+/=ILOilo01', ''), 1, 7);
    v_code := lower(v_code);
    exit when length(v_code) = 7 and not exists (select 1 from sk_creations where code = v_code);
    i := i + 1;
    if i > 20 then raise exception 'no code'; end if;
  end loop;
  insert into sk_creations (code, game, player_id, owner_id, title, data, check_kind, proof)
  values (v_code, p_game, p_id, (select auth.uid()), btrim(p_title), p_data, p_check, p_proof)
  returning id into v_id;
  return json_build_object('id', v_id, 'code', v_code);
end $$;;

-- your own creation: rename or delete
create or replace function sk_creation_update(p_id uuid, p_code text, p_title text, p_delete boolean) returns json
language plpgsql security invoker set search_path = public as $$
begin
  perform sk_me(p_id);
  update sk_creations set
    title = coalesce(nullif(btrim(p_title), ''), title),
    status = case when p_delete then 'deleted' else status end
  where code = p_code and owner_id = (select auth.uid()) and status = 'public';
  if not found then raise exception 'not found'; end if;
  return json_build_object('ok', true);
end $$;;

-- the gallery. p_sort: 'trending' (plays and likes of the last 7 days), 'likes', 'played' (finished by the most
-- players), 'new'. p_game null = every game. Without the data itself (the list stays small); the thumbnail comes from p_with_data.
create or replace function sk_gallery(p_sort text, p_game text, p_limit integer default 24, p_offset integer default 0, p_with_data boolean default true)
returns table (code text, game text, title text, data jsonb, created_at timestamptz, author text, avatar text, author_code text,
  plays bigint, finishes bigint, likes bigint, trend bigint)
language sql security invoker set search_path = public stable as $$
  select c.code, c.game, c.title, case when p_with_data then c.data end, c.created_at, pl.name, pl.avatar, pl.friend_code,
    s.plays, s.finishes, s.likes, s.trend
  from sk_creations c
  join sk_players pl on pl.id = c.player_id
  cross join lateral (
    select
      (select count(*) from sk_creation_plays p where p.creation_id = c.id) as plays,
      (select count(*) from sk_creation_plays p where p.creation_id = c.id and p.finished_at is not null) as finishes,
      (select count(*) from sk_creation_likes l where l.creation_id = c.id) as likes,
      (select count(*) from sk_creation_plays p where p.creation_id = c.id and p.started_at > now() - interval '7 days')
        + 3 * (select count(*) from sk_creation_likes l where l.creation_id = c.id and l.created_at > now() - interval '7 days') as trend
  ) s
  where c.status = 'public' and (p_game is null or c.game = p_game)
    and (c.reviewed or (select count(*) from sk_creation_reports r where r.creation_id = c.id and r.counts) < 3)
  order by
    case when p_sort = 'trending' then s.trend end desc nulls last,
    case when p_sort = 'likes' then s.likes end desc nulls last,
    case when p_sort = 'played' then s.finishes end desc nulls last,
    c.created_at desc
  limit least(greatest(coalesce(p_limit, 24), 1), 60) offset greatest(coalesce(p_offset, 0), 0)
$$;;

-- one creation by its code (also hidden ones: a link someone shared keeps working), with counts and the top 10
-- of signed-in players. p_better = 'min' or 'max' (from the game's score), null = no board.
create or replace function sk_creation_get(p_code text, p_better text default null) returns json
language sql security invoker set search_path = public stable as $$
  select json_build_object(
    'code', c.code, 'game', c.game, 'title', c.title, 'data', c.data, 'check', c.check_kind, 'proof', c.proof,
    'created_at', c.created_at, 'author', pl.name, 'avatar', pl.avatar, 'author_code', pl.friend_code,
    'plays', (select count(*) from sk_creation_plays p where p.creation_id = c.id),
    'finishes', (select count(*) from sk_creation_plays p where p.creation_id = c.id and p.finished_at is not null),
    'likes', (select count(*) from sk_creation_likes l where l.creation_id = c.id),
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

-- what you did with a creation: played, finished, best score, liked, made it yourself (whether you reported it stays on the device)
create or replace function sk_creation_me(p_id uuid, p_code text) returns json
language plpgsql security invoker set search_path = public as $$
declare v uuid; v_owner uuid; p sk_creation_plays;
begin
  perform sk_me(p_id);
  select id, owner_id into v, v_owner from sk_creations where code = p_code and status = 'public';
  if v is null then raise exception 'not found'; end if;
  select * into p from sk_creation_plays where creation_id = v and player_id = p_id;
  return json_build_object(
    'played', p.creation_id is not null, 'finished', p.finished_at is not null, 'score', p.score,
    'liked', exists (select 1 from sk_creation_likes where creation_id = v and player_id = p_id),
    'mine', v_owner = (select auth.uid()));
end $$;;

-- start playing (counts once per player)
create or replace function sk_creation_play(p_id uuid, p_code text) returns json
language plpgsql security invoker set search_path = public as $$
declare v uuid;
begin
  perform sk_me(p_id);
  select id into v from sk_creations where code = p_code and status = 'public';
  if v is null then raise exception 'not found'; end if;
  insert into sk_creation_plays (creation_id, player_id) values (v, p_id) on conflict do nothing;
  return json_build_object('ok', true);
end $$;;

-- finished it; keeps your best score (p_better 'min' or 'max', null for games without a score)
create or replace function sk_creation_finish(p_id uuid, p_code text, p_score integer, p_better text) returns json
language plpgsql security invoker set search_path = public as $$
declare v uuid;
begin
  perform sk_me(p_id);
  select id into v from sk_creations where code = p_code and status = 'public';
  if v is null then raise exception 'not found'; end if;
  insert into sk_creation_plays (creation_id, player_id) values (v, p_id) on conflict do nothing;
  update sk_creation_plays set
    finished_at = coalesce(finished_at, now()),
    score = case
      when p_score is null then score
      when score is null then p_score
      when p_better = 'min' then least(score, p_score)
      when p_better = 'max' then greatest(score, p_score)
      else score end
  where creation_id = v and player_id = p_id;
  return json_build_object('ok', true);
end $$;;

create or replace function sk_creation_like(p_id uuid, p_code text, p_on boolean) returns json
language plpgsql security invoker set search_path = public as $$
declare v uuid;
begin
  perform sk_me(p_id);
  select id into v from sk_creations where code = p_code and status = 'public';
  if v is null then raise exception 'not found'; end if;
  if p_on then insert into sk_creation_likes (creation_id, player_id) values (v, p_id) on conflict do nothing;
  else delete from sk_creation_likes where creation_id = v and player_id = p_id; end if;
  return json_build_object('likes', (select count(*) from sk_creation_likes where creation_id = v));
end $$;;

create or replace function sk_creation_report(p_id uuid, p_code text, p_reason text) returns json
language plpgsql security invoker set search_path = public as $$
declare v uuid;
begin
  perform sk_me(p_id);
  select id into v from sk_creations where code = p_code and status = 'public';
  if v is null then raise exception 'not found'; end if;
  insert into sk_creation_reports (creation_id, player_id, reason) values (v, p_id, p_reason) on conflict do nothing;
  return json_build_object('ok', true);
end $$;;

-- your own creations (all your players of this user), newest first, with counts
create or replace function sk_creations_mine(p_id uuid) returns json
language plpgsql security invoker set search_path = public as $$
begin
  perform sk_me(p_id);
  return coalesce((select json_agg(x order by x.created_at desc) from (
    select c.code, c.game, c.title, c.created_at,
      (select count(*) from sk_creation_plays p where p.creation_id = c.id) as plays,
      (select count(*) from sk_creation_plays p where p.creation_id = c.id and p.finished_at is not null) as finishes,
      (select count(*) from sk_creation_likes l where l.creation_id = c.id) as likes,
      not c.reviewed and (select count(*) from sk_creation_reports r where r.creation_id = c.id and r.counts) >= 3 as hidden
    from sk_creations c where c.owner_id = (select auth.uid()) and c.status = 'public' limit 200) x), '[]'::json);
end $$;;

revoke all on function sk_creation_publish(uuid, text, text, jsonb, text, jsonb) from public, anon;;
grant execute on function sk_creation_publish(uuid, text, text, jsonb, text, jsonb) to authenticated;;
revoke all on function sk_creation_update(uuid, text, text, boolean) from public, anon;;
grant execute on function sk_creation_update(uuid, text, text, boolean) to authenticated;;
grant execute on function sk_gallery(text, text, integer, integer, boolean) to anon, authenticated;;
grant execute on function sk_creation_get(text, text) to anon, authenticated;;
revoke all on function sk_creation_me(uuid, text) from public, anon;;
grant execute on function sk_creation_me(uuid, text) to authenticated;;
revoke all on function sk_creation_play(uuid, text) from public, anon;;
grant execute on function sk_creation_play(uuid, text) to authenticated;;
revoke all on function sk_creation_finish(uuid, text, integer, text) from public, anon;;
grant execute on function sk_creation_finish(uuid, text, integer, text) to authenticated;;
revoke all on function sk_creation_like(uuid, text, boolean) from public, anon;;
grant execute on function sk_creation_like(uuid, text, boolean) to authenticated;;
revoke all on function sk_creation_report(uuid, text, text) from public, anon;;
grant execute on function sk_creation_report(uuid, text, text) to authenticated;;
revoke all on function sk_creations_mine(uuid) from public, anon;;
grant execute on function sk_creations_mine(uuid) to authenticated;;
