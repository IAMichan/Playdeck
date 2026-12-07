-- Playdeck: English game ids (December 2026).
-- The app renamed its Dutch game ids (galgje → hangman, moorddoku → murderdoku, ...). Run this once on the
-- database, right after deploying the app version with the new ids. It is safe to run more than once.
--   1. converts the game ids already stored in sk_daily, sk_rooms and sk_async
--   2. adds triggers that convert ids sent by installations that haven't updated yet (they update on their next start)
-- Option values inside the options column are normalized by the app itself (js/core/legacy.js).

create table if not exists legacy_game_ids (old text primary key, new text not null);;
alter table legacy_game_ids enable row level security;;
insert into legacy_game_ids (old, new) values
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
    ('pesten', 'crazy-eights')
on conflict (old) do update set new = excluded.new;;

create or replace function normalize_game_id(p_game text) returns text
language sql stable as $$ select coalesce((select new from legacy_game_ids where old = p_game), p_game) $$;;

-- sk_daily: (player_id, game, day) is the primary key; if both an old and a new row exist, keep the new one
delete from sk_daily d using legacy_game_ids m
  where d.game = m.old and exists (select 1 from sk_daily n where n.player_id = d.player_id and n.day = d.day and n.game = m.new);;
update sk_daily d set game = m.new from legacy_game_ids m where d.game = m.old;;
update sk_rooms r set game = m.new from legacy_game_ids m where r.game = m.old;;
update sk_async a set game = m.new from legacy_game_ids m where a.game = m.old;;

create or replace function normalize_game_id_trigger() returns trigger
language plpgsql as $$ begin new.game := normalize_game_id(new.game); return new; end $$;;

drop trigger if exists sk_daily_game_id on sk_daily;;
create trigger sk_daily_game_id before insert or update of game on sk_daily for each row execute function normalize_game_id_trigger();;
drop trigger if exists sk_rooms_game_id on sk_rooms;;
create trigger sk_rooms_game_id before insert or update of game on sk_rooms for each row execute function normalize_game_id_trigger();;
drop trigger if exists sk_async_game_id on sk_async;;
create trigger sk_async_game_id before insert or update of game on sk_async for each row execute function normalize_game_id_trigger();;
