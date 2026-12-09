# pab backfill

migration `20261207132107_pab_received` adds `tournament_units.is_pab_received`. the
backfill sets it from the games: a unit of a started tournament got its pairing-allocated
bye in a round that has games but none of its own. a withdrawn unit counts rounds up to
its last game, or round 1 if it has none; in a finished tournament the backfill doesn't
flag it, since its saved places came from scores without that bye. it clears a flag only
where the unit has no round without its game, so it can run again: it keeps flags set by
hand or by new code and drops ones a reset on the old version left behind.

it writes nothing and fails while a unit is unresolved; it lists each one:

- `unpaired in rounds …`: more than one empty round, which the old scorer counted as one
  point each and the flag counts once. a round robin from v1.8.0 can do this.
- `withdrew after round n or got the bye in round n+1`: the games can't tell a withdrawal
  before round n+1 from a bye in it. if the unit got that bye, set its flag by hand:
  `update tournament_units set is_pab_received = true where id = '<unit id>';`

decide each one, then rerun. to write while some stay as listed, add
`-v accept_unresolved=1`.

new code must not serve before the backfill, or a unit that already had a bye can get a
second one. on beta:

1. stop the serving slot, as in `scripts/temporary/postgres-cutover/` step 3.
2. from this branch: `DATABASE_URL='<postgres url>' bunx drizzle-kit migrate`.
3. run the backfill until it succeeds:
   `psql -v ON_ERROR_STOP=1 '<postgres url>' -f scripts/temporary/pab-backfill/backfill.sql`.
4. merge; the deploy starts the new slot. if it fails, start the stopped slot again, and
   repeat from step 1 before the next try; the rerun clears flags of tournaments the old
   version reset.

on prod, the cutover runs it after the import. delete this folder after prod.
