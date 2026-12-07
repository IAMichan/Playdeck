-- Playdeck: English game ids (December 2026).
-- The app renamed its Dutch game ids (galgje → hangman, moorddoku → murderdoku, ...). Run this once on the
-- database right after deploying the app version with the new ids (as the owner, e.g. with `hosting db change`).
-- It is safe to run more than once.
--   1. converts the game ids already stored in sk_daily, sk_rooms and sk_async
--   2. adds triggers that convert ids sent by installations that haven't updated yet (they update on their next start)
-- Option values inside the options column and old keys in sk_cloud are converted by the app (js/core/legacy.js).
-- No helper table or helper function: the platform revokes rights on functions outside the API, and RLS would hide a
-- table from the invoking role. A trigger function is not called through the API and needs no rights at run time.

create or replace function sk_game_id_trigger() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  new.game := case new.game
    when 'moorddoku' then 'murderdoku'
    when 'codekraker' then 'codebreaker'
    when 'lichtjes' then 'lights-out'
    when 'verdubbel' then 'double-up'
    when 'mijnenveger' then 'minesweeper'
    when 'schuif' then 'sliding-puzzle'
    when 'woordjacht' then 'word-hunt'
    when 'galgje' then 'hangman'
    when 'woordzoeker' then 'word-search'
    when 'woordduel' then 'word-duel'
    when 'woordbord' then 'word-board'
    when 'slang' then 'snake'
    when 'steenbreker' then 'brick-breaker'
    when 'tafeltennis' then 'table-tennis'
    when 'reeks' then 'sequence'
    when 'reactieduel' then 'reaction-duel'
    when 'bke' then 'tic-tac-toe'
    when 'vieropeenrij' then 'four-in-a-row'
    when 'schaken' then 'chess'
    when 'kamertje' then 'dots-and-boxes'
    when 'zeeslag' then 'sea-battle'
    when 'pesten' then 'crazy-eights'
    else new.game end;
  return new;
end $$;;

-- sk_daily: (player_id, game, day) is the primary key; if both an old and a new row exist, keep the new one
with m(old, new) as (values
    ('moorddoku', 'murderdoku'),
    ('codekraker', 'codebreaker'),
    ('lichtjes', 'lights-out'),
    ('verdubbel', 'double-up'),
    ('mijnenveger', 'minesweeper'),
    ('schuif', 'sliding-puzzle'),
    ('woordjacht', 'word-hunt'),
    ('galgje', 'hangman'),
    ('woordzoeker', 'word-search'),
    ('woordduel', 'word-duel'),
    ('woordbord', 'word-board'),
    ('slang', 'snake'),
    ('steenbreker', 'brick-breaker'),
    ('tafeltennis', 'table-tennis'),
    ('reeks', 'sequence'),
    ('reactieduel', 'reaction-duel'),
    ('bke', 'tic-tac-toe'),
    ('vieropeenrij', 'four-in-a-row'),
    ('schaken', 'chess'),
    ('kamertje', 'dots-and-boxes'),
    ('zeeslag', 'sea-battle'),
    ('pesten', 'crazy-eights'))
delete from sk_daily d using m
  where d.game = m.old and exists (select 1 from sk_daily n where n.player_id = d.player_id and n.day = d.day and n.game = m.new);;

drop trigger if exists sk_daily_game_id on sk_daily;;
create trigger sk_daily_game_id before insert or update of game on sk_daily for each row execute function sk_game_id_trigger();;
drop trigger if exists sk_rooms_game_id on sk_rooms;;
create trigger sk_rooms_game_id before insert or update of game on sk_rooms for each row execute function sk_game_id_trigger();;
drop trigger if exists sk_async_game_id on sk_async;;
create trigger sk_async_game_id before insert or update of game on sk_async for each row execute function sk_game_id_trigger();;

-- the triggers rewrite the old ids: touching the column is enough
update sk_daily set game = game where game in (select old from (values ('moorddoku'), ('codekraker'), ('lichtjes'), ('verdubbel'), ('mijnenveger'), ('schuif'), ('woordjacht'), ('galgje'), ('woordzoeker'), ('woordduel'), ('woordbord'), ('slang'), ('steenbreker'), ('tafeltennis'), ('reeks'), ('reactieduel'), ('bke'), ('vieropeenrij'), ('schaken'), ('kamertje'), ('zeeslag'), ('pesten')) v(old));;
update sk_rooms set game = game where game in (select old from (values ('moorddoku'), ('codekraker'), ('lichtjes'), ('verdubbel'), ('mijnenveger'), ('schuif'), ('woordjacht'), ('galgje'), ('woordzoeker'), ('woordduel'), ('woordbord'), ('slang'), ('steenbreker'), ('tafeltennis'), ('reeks'), ('reactieduel'), ('bke'), ('vieropeenrij'), ('schaken'), ('kamertje'), ('zeeslag'), ('pesten')) v(old));;
update sk_async set game = game where game in (select old from (values ('moorddoku'), ('codekraker'), ('lichtjes'), ('verdubbel'), ('mijnenveger'), ('schuif'), ('woordjacht'), ('galgje'), ('woordzoeker'), ('woordduel'), ('woordbord'), ('slang'), ('steenbreker'), ('tafeltennis'), ('reeks'), ('reactieduel'), ('bke'), ('vieropeenrij'), ('schaken'), ('kamertje'), ('zeeslag'), ('pesten')) v(old));;
