-- Playdeck online: schema voor Guard Hosting (managed PostgreSQL + Data API).
-- Principe: elke speler heeft een Infaris Auth-identiteit (een anoniem account, of het account waarmee hij
-- inlogt voor de cloud). Met dat token draait de Data API als rol "authenticated" en is auth.uid() de gebruiker.
-- Alle sk_*-functies zijn SECURITY INVOKER: ze draaien met de rechten van de aanroeper en RLS bepaalt wat die mag.
-- Een speler (profiel) is van één gebruiker (owner_id). Het geheim van een speler dient alleen nog om hem naar een
-- andere gebruiker te verhuizen (sk_claim), bijvoorbeeld na inloggen of op een nieuw toestel; het staat gehasht.
-- Alleen ranglijsten en tellingen zijn ook voor anon (zonder token) te lezen.
-- Elk statement staat los (gescheiden door een regel met ";;") voor `hosting db change`; alles is opnieuw uit te voeren.

create extension if not exists pgcrypto;;

create table if not exists sk_players (
  id uuid primary key default gen_random_uuid(),
  secret_hash text not null,
  name text not null check (char_length(name) between 1 and 20),
  avatar text not null default '🙂' check (char_length(avatar) <= 8),
  friend_code text not null unique,
  xp integer not null default 0 check (xp >= 0),
  level integer not null default 1 check (level between 1 and 999),
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);;

create table if not exists sk_friends (
  player_id uuid not null references sk_players(id) on delete cascade,
  friend_id uuid not null references sk_players(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (player_id, friend_id),
  check (player_id <> friend_id)
);;

create table if not exists sk_daily (
  player_id uuid not null references sk_players(id) on delete cascade,
  game text not null check (game ~ '^[a-z0-9-]{1,40}$'),
  day date not null,
  win boolean not null,
  score integer,
  hints integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (player_id, game, day)
);;
create index if not exists sk_daily_board on sk_daily (game, day, win, score);;

create table if not exists sk_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  game text not null check (game ~ '^[a-z0-9-]{1,40}$'),
  options jsonb not null default '{}'::jsonb,
  seed bigint not null,
  host_id uuid not null references sk_players(id) on delete cascade,
  guest_id uuid references sk_players(id) on delete cascade,
  public boolean not null default false,
  status text not null default 'open' check (status in ('open', 'playing', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);;
create unique index if not exists sk_rooms_code_open on sk_rooms (code) where status <> 'closed';;
create index if not exists sk_rooms_quick on sk_rooms (game, public, status, created_at);;

create table if not exists sk_messages (
  id bigserial primary key,
  room_id uuid not null references sk_rooms(id) on delete cascade,
  sender uuid not null references sk_players(id) on delete cascade,
  body jsonb not null check (pg_column_size(body) < 4096),
  created_at timestamptz not null default now()
);;
create index if not exists sk_messages_room on sk_messages (room_id, id);;

alter table sk_players enable row level security;;
alter table sk_friends enable row level security;;
alter table sk_daily enable row level security;;
alter table sk_rooms enable row level security;;
alter table sk_messages enable row level security;;


-- ---------- eigenaar per speler (Infaris Auth) ----------
alter table sk_players add column if not exists owner_id uuid;;
alter table sk_players alter column secret_hash drop not null;;
create index if not exists sk_players_owner on sk_players (owner_id);;

-- de oude SECURITY DEFINER-functies met (id, geheim) verdwijnen
drop function if exists sk_register(text, text);;
drop function if exists sk_update_profile(uuid, text, text, text, integer, integer);;
drop function if exists sk_submit_daily(uuid, text, text, date, boolean, integer, integer);;
drop function if exists sk_add_friend(uuid, text, text);;
drop function if exists sk_friends(uuid, text, date);;
drop function if exists sk_quickmatch(uuid, text, text, jsonb);;
drop function if exists sk_room_create(uuid, text, text, jsonb, boolean);;
drop function if exists sk_room_join(uuid, text, text);;
drop function if exists sk_room_send(uuid, text, uuid, jsonb);;
drop function if exists sk_room_poll(uuid, text, uuid, bigint);;
drop function if exists sk_room_leave(uuid, text, uuid);;
drop function if exists sk_auth(uuid, text);;

-- ---------- rechten en RLS ----------
-- spelers: openbare velden voor iedereen leesbaar (ranglijsten, vrienden); het geheim nooit
drop policy if exists sk_players_read on sk_players;;
create policy sk_players_read on sk_players for select to anon, authenticated using (true);;
drop policy if exists sk_players_insert on sk_players;;
create policy sk_players_insert on sk_players for insert to authenticated with check (owner_id = (select auth.uid()));;
-- bijwerken: je eigen speler, of een speler waarvan je het geheim kent (sk_claim zet het in sk.claim)
drop policy if exists sk_players_update on sk_players;;
create policy sk_players_update on sk_players for update to authenticated
  using (owner_id = (select auth.uid()) or secret_hash = encode(digest(coalesce(nullif(current_setting('sk.claim', true), ''), gen_random_uuid()::text), 'sha256'), 'hex'))
  with check (owner_id = (select auth.uid()));;
revoke all on sk_players from anon, authenticated;;
grant select (id, name, avatar, friend_code, xp, level, created_at, last_seen) on sk_players to anon;;
grant select (id, name, avatar, friend_code, xp, level, created_at, last_seen, owner_id) on sk_players to authenticated;;
grant insert (id, secret_hash, name, avatar, friend_code, owner_id) on sk_players to authenticated;;
grant update (name, avatar, xp, level, last_seen, owner_id) on sk_players to authenticated;;

-- vrienden: je ziet de vriendschappen van je eigen spelers; toevoegen gaat in beide richtingen
drop policy if exists sk_friends_read on sk_friends;;
create policy sk_friends_read on sk_friends for select to authenticated
  using (exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid())));;
