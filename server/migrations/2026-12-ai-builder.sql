-- Playdeck: Build with AI, daily credits for the AI game builder (December 2026).
-- Needed on databases created before this feature; a fresh install gets it from server/schema.sql.
-- Run once on the database (as the owner), first as a dry run:
--   infaris-guard hosting db change mdb6dfc753e178025e03172 --summary "<what it adds>" --file server/migrations/2026-12-ai-builder.sql --dry-run
--   (then the same with --ack-risks --yes instead of --dry-run; add --org <workspaceId> if the database is in another workspace)
-- Then expose sk_ai_quota and sk_ai_take in the Data API for the role authenticated (server/README.md).
-- The same statements are in server/schema.sql, so re-running that file later is fine. Safe to run more than once.

-- ---------- Build with AI: daily credits (server/functions/game-builder) ----------
-- Every message to the AI game builder costs one credit. The edge function spends it with the player's own token
-- (sk_ai_take), so this both proves the token and keeps the limit in one place. Signed-in players get more credits
-- than anonymous device accounts, and a total per day for everyone caps the cost. Change the limits in sk_ai_config:
--   update sk_ai_config set v = 80 where k = 'signed_in';
-- The tables are not readable for players; the functions are SECURITY DEFINER because a player must not be able to
-- reset their own counter. They only ever touch the row of auth.uid().
create table if not exists sk_ai_config (k text primary key, v integer not null check (v >= 0));;
insert into sk_ai_config (k, v) values ('signed_in', 40), ('anonymous', 8), ('total', 3000) on conflict (k) do nothing;;
create table if not exists sk_ai_usage (
  user_id uuid not null,
  day date not null default (now() at time zone 'utc')::date,
  n integer not null default 0,
  last_at timestamptz not null default now(),
  primary key (user_id, day)
);;
create index if not exists sk_ai_usage_day on sk_ai_usage (day);;
alter table sk_ai_config enable row level security;;
alter table sk_ai_usage enable row level security;;
revoke all on sk_ai_config, sk_ai_usage from anon, authenticated;;

-- the limit of the caller: signed in (not anonymous and with an email) or an anonymous device account
create or replace function sk_ai_limit() returns integer
language plpgsql security definer set search_path = public stable as $$
declare c jsonb := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
begin
  if not coalesce((c ->> 'is_anonymous')::boolean, false) and coalesce(c ->> 'email', '') <> '' then
    return coalesce((select v from sk_ai_config where k = 'signed_in'), 40);
  end if;
  return coalesce((select v from sk_ai_config where k = 'anonymous'), 8);
end $$;;

-- credits left today for the caller: { used, limit, left, signed_in }
create or replace function sk_ai_quota() returns json
language plpgsql security definer set search_path = public stable as $$
declare v_used integer; v_limit integer;
begin
  if (select auth.uid()) is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  v_limit := sk_ai_limit();
  select n into v_used from sk_ai_usage where user_id = (select auth.uid()) and day = (now() at time zone 'utc')::date;
  v_used := coalesce(v_used, 0);
  return json_build_object('used', v_used, 'limit', v_limit, 'left', greatest(v_limit - v_used, 0),
    'signed_in', v_limit = coalesce((select v from sk_ai_config where k = 'signed_in'), 40));
end $$;;

-- spend one credit; raises 'ai limit reached' (the player's limit) or 'ai busy' (the total for today)
create or replace function sk_ai_take() returns json
language plpgsql security definer set search_path = public as $$
declare v_user uuid := (select auth.uid()); v_limit integer; v_n integer; v_day date := (now() at time zone 'utc')::date;
begin
  if v_user is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  v_limit := sk_ai_limit();
  if (select coalesce(sum(n), 0) from sk_ai_usage where day = v_day) >= coalesce((select v from sk_ai_config where k = 'total'), 3000) then
    raise exception 'ai busy';
  end if;
  insert into sk_ai_usage as u (user_id, day, n) values (v_user, v_day, 1)
  on conflict (user_id, day) do update set n = u.n + 1, last_at = now() where u.n < v_limit
  returning n into v_n;
  if v_n is null then raise exception 'ai limit reached'; end if;
  delete from sk_ai_usage where day < v_day - 30 and random() < 0.01; -- now and then: forget old days
  return json_build_object('used', v_n, 'limit', v_limit, 'left', greatest(v_limit - v_n, 0));
end $$;;
revoke all on function sk_ai_limit() from public, anon, authenticated;;
revoke all on function sk_ai_quota() from public, anon;;
grant execute on function sk_ai_quota() to authenticated;;
revoke all on function sk_ai_take() from public, anon;;
grant execute on function sk_ai_take() to authenticated;;
