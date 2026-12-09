-- Playdeck: spectators and the big screen in party rooms (December 2026).
-- Needed on databases created before this feature; a fresh install gets it from server/schema.sql.
-- Run once on the database (as the owner), first as a dry run:
--   infaris-guard hosting db change <databaseId> --file server/migrations/2026-12-party-spectators.sql --dry-run
-- Then expose sk_party_remove in the Data API for the role authenticated (server/README.md).
-- The same statements are in server/schema.sql, so re-running that file later is fine. Safe to run more than once.
-- Without it the app still works: a removed player or a refused spectator is sent away by the host's device, only
-- their membership stays until they leave themselves.

-- ---------- party rooms: the host ends another member's place ----------
-- A spectator joins a party room like a player (sk_party_join); the host's device decides who plays and who watches.
-- When the host removes a player from the lobby or refuses a spectator, this ends that member's place, so the server
-- stops passing them the room's messages. Only the host of the room, never for the host itself, and it changes nothing
-- but left_at. The host may not update other members' rows under RLS (sk_party_members_update is for your own row
-- only), so this runs as definer, with the checks inside.
create or replace function sk_party_remove(p_id uuid, p_room uuid, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform sk_me(p_id);
  if not exists (select 1 from sk_rooms r where r.id = p_room and r.party and r.host_id = p_id) then raise exception 'not host'; end if;
  if p_player is null or p_player = p_id then return; end if;
  update sk_party_members set left_at = now() where room_id = p_room and player_id = p_player and left_at is null;
end $$;;

revoke all on function sk_party_remove(uuid, uuid, uuid) from public, anon;;
grant execute on function sk_party_remove(uuid, uuid, uuid) to authenticated;;