drop policy if exists sk_friends_insert on sk_friends;;
create policy sk_friends_insert on sk_friends for insert to authenticated
  with check (exists (select 1 from sk_players p where p.id in (player_id, friend_id) and p.owner_id = (select auth.uid())));;
revoke all on sk_friends from anon, authenticated;;
grant select, insert on sk_friends to authenticated;;

-- dagelijkse uitdaging: uitslagen zijn openbaar, alleen je eigen speler kan inzenden
drop policy if exists sk_daily_read on sk_daily;;
create policy sk_daily_read on sk_daily for select to anon, authenticated using (true);;
drop policy if exists sk_daily_insert on sk_daily;;
create policy sk_daily_insert on sk_daily for insert to authenticated
  with check (exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid())));;
revoke all on sk_daily from anon, authenticated;;
grant select on sk_daily to anon, authenticated;;
grant insert on sk_daily to authenticated;;

-- kamers: je eigen kamers, plus open kamers (meedoen met een code of snel spel)
drop policy if exists sk_rooms_read on sk_rooms;;
create policy sk_rooms_read on sk_rooms for select to authenticated using (
  status = 'open' or exists (select 1 from sk_players p where p.id in (host_id, guest_id) and p.owner_id = (select auth.uid())));;
drop policy if exists sk_rooms_insert on sk_rooms;;
create policy sk_rooms_insert on sk_rooms for insert to authenticated
  with check (exists (select 1 from sk_players p where p.id = host_id and p.owner_id = (select auth.uid())));;
-- bijwerken: je eigen kamer, een open kamer zonder gast (meedoen), of een verlaten kamer (sluiten)
drop policy if exists sk_rooms_update on sk_rooms;;
create policy sk_rooms_update on sk_rooms for update to authenticated
  using (
    exists (select 1 from sk_players p where p.id in (host_id, guest_id) and p.owner_id = (select auth.uid()))
    or (status = 'open' and guest_id is null)
    or updated_at < now() - interval '2 hours')
  with check (
    status = 'closed'
    or exists (select 1 from sk_players p where p.id in (host_id, guest_id) and p.owner_id = (select auth.uid())));;
revoke all on sk_rooms from anon, authenticated;;
grant select, insert, update on sk_rooms to authenticated;;

-- berichten: alleen binnen een kamer waar een van je spelers in zit
drop policy if exists sk_messages_read on sk_messages;;
create policy sk_messages_read on sk_messages for select to authenticated using (exists (
  select 1 from sk_rooms r join sk_players p on p.id in (r.host_id, r.guest_id)
  where r.id = room_id and p.owner_id = (select auth.uid())));;
drop policy if exists sk_messages_insert on sk_messages;;
create policy sk_messages_insert on sk_messages for insert to authenticated with check (
  exists (select 1 from sk_players p where p.id = sender and p.owner_id = (select auth.uid()))
  and exists (select 1 from sk_rooms r where r.id = room_id and sender in (r.host_id, r.guest_id)));;
revoke all on sk_messages from anon, authenticated;;
grant select, insert on sk_messages to authenticated;;
grant usage on sequence sk_messages_id_seq to authenticated;;

-- ---------- functies ----------
-- je eigen speler, of een fout; houdt last_seen bij. Staat ook in de API (onschadelijk): het platform haalt
-- rechten weg op functies die er niet in staan, en de andere functies roepen hem aan.
create or replace function sk_me(p_id uuid) returns uuid
language plpgsql security invoker set search_path = public as $$
begin
  if (select auth.uid()) is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  update sk_players set last_seen = now() where id = p_id and owner_id = (select auth.uid());
  if not found then raise exception 'not owner' using errcode = '28000'; end if;
  return p_id;
end $$;;

create or replace function sk_register(p_name text, p_avatar text) returns json
language plpgsql security invoker set search_path = public as $$
declare v_secret text := encode(gen_random_bytes(24), 'hex'); v_code text; v_id uuid := gen_random_uuid();
begin
  if (select auth.uid()) is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  loop
    v_code := upper(substr(translate(encode(gen_random_bytes(6), 'base64'), '+/=0O1Il', 'XYZABCDE'), 1, 6));
    exit when not exists (select 1 from sk_players where friend_code = v_code);
  end loop;
  insert into sk_players (id, secret_hash, name, avatar, friend_code, owner_id)
  values (v_id, encode(digest(v_secret, 'sha256'), 'hex'), left(coalesce(nullif(trim(p_name), ''), 'Speler'), 20), left(coalesce(p_avatar, '🙂'), 8), v_code, (select auth.uid()));
  return json_build_object('id', v_id, 'secret', v_secret, 'friend_code', v_code);
end $$;;

-- een speler overnemen met zijn geheim (nieuw toestel, ingelogd, of een speler van voor de accounts)
create or replace function sk_claim(p_id uuid, p_secret text) returns json
language plpgsql security invoker set search_path = public as $$
declare v_code text;
begin
  if (select auth.uid()) is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  perform set_config('sk.claim', coalesce(p_secret, ''), true);
  update sk_players set owner_id = (select auth.uid()), last_seen = now() where id = p_id returning friend_code into v_code;
  perform set_config('sk.claim', '', true);
  if v_code is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  return json_build_object('friend_code', v_code);
end $$;;

create or replace function sk_update_profile(p_id uuid, p_name text, p_avatar text, p_xp integer, p_level integer) returns json
language plpgsql security invoker set search_path = public as $$
declare v_code text;
begin
  perform sk_me(p_id);
  update sk_players set
    name = left(coalesce(nullif(trim(p_name), ''), name), 20),
    avatar = left(coalesce(p_avatar, avatar), 8),
    xp = greatest(xp, least(coalesce(p_xp, xp), 10000000)),
    level = greatest(level, least(coalesce(p_level, level), 999))
  where id = p_id returning friend_code into v_code;
  return json_build_object('friend_code', v_code);
end $$;;

