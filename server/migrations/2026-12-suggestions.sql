-- Playdeck: games that go together (December 2026), for the home screen's 'You might like this too'.
-- Run once on the database (as the owner), first as a dry run, after 2026-12-ratings.sql (it reads sk_game_votes):
--   infaris-guard hosting db change mdb6dfc753e178025e03172 --summary "Suggestions: games that go together" --file server/migrations/2026-12-suggestions.sql --dry-run
--   (then the same with --ack-risks --yes instead of --dry-run; add --org <workspaceId> if the database is in another workspace)
-- Then expose sk_game_related in the Data API (anon, authenticated). Without it the app suggests games from your own
-- taste and the totals only. The same statements are in server/schema.sql, so re-running that file later is fine.
-- Safe to run more than once.

-- ---------- games that go together: players who liked one also liked the other ----------
-- For the home screen's 'You might like this too' (js/shell/suggest.js). For every two games the number of players who
-- gave both a thumbs up, as a cosine: both / sqrt(likes of a × likes of b), in [0, 1]. Only pairs that at least 3
-- players liked together (no single player can be read from it) and per game the 10 strongest. Returns
-- { "<game>": { "<other game>": score, ... }, ... }; also without a token. Security definer, because anon may not read
-- player_id; only these counts leave the function.
create or replace function sk_game_related() returns json
language sql security definer set search_path = public stable as $$
  with likes as (select game, player_id from sk_game_votes where vote = 1),
  n as (select game, count(*) as c from likes group by game),
  pairs as (
    select a.game as ga, b.game as gb, count(*) as co
    from likes a join likes b on b.player_id = a.player_id and b.game <> a.game
    group by a.game, b.game having count(*) >= 3),
  scored as (
    select p.ga, p.gb, p.co / sqrt(na.c * nb.c) as s,
      row_number() over (partition by p.ga order by p.co / sqrt(na.c * nb.c) desc, p.gb) as r
    from pairs p join n na on na.game = p.ga join n nb on nb.game = p.gb)
  select coalesce(json_object_agg(ga, m), '{}'::json) from (
    select ga, json_object_agg(gb, round(s::numeric, 3)) as m from scored where r <= 10 group by ga) x
$$;;
revoke all on function sk_game_related() from public;;
grant execute on function sk_game_related() to anon, authenticated;;
