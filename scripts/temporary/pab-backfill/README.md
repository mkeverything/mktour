# pab backfill

migration `20261207132107_pab_received` adds `tournament_units.is_pab_received`. at
runtime `recordPab` sets it as each round is saved, using `findPabReceiver`
(`src/lib/pab.ts`). `backfill.ts` populates it for existing tournaments by replaying their
rounds through the same `findPabReceiver`, as `src/server/db/seed.ts` does.

the games don't record when a unit withdrew, so the replay counts a withdrawn unit
(`is_out`) as playing up to its last played round, or round 1 if it has none. in a
finished tournament it counts as out throughout, so its score still matches the `place`
`finishTournament` saved with the old scoring, which ignored byes on withdrawn units.

the replay only adds flags. it clears a flag only where the unit has no round without its
game: that drops flags `resetTournament` left behind on the old version, which didn't
reset the column, and keeps ones set by hand or by new code.

it writes nothing while a unit is unresolved; it lists each one by tournament and round:

- `PAB_DUPLICATE: <unit id>`: the unit has no game in a second round. the old scoring
  counted a point for each such round, while the flag counts once. a round robin from
  v1.8.0 can do this.
- `PAIRING_GENERATOR_ERROR: … <unit ids>`: more than one playing unit has no game in the
  round, and the replay flags none of them.
- `<unit id> withdrew after round n or got the bye in round n+1`: the games can't tell a
  withdrawal before round n+1 from a bye in it.

where a listed unit did get the bye, set its flag by hand; the rerun keeps it:
`update tournament_units set is_pab_received = true where id = '<unit id>';`

decide each one, then rerun. a withdrawal set by hand drops off the list; every other
entry (including a confirmed withdrawal without a bye) stays listed, so once all are
decided, rerun with `--accept-unresolved`.

new code must not serve before the backfill, or `findPabReceiver` / swiss pairing can give
a second bye to a unit that already had one. on beta:

1. stop the serving slot, as in `scripts/temporary/postgres-cutover/` step 3.
2. from this branch: `DATABASE_URL='<postgres url>' bunx drizzle-kit migrate`.
3. run the backfill until it succeeds:
   `TARGET_DATABASE_URL='<postgres url>' bun scripts/temporary/pab-backfill/backfill.ts`.
4. merge; the deploy starts the new slot. if it fails, start the stopped slot again, and
   repeat from step 1 before the next try; the rerun clears flags of tournaments the old
   version reset.

on prod, the cutover runs it after the import. delete this folder after prod.