create or replace function sk_submit_daily(p_id uuid, p_game text, p_day date, p_win boolean, p_score integer, p_hints integer) returns json
language plpgsql security invoker set search_path = public as $$
begin
  perform sk_me(p_id);
  if p_day < current_date - 1 or p_day > current_date + 1 then raise exception 'invalid day'; end if;
  insert into sk_daily (player_id, game, day, win, score, hints)
  values (p_id, p_game, p_day, p_win, p_score, greatest(coalesce(p_hints, 0), 0))
  on conflict do nothing;
  return json_build_object('ok', true);
end $$;;

-- ranglijst van een dagelijkse uitdaging; p_better = 'min' of 'max'
create or replace function sk_daily_board(p_game text, p_day date, p_better text, p_limit integer default 50)
returns table (rank bigint, name text, avatar text, score integer, hints integer, friend_code text)
language sql security invoker set search_path = public stable as $$
  select row_number() over (order by case when p_better = 'min' then d.score end asc, case when p_better = 'max' then d.score end desc, d.hints, d.created_at),
         pl.name, pl.avatar, d.score, d.hints, pl.friend_code
  from sk_daily d join sk_players pl on pl.id = d.player_id
  where d.game = p_game and d.day = p_day and d.win
  order by 1 limit least(coalesce(p_limit, 50), 200)
$$;;

create or replace function sk_daily_count(p_game text, p_day date) returns json
language sql security invoker set search_path = public stable as $$
  select json_build_object('players', count(*), 'wins', count(*) filter (where win)) from sk_daily where game = p_game and day = p_day
$$;;

create or replace function sk_add_friend(p_id uuid, p_code text) returns json
language plpgsql security invoker set search_path = public as $$
declare f record;
begin
  perform sk_me(p_id);
  select id, name, avatar into f from sk_players where friend_code = upper(trim(p_code));
  if not found then raise exception 'unknown code'; end if;
  if f.id = p_id then raise exception 'own code'; end if;
  insert into sk_friends (player_id, friend_id) values (p_id, f.id) on conflict do nothing;
  insert into sk_friends (player_id, friend_id) values (f.id, p_id) on conflict do nothing;
  return json_build_object('name', f.name, 'avatar', f.avatar);
end $$;;

create or replace function sk_friends(p_id uuid, p_day date)
returns table (name text, avatar text, friend_code text, xp integer, level integer, last_seen timestamptz, today json)
language plpgsql security invoker set search_path = public as $$
begin
  perform sk_me(p_id);
  return query
  select f.name, f.avatar, f.friend_code, f.xp, f.level, f.last_seen,
         (select coalesce(json_object_agg(d.game, json_build_object('win', d.win, 'score', d.score, 'hints', d.hints)), '{}'::json) from sk_daily d where d.player_id = f.id and d.day = p_day)
  from sk_friends fr join sk_players f on f.id = fr.friend_id
  where fr.player_id = p_id
  union all
  select p.name, p.avatar, p.friend_code, p.xp, p.level, p.last_seen,
         (select coalesce(json_object_agg(d.game, json_build_object('win', d.win, 'score', d.score, 'hints', d.hints)), '{}'::json) from sk_daily d where d.player_id = p.id and d.day = p_day)
  from sk_players p where p.id = p_id;
end $$;;

create or replace function sk_top_players(p_limit integer default 50)
returns table (rank bigint, name text, avatar text, level integer, xp integer)
language sql security invoker set search_path = public stable as $$
  select row_number() over (order by xp desc, created_at), name, avatar, level, xp
  from sk_players where last_seen > now() - interval '30 days'
  order by xp desc, created_at limit least(coalesce(p_limit, 50), 200)
$$;;

-- kamers: privé (met code) of openbaar (snel spel)
create or replace function sk_room_create(p_id uuid, p_game text, p_options jsonb, p_public boolean) returns json
language plpgsql security invoker set search_path = public as $$
declare v_code text; r sk_rooms;
begin
  perform sk_me(p_id);
  update sk_rooms set status = 'closed' where host_id = p_id and status <> 'closed';
  update sk_rooms set status = 'closed' where status <> 'closed' and updated_at < now() - interval '2 hours';
  loop
    v_code := lpad((floor(random() * 10000))::int::text, 4, '0');
    exit when not exists (select 1 from sk_rooms where code = v_code and status <> 'closed');
  end loop;
  insert into sk_rooms (code, game, options, seed, host_id, public)
  values (v_code, p_game, coalesce(p_options, '{}'::jsonb), floor(random() * 4294967295)::bigint, p_id, coalesce(p_public, false))
  returning * into r;
  return json_build_object('room', r.id, 'code', r.code, 'seed', r.seed, 'options', r.options, 'host', true);
end $$;;

create or replace function sk_room_join(p_id uuid, p_code text) returns json
language plpgsql security invoker set search_path = public as $$
declare r sk_rooms; me record; h record;
begin
  perform sk_me(p_id);
  select * into r from sk_rooms where code = trim(p_code) and status = 'open' and guest_id is null and host_id <> p_id for update;
  if not found then raise exception 'room not found'; end if;
  update sk_rooms set guest_id = p_id, status = 'playing', updated_at = now() where id = r.id;
  select name, avatar into me from sk_players where id = p_id;
  select name, avatar into h from sk_players where id = r.host_id;
  insert into sk_messages (room_id, sender, body) values (r.id, p_id, json_build_object('t', 'hello', 'name', me.name, 'avatar', me.avatar)::jsonb);
  return json_build_object('room', r.id, 'code', r.code, 'game', r.game, 'seed', r.seed, 'options', r.options, 'host', false, 'opponent', h.name, 'opponentAvatar', h.avatar);
end $$;;

-- snel spel: neem een wachtende openbare kamer voor dit spel, of maak er een
create or replace function sk_quickmatch(p_id uuid, p_game text, p_options jsonb) returns json
language plpgsql security invoker set search_path = public as $$
declare r sk_rooms;
begin
  perform sk_me(p_id);
  select * into r from sk_rooms
  where game = p_game and public and status = 'open' and guest_id is null and host_id <> p_id and updated_at > now() - interval '2 minutes'
  order by created_at limit 1 for update skip locked;
  if found then return sk_room_join(p_id, r.code); end if;
  return sk_room_create(p_id, p_game, p_options, true);
