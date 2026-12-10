# pab backfill

migration `20261207132107_pab_received` adds `tournament_units.is_pab_received`
(`src/server/db/schema/tournaments.ts`). at runtime, `recordPab`
(`src/server/mutations/tournament-games.ts`) uses `findPabReceiver` (`src/lib/pab.ts`) to
set the flag as each round is saved (`preparePreStartPairings` and `saveRound`), and
`resetTournament` (`src/server/mutations/tournament-lifecycle.ts`) clears it. scoring
(`calculateUnitScore` in `src/lib/tournament-results.ts`) and swiss c2/pab checks
(`src/lib/pairing-generators/swiss-generator/`) then read that flag instead of inferring
byes from missing games.

this temporary sql backfill populates `is_pab_received` for pre-existing tournaments. it
cannot reuse `findPabReceiver` directly because historical games do not record when a unit
withdrew (`is_out`), and tournaments closed before this change had their `place` saved by
`finishTournament` from the old `calculateUnitScore`, which ignored byes on withdrawn
units:

- `pab_byes`: a unit of a started tournament (`started_at is not null`) got a bye in any
  round that has games (`pab_rounds`) but none of its own. a withdrawn unit (`is_out`)
  only counts rounds up to its last played game, or round 1 if it has none; in a finished
  tournament (`closed_at is not null`) the backfill leaves withdrawn units unflagged so
  their scores still match their saved `place`.
- stale-flag cleanup: the backfill clears `is_pab_received` only where the unit has no
  missing-round evidence in `pab_empty`, so reruns keep flags set by hand or by new code
  and drop ones left behind by `resetTournament` on the old version (which didn't reset
  the column).

it writes nothing and fails while a unit is unresolved (`pab_unresolved`); it lists each
one:

- `unpaired in rounds …`: more than one empty round, which the old `calculateUnitScore`
  counted as one point each while the boolean flag counts once. a round robin from v1.8.0
  can do this.
- `withdrew after round n or got the bye in round n+1`: the games can't tell a withdrawal
  before round n+1 from a bye in it. if the unit got that bye, set its flag by hand:
  `update tournament_units set is_pab_received = true where id = '<unit id>';`

decide each one, then rerun. to write while some stay as listed, add
`-v accept_unresolved=1`.

new code must not serve before the backfill, or `findPabReceiver` / swiss pairing can give
a second bye to a unit that already had one. on beta:

1. stop the serving slot, as in `scripts/temporary/postgres-cutover/` step 3.
2. from this branch: `DATABASE_URL='<postgres url>' bunx drizzle-kit migrate`.
3. run the backfill until it succeeds:
   `psql -v ON_ERROR_STOP=1 '<postgres url>' -f scripts/temporary/pab-backfill/backfill.sql`.
4. merge; the deploy starts the new slot. if it fails, start the stopped slot again, and
   repeat from step 1 before the next try; the rerun clears flags of tournaments the old
   version reset.

on prod, the cutover runs it after the import. delete this folder after prod.
