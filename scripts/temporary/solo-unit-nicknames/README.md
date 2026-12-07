# solo unit nicknames

a solo unit's `tournament_units.nickname` copies its player's nickname. renames and
merges keep it in sync since #246; older units still show the name the player joined
with, or the merged player's. `backfill.sql` copies each solo unit's current player
nickname onto it and leaves doubles units alone.

run it once the release with #246 is deployed, so no rename lands in between:

1. beta: `sudo -u postgres psql -v ON_ERROR_STOP=1 mktour_beta < scripts/temporary/solo-unit-nicknames/backfill.sql`
2. prod: during the postgres cutover, after step 7's deploy and before maintenance goes
   off, the same against `mktour_prod`.

it holds writes to tournament units until it commits, so renames, merges and finishes
just wait. it must report `remaining_stale_solo_units = 0`; anything else is a solo unit
with several members, which needs a look. ongoing swiss tournaments may reorder players
with equal ratings (#250), so an open dashboard needs a reload before its next round.
delete this folder after prod.