end $$;;

create or replace function sk_room_send(p_id uuid, p_room uuid, p_body jsonb) returns bigint
language plpgsql security invoker set search_path = public as $$
declare v bigint;
begin
  perform sk_me(p_id);
  if not exists (select 1 from sk_rooms where id = p_room and status <> 'closed' and (host_id = p_id or guest_id = p_id)) then raise exception 'not in room'; end if;
  insert into sk_messages (room_id, sender, body) values (p_room, p_id, p_body) returning id into v;
  update sk_rooms set updated_at = now() where id = p_room;
  return v;
end $$;;

-- berichten van de tegenstander na p_after; houdt ook een wachtende kamer levend
create or replace function sk_room_poll(p_id uuid, p_room uuid, p_after bigint)
returns table (id bigint, body jsonb, status text)
language plpgsql security invoker set search_path = public as $$
declare r sk_rooms;
begin
  perform sk_me(p_id);
  select * into r from sk_rooms where sk_rooms.id = p_room and (host_id = p_id or guest_id = p_id);
  if not found then raise exception 'not in room'; end if;
  update sk_rooms set updated_at = now() where sk_rooms.id = p_room and r.status = 'open';
  return query select m.id, m.body, r.status from sk_messages m where m.room_id = p_room and m.id > coalesce(p_after, 0) and m.sender <> p_id order by m.id limit 100;
  if not found then return query select 0::bigint, null::jsonb, r.status; end if;
end $$;;

create or replace function sk_room_leave(p_id uuid, p_room uuid) returns void
language plpgsql security invoker set search_path = public as $$
begin
  perform sk_me(p_id);
  update sk_rooms set status = 'closed' where id = p_room and (host_id = p_id or guest_id = p_id);
end $$;;

-- ---------- Op je gemak: beurtspellen zonder dat je tegelijk online hoeft te zijn ----------
-- Een potje bewaart alleen de zettenlijst; de spelregels draaien in de app (zetten worden opnieuw
-- afgespeeld vanaf de seed). De server bewaakt wie aan zet is en de volgorde van de zetten.
-- Net als de rest SECURITY INVOKER met RLS; alleen sk_async_inbox werkt ook met id en geheim zonder token
-- (de service worker kijkt daarmee op de achtergrond of je aan zet bent).
create table if not exists sk_async (
  id uuid primary key default gen_random_uuid(),
  code text,
  game text not null check (game ~ '^[a-z0-9-]{1,40}$'),
  options jsonb not null default '{}'::jsonb,
  seed bigint not null,
  p0 uuid not null references sk_players(id) on delete cascade,
  p1 uuid references sk_players(id) on delete cascade,
  turn smallint not null default 0 check (turn in (0, 1)),
  n integer not null default 0,
  moves jsonb not null default '[]'::jsonb check (pg_column_size(moves) < 65536),
  status text not null default 'open' check (status in ('open', 'active', 'done')),
  winner smallint check (winner in (-1, 0, 1)),
  resigned smallint check (resigned in (0, 1)),
  seen0 integer not null default 0,
  seen1 integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);;
create unique index if not exists sk_async_code on sk_async (code) where status = 'open';;
create index if not exists sk_async_p0 on sk_async (p0, status, updated_at);;
create index if not exists sk_async_p1 on sk_async (p1, status, updated_at);;
alter table sk_async enable row level security;;


-- de oude SECURITY DEFINER-functies met (id, geheim) verdwijnen
drop function if exists sk_async_row(sk_async, uuid);;
drop function if exists sk_async_create(uuid, text, text, jsonb, text);;
drop function if exists sk_async_join(uuid, text, text);;
drop function if exists sk_async_list(uuid, text);;
drop function if exists sk_async_get(uuid, text, uuid, integer);;
drop function if exists sk_async_move(uuid, text, uuid, integer, jsonb, integer, integer);;
drop function if exists sk_async_resign(uuid, text, uuid);;

-- je eigen potjes (en open uitnodigingen, om mee te doen met een code)
drop policy if exists sk_async_read on sk_async;;
create policy sk_async_read on sk_async for select to authenticated using (
  status = 'open' or exists (select 1 from sk_players p where p.id in (p0, p1) and p.owner_id = (select auth.uid())));;
-- met het geheim van een speler in het potje (sk_async_inbox zet sk.player en sk.secret); ook zonder token.
-- De view geeft alleen het id terug als het geheim klopt, nooit de hash (hij leest sk_players als eigenaar).
create or replace view sk_secret_ok as
  select id from sk_players
  where id = nullif(current_setting('sk.player', true), '')::uuid
    and secret_hash = encode(digest(coalesce(nullif(current_setting('sk.secret', true), ''), gen_random_uuid()::text), 'sha256'), 'hex');;
revoke all on sk_secret_ok from public;;
grant select on sk_secret_ok to anon, authenticated;;
drop policy if exists sk_async_read_secret on sk_async;;
create policy sk_async_read_secret on sk_async for select to anon, authenticated
  using (exists (select 1 from sk_secret_ok v where v.id in (p0, p1)));;
drop policy if exists sk_async_insert on sk_async;;
create policy sk_async_insert on sk_async for insert to authenticated
  with check (exists (select 1 from sk_players p where p.id = p0 and p.owner_id = (select auth.uid())));;
-- bijwerken: je eigen potje, of een open uitnodiging zonder tweede speler (meedoen)
drop policy if exists sk_async_update on sk_async;;
create policy sk_async_update on sk_async for update to authenticated
  using (exists (select 1 from sk_players p where p.id in (p0, p1) and p.owner_id = (select auth.uid())) or (status = 'open' and p1 is null))
  with check (exists (select 1 from sk_players p where p.id in (p0, p1) and p.owner_id = (select auth.uid())));;
drop policy if exists sk_async_delete on sk_async;;
create policy sk_async_delete on sk_async for delete to authenticated
  using (exists (select 1 from sk_players p where p.id in (p0, p1) and p.owner_id = (select auth.uid())));;
revoke all on sk_async from anon, authenticated;;
grant select on sk_async to anon, authenticated;;
grant insert, update, delete on sk_async to authenticated;;

-- weergave van een potje voor speler p (zonder zetten). Staat in de API (onschadelijk: alleen wat je al mag zien),
-- omdat het platform rechten weghaalt op functies die er niet in staan.
create or replace function sk_async_row(p_game uuid, p uuid) returns json
language sql security invoker set search_path = public stable as $$
  select json_build_object(
    'id', a.id, 'code', a.code, 'game', a.game, 'options', a.options, 'seed', a.seed,
    'seat', case when a.p0 = p then 0 else 1 end, 'turn', a.turn, 'n', a.n, 'status', a.status,
    'winner', a.winner, 'resigned', a.resigned, 'updated_at', a.updated_at,
    'my_turn', a.status = 'active' and ((a.turn = 0 and a.p0 = p) or (a.turn = 1 and a.p1 = p)),
    'unseen', greatest(0, a.n - case when a.p0 = p then a.seen0 else a.seen1 end),
    'players', json_build_array(
      (select json_build_object('name', name, 'avatar', avatar, 'friend_code', friend_code) from sk_players where id = a.p0),
      (select json_build_object('name', name, 'avatar', avatar, 'friend_code', friend_code) from sk_players where id = a.p1)))
  from sk_async a where a.id = p_game
$$;;

-- nieuw potje: tegen een vriend (p_friend = vriendcode) of met een uitnodigingscode (p_friend leeg)
create or replace function sk_async_create(p_id uuid, p_game text, p_options jsonb, p_friend text) returns json
language plpgsql security invoker set search_path = public as $$
declare v_friend uuid; v_id uuid; v_code text;
begin
  perform sk_me(p_id);
  if (select count(*) from sk_async where (p0 = p_id or p1 = p_id) and status <> 'done') >= 50 then raise exception 'too many games'; end if;
  if coalesce(trim(p_friend), '') <> '' then
    select id into v_friend from sk_players where friend_code = upper(trim(p_friend));
    if not found then raise exception 'unknown code'; end if;
    if v_friend = p_id then raise exception 'own code'; end if;
    insert into sk_async (game, options, seed, p0, p1, status)
    values (p_game, coalesce(p_options, '{}'::jsonb), floor(random() * 4294967295)::bigint, p_id, v_friend, 'active') returning id into v_id;
  else
    loop
      v_code := upper(substr(translate(encode(gen_random_bytes(6), 'base64'), '+/=0O1Il', 'XYZABCDE'), 1, 6));
      exit when not exists (select 1 from sk_async where code = v_code and status = 'open');
    end loop;
    insert into sk_async (code, game, options, seed, p0, status)
    values (v_code, p_game, coalesce(p_options, '{}'::jsonb), floor(random() * 4294967295)::bigint, p_id, 'open') returning id into v_id;
  end if;
  return sk_async_row(v_id, p_id);
end $$;;

create or replace function sk_async_join(p_id uuid, p_code text) returns json
language plpgsql security invoker set search_path = public as $$
declare a sk_async;
begin
  perform sk_me(p_id);
  select * into a from sk_async where code = upper(trim(p_code)) and status = 'open' for update;
  if not found then
    -- al meegedaan: geef het bestaande potje terug
    select * into a from sk_async where code = upper(trim(p_code)) and (p0 = p_id or p1 = p_id) order by created_at desc limit 1;
    if found then return sk_async_row(a.id, p_id); end if;
    raise exception 'game not found';
  end if;
  if a.p0 = p_id then return sk_async_row(a.id, p_id); end if;
  update sk_async set p1 = p_id, status = 'active', updated_at = now() where id = a.id;
  insert into sk_friends (player_id, friend_id) values (a.p0, p_id) on conflict do nothing;
  insert into sk_friends (player_id, friend_id) values (p_id, a.p0) on conflict do nothing;
  return sk_async_row(a.id, p_id);
end $$;;

-- mijn potjes: lopend en de laatste afgelopen
create or replace function sk_async_list(p_id uuid) returns json
language plpgsql security invoker set search_path = public as $$
begin
  perform sk_me(p_id);
  return coalesce((select json_agg(sk_async_row(a.id, p_id) order by a.updated_at desc) from sk_async a
    where (a.p0 = p_id or a.p1 = p_id) and (a.status <> 'done' or a.id in (
      select d.id from sk_async d where (d.p0 = p_id or d.p1 = p_id) and d.status = 'done' order by d.updated_at desc limit 20))), '[]'::json);
end $$;;

-- één potje met zetten (vanaf zet p_after); markeert ze als gezien
create or replace function sk_async_get(p_id uuid, p_game uuid, p_after integer) returns json
language plpgsql security invoker set search_path = public as $$
declare a sk_async; v json;
begin
  perform sk_me(p_id);
  select * into a from sk_async where id = p_game and (p0 = p_id or p1 = p_id);
  if not found then raise exception 'game not found'; end if;
  if a.p0 = p_id then update sk_async set seen0 = a.n where id = a.id; else update sk_async set seen1 = a.n where id = a.id; end if;
  v := sk_async_row(a.id, p_id);
  return (v::jsonb || jsonb_build_object('moves',
    (select coalesce(jsonb_agg(e order by i), '[]'::jsonb) from jsonb_array_elements(a.moves) with ordinality t(e, i) where i > greatest(coalesce(p_after, 0), 0))))::json;
end $$;;

-- een zet: alleen de speler aan zet, en alleen als zet nummer p_n (voorkomt dubbel versturen)
-- p_next = wie daarna aan zet is; p_winner = null (loopt nog), -1 (gelijk), 0 of 1
create or replace function sk_async_move(p_id uuid, p_game uuid, p_n integer, p_move jsonb, p_next integer, p_winner integer) returns json
language plpgsql security invoker set search_path = public as $$
declare a sk_async; seat int;
begin
  perform sk_me(p_id);
  select * into a from sk_async where id = p_game and (p0 = p_id or p1 = p_id) for update;
  if not found then raise exception 'game not found'; end if;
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
  return sk_async_row(a.id, p_id);
end $$;;

-- opgeven (of een open uitnodiging intrekken)
create or replace function sk_async_resign(p_id uuid, p_game uuid) returns json
language plpgsql security invoker set search_path = public as $$
declare a sk_async; seat int;
begin
  perform sk_me(p_id);
  select * into a from sk_async where id = p_game and (p0 = p_id or p1 = p_id) for update;
  if not found then raise exception 'game not found'; end if;
  if a.status = 'open' then delete from sk_async where id = a.id; return json_build_object('deleted', true); end if;
  if a.status = 'done' then return sk_async_row(a.id, p_id); end if;
  seat := case when a.p0 = p_id then 0 else 1 end;
  update sk_async set status = 'done', winner = 1 - seat, resigned = seat, updated_at = now() where id = a.id;
  return sk_async_row(a.id, p_id);
end $$;;

-- licht: hoeveel potjes wachten op mij (voor meldingen, ook vanuit de service worker, die geen token heeft).
-- Met id en geheim: de RLS-regel sk_async_read_secret laat alleen potjes van die speler zien.
create or replace function sk_async_inbox(p_id uuid, p_secret text) returns json
language plpgsql security invoker set search_path = public as $$
declare v json;
begin
  perform set_config('sk.player', coalesce(p_id::text, ''), true);
  perform set_config('sk.secret', coalesce(p_secret, ''), true);
  select json_build_object('my_turn', count(*) filter (where status = 'active' and ((turn = 0 and p0 = p_id) or (turn = 1 and p1 = p_id))),
    'latest', max(updated_at) filter (where status = 'active' and ((turn = 0 and p0 = p_id) or (turn = 1 and p1 = p_id))),
    'games', coalesce(json_agg(json_build_object('id', id, 'game', game, 'updated_at', updated_at,
      'from', (select name from sk_players where id = case when p0 = p_id then p1 else p0 end)))
      filter (where status = 'active' and ((turn = 0 and p0 = p_id) or (turn = 1 and p1 = p_id))), '[]'::json))
  into v from sk_async where (p0 = p_id or p1 = p_id) and status <> 'done';
  perform set_config('sk.secret', '', true);
  return v;
end $$;;

revoke all on function sk_async_row(uuid, uuid) from public, anon;;
grant execute on function sk_async_row(uuid, uuid) to authenticated;;
revoke all on function sk_async_create(uuid, text, jsonb, text) from public, anon;;
grant execute on function sk_async_create(uuid, text, jsonb, text) to authenticated;;
revoke all on function sk_async_join(uuid, text) from public, anon;;
grant execute on function sk_async_join(uuid, text) to authenticated;;
revoke all on function sk_async_list(uuid) from public, anon;;
grant execute on function sk_async_list(uuid) to authenticated;;
revoke all on function sk_async_get(uuid, uuid, integer) from public, anon;;
grant execute on function sk_async_get(uuid, uuid, integer) to authenticated;;
revoke all on function sk_async_move(uuid, uuid, integer, jsonb, integer, integer) from public, anon;;
grant execute on function sk_async_move(uuid, uuid, integer, jsonb, integer, integer) to authenticated;;
revoke all on function sk_async_resign(uuid, uuid) from public, anon;;
grant execute on function sk_async_resign(uuid, uuid) to authenticated;;
revoke all on function sk_async_inbox(uuid, text) from public;;
grant execute on function sk_async_inbox(uuid, text) to anon, authenticated;;

-- wie wat mag aanroepen: lezen ook zonder token, de rest alleen met een Infaris Auth-token
revoke all on function sk_me(uuid) from public, anon;;
grant execute on function sk_me(uuid) to authenticated;;
revoke all on function sk_register(text, text) from public, anon;;
grant execute on function sk_register(text, text) to authenticated;;
revoke all on function sk_claim(uuid, text) from public, anon;;
grant execute on function sk_claim(uuid, text) to authenticated;;
revoke all on function sk_update_profile(uuid, text, text, integer, integer) from public, anon;;
grant execute on function sk_update_profile(uuid, text, text, integer, integer) to authenticated;;
revoke all on function sk_submit_daily(uuid, text, date, boolean, integer, integer) from public, anon;;
grant execute on function sk_submit_daily(uuid, text, date, boolean, integer, integer) to authenticated;;
revoke all on function sk_add_friend(uuid, text) from public, anon;;
grant execute on function sk_add_friend(uuid, text) to authenticated;;
revoke all on function sk_friends(uuid, date) from public, anon;;
grant execute on function sk_friends(uuid, date) to authenticated;;
revoke all on function sk_room_create(uuid, text, jsonb, boolean) from public, anon;;
grant execute on function sk_room_create(uuid, text, jsonb, boolean) to authenticated;;
revoke all on function sk_room_join(uuid, text) from public, anon;;
grant execute on function sk_room_join(uuid, text) to authenticated;;
revoke all on function sk_quickmatch(uuid, text, jsonb) from public, anon;;
grant execute on function sk_quickmatch(uuid, text, jsonb) to authenticated;;
revoke all on function sk_room_send(uuid, uuid, jsonb) from public, anon;;
grant execute on function sk_room_send(uuid, uuid, jsonb) to authenticated;;
revoke all on function sk_room_poll(uuid, uuid, bigint) from public, anon;;
grant execute on function sk_room_poll(uuid, uuid, bigint) to authenticated;;
revoke all on function sk_room_leave(uuid, uuid) from public, anon;;
grant execute on function sk_room_leave(uuid, uuid) to authenticated;;
grant execute on function sk_daily_board(text, date, text, integer) to anon, authenticated;;
grant execute on function sk_daily_count(text, date) to anon, authenticated;;
grant execute on function sk_top_players(integer) to anon, authenticated;;

-- ---------- cloud: voortgang bewaren bij een Infaris-account ----------
-- Optioneel. Wie inlogt (Infaris Auth, project "playdeck") krijgt een access token; de Data API draait dan als
-- rol "authenticated" en auth.uid() is de gebruiker. Anders dan de sk_*-functies hierboven zijn de sk_cloud_*-functies
-- SECURITY INVOKER: ze draaien met de rechten van de aanroeper en RLS laat iedere gebruiker alleen zijn eigen rijen zien.
-- anon heeft er geen rechten op. Per gebruiker een sleutel-waardelijst (de localStorage van de app); value null =
-- verwijderd. rev komt uit één reeks, zodat een toestel "alles na rev X" kan ophalen.

create sequence if not exists sk_cloud_rev;;

create table if not exists sk_cloud (
  user_id uuid not null default auth.uid(),
  key text not null check (char_length(key) between 1 and 200),
  value jsonb check (value is null or pg_column_size(value) < 65536),
  rev bigint not null default nextval('sk_cloud_rev'),
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);;
create index if not exists sk_cloud_rev_idx on sk_cloud (user_id, rev);;
alter table sk_cloud enable row level security;;

drop policy if exists sk_cloud_own on sk_cloud;;
create policy sk_cloud_own on sk_cloud for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));;
grant select, insert, update, delete on sk_cloud to authenticated;;
grant usage on sequence sk_cloud_rev to authenticated;;

-- (geen interne hulpfunctie: het platform haalt rechten weg op functies die niet in de API staan)
drop function if exists sk_cloud_user();;

-- hoeveel er in de cloud staat (voor de keuze bij de eerste keer koppelen)
create or replace function sk_cloud_info() returns json
language sql security invoker set search_path = public stable as $$
  select json_build_object('keys', count(*) filter (where value is not null), 'rev', coalesce(max(rev), 0), 'updated_at', max(updated_at))
  from sk_cloud where user_id = (select auth.uid())
$$;;

-- wijzigingen na p_after, oudste eerst, per 500
create or replace function sk_cloud_pull(p_after bigint)
returns table (key text, value jsonb, rev bigint)
language sql security invoker set search_path = public stable as $$
  select c.key, c.value, c.rev from sk_cloud c
  where c.user_id = (select auth.uid()) and c.rev > coalesce(p_after, 0)
  order by c.rev limit 500
$$;;

-- p_items = [{ "k": sleutel, "v": waarde of null }]; geeft de hoogste rev terug
create or replace function sk_cloud_push(p_items jsonb) returns bigint
language plpgsql security invoker set search_path = public as $$
declare v_user uuid := auth.uid(); v_rev bigint := 0;
begin
  if v_user is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 500 then raise exception 'invalid items'; end if;
  insert into sk_cloud as c (user_id, key, value)
  select v_user, i->>'k', nullif(i->'v', 'null'::jsonb) from jsonb_array_elements(p_items) i where coalesce(i->>'k', '') <> ''
  on conflict (user_id, key) do update set value = excluded.value, rev = nextval('sk_cloud_rev'), updated_at = now();
  if (select count(*) from sk_cloud where user_id = v_user) > 20000 then raise exception 'too many keys'; end if;
  select coalesce(max(rev), 0) into v_rev from sk_cloud where user_id = v_user;
  return v_rev;
end $$;;

-- alles van deze gebruiker weg (dit toestel naar de cloud zetten, of cloudgegevens verwijderen)
create or replace function sk_cloud_reset() returns void
language sql security invoker set search_path = public as $$
  delete from sk_cloud where user_id = (select auth.uid())
$$;;

revoke all on function sk_cloud_info() from public, anon;;
revoke all on function sk_cloud_pull(bigint) from public, anon;;
revoke all on function sk_cloud_push(jsonb) from public, anon;;
revoke all on function sk_cloud_reset() from public, anon;;
grant execute on function sk_cloud_info() to authenticated;;
grant execute on function sk_cloud_pull(bigint) to authenticated;;
grant execute on function sk_cloud_push(jsonb) to authenticated;;
grant execute on function sk_cloud_reset() to authenticated;;

-- ---------- Pushmeldingen (Web Push), ook als de app dicht is, ook op iPhone ----------
-- De app meldt een pushabonnement aan (sk_push_subscribe). Als iemand aan zet komt, zet een trigger op
-- sk_async een bericht in sk_push_queue. De edge function server/functions/beurtpush haalt de wachtrij
-- elke minuut op (sk_push_take, met een eigen token waarvan hier alleen de hash staat) en verstuurt de meldingen.
create table if not exists sk_push_subs (
  endpoint text not null check (endpoint ~ '^https://' and char_length(endpoint) <= 1024),
  player_id uuid not null references sk_players(id) on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now(),
  primary key (endpoint, player_id)
);;
create index if not exists sk_push_subs_player on sk_push_subs (player_id);;

create table if not exists sk_push_queue (
  id bigserial primary key,
  player_id uuid not null references sk_players(id) on delete cascade,
  game_id uuid not null,
  game text not null,
  kind text not null check (kind in ('challenge', 'join', 'turn', 'resign', 'end')),
  from_name text,
  result smallint, -- bij 'end': 1 gewonnen, 0 gelijk, -1 verloren (voor de ontvanger)
  created_at timestamptz not null default now()
);;

create table if not exists sk_push_config (k text primary key, v text not null);;

alter table sk_push_subs enable row level security;;
alter table sk_push_queue enable row level security;;
alter table sk_push_config enable row level security;;

-- aan- en afmelden: als ingelogde eigenaar van de speler (sk_me), RLS laat alleen je eigen toestellen zien
drop function if exists sk_push_subscribe(uuid, text, text, text, text);;
drop function if exists sk_push_unsubscribe(uuid, text, text);;
drop function if exists sk_push_check(text);;
drop policy if exists sk_push_subs_own on sk_push_subs;;
create policy sk_push_subs_own on sk_push_subs for all to authenticated
  using (exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid())))
  with check (exists (select 1 from sk_players p where p.id = player_id and p.owner_id = (select auth.uid())));;
revoke all on sk_push_subs from anon, authenticated;;
grant select, insert, update, delete on sk_push_subs to authenticated;;
revoke all on sk_push_queue, sk_push_config from anon, authenticated;;

create or replace function sk_push_subscribe(p_id uuid, p_endpoint text, p_p256dh text, p_auth text) returns json
language plpgsql security invoker set search_path = public as $$
declare v_id uuid := sk_me(p_id);
begin
  insert into sk_push_subs (endpoint, player_id, p256dh, auth) values (p_endpoint, v_id, p_p256dh, p_auth)
  on conflict (endpoint, player_id) do update set p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  -- hooguit 10 toestellen per speler: de oudste vallen af
  delete from sk_push_subs where player_id = v_id and endpoint not in
    (select endpoint from sk_push_subs where player_id = v_id order by created_at desc limit 10);
  return json_build_object('ok', true);
end $$;;
revoke all on function sk_push_subscribe(uuid, text, text, text) from public, anon;;
grant execute on function sk_push_subscribe(uuid, text, text, text) to authenticated;;

create or replace function sk_push_unsubscribe(p_id uuid, p_endpoint text) returns json
language plpgsql security invoker set search_path = public as $$
declare v_id uuid := sk_me(p_id);
begin
  delete from sk_push_subs where player_id = v_id and endpoint = p_endpoint;
  return json_build_object('ok', true);
end $$;;
revoke all on function sk_push_unsubscribe(uuid, text) from public, anon;;
grant execute on function sk_push_unsubscribe(uuid, text) to authenticated;;

-- Alleen voor de edge function (geen gebruiker, wel het token): SECURITY DEFINER, omdat ze de wachtrij en de
-- abonnementen van iedereen lezen. Het token wordt in de functie zelf gecontroleerd (geen interne hulpfunctie:
-- het platform haalt rechten weg op functies die niet in de API staan).
-- wachtrij ophalen en leegmaken: één regel per bericht per toestel
create or replace function sk_push_take(p_token text, p_limit integer default 200) returns json
language plpgsql security definer set search_path = public as $$
declare v json; ids bigint[];
begin
  if p_token is null or not exists (select 1 from sk_push_config where k = 'token_sha256' and v = encode(digest(p_token, 'sha256'), 'hex')) then
    raise exception 'unauthorized' using errcode = '28000';
  end if;
  delete from sk_push_queue where created_at < now() - interval '1 day';
  select array_agg(id) into ids from (select id from sk_push_queue order by id limit least(coalesce(p_limit, 200), 500) for update skip locked) q;
  if ids is null then return '[]'::json; end if;
  select coalesce(json_agg(json_build_object('id', q.id, 'game_id', q.game_id, 'game', q.game, 'kind', q.kind, 'from', q.from_name, 'result', q.result,
    'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth) order by q.id), '[]'::json)
    into v from sk_push_queue q join sk_push_subs s on s.player_id = q.player_id where q.id = any(ids);
  delete from sk_push_queue where id = any(ids);
  return v;
end $$;;

-- een toestel dat niet meer bestaat (404/410 van de pushdienst) vergeten
create or replace function sk_push_forget(p_token text, p_endpoint text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_token is null or not exists (select 1 from sk_push_config where k = 'token_sha256' and v = encode(digest(p_token, 'sha256'), 'hex')) then
    raise exception 'unauthorized' using errcode = '28000';
  end if;
  delete from sk_push_subs where endpoint = p_endpoint;
end $$;;

-- trigger: wie moet er iets horen na een wijziging in een potje?
create or replace function sk_push_enqueue() returns trigger
language plpgsql security definer set search_path = public as $$
declare who uuid; other uuid; k text; res smallint; mover smallint;
begin
  if tg_op = 'INSERT' then
    if new.status = 'active' and new.p1 is not null then
      insert into sk_push_queue (player_id, game_id, game, kind, from_name) select new.p1, new.id, new.game, 'challenge', name from sk_players where id = new.p0;
    end if;
    return new;
  end if;
  if old.status = 'open' and new.status = 'active' then
    who := case when new.turn = 0 then new.p0 else new.p1 end;
    insert into sk_push_queue (player_id, game_id, game, kind, from_name) select who, new.id, new.game, 'join', name from sk_players where id = new.p1;
  elsif old.status = 'active' and new.status = 'done' then
    if new.resigned is not null then
      mover := new.resigned; k := 'resign';
    else
      mover := old.turn; k := 'end';
    end if;
    who := case when mover = 0 then new.p1 else new.p0 end;
    other := case when mover = 0 then new.p0 else new.p1 end;
    res := case when new.winner = -1 then 0 when new.winner = 1 - mover then 1 else -1 end;
    insert into sk_push_queue (player_id, game_id, game, kind, from_name, result) select who, new.id, new.game, k, name, res from sk_players where id = other;
  elsif new.status = 'active' and new.n > old.n and new.turn <> old.turn then
    who := case when new.turn = 0 then new.p0 else new.p1 end;
    other := case when new.turn = 0 then new.p1 else new.p0 end;
    insert into sk_push_queue (player_id, game_id, game, kind, from_name) select who, new.id, new.game, 'turn', name from sk_players where id = other;
  end if;
  return new;
end $$;;
revoke all on function sk_push_enqueue() from public;;

drop trigger if exists sk_async_push on sk_async;;
create trigger sk_async_push after insert or update on sk_async for each row execute function sk_push_enqueue();;
