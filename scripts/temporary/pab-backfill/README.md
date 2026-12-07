# pab backfill

migration `20261207132107_pab_received` adds `tournament_units.is_pab_received`. the
backfill sets it from the games: a unit of a started tournament got its pairing-allocated
bye in a round that has games but none of its own. a withdrawn unit counts rounds up to
its last game, or round 1 if it has none; a bye in the round it left stays false. it can
run again safely.

new code must not serve before the backfill, or a unit that already had a bye can get a
second one. on beta:

1. stop the serving slot, as in `scripts/temporary/postgres-cutover/` step 3.
2. from this branch: `DATABASE_URL='<postgres url>' bunx drizzle-kit migrate`.
3. run the backfill; it must list no units, otherwise inspect the units it lists:
   `psql -v ON_ERROR_STOP=1 '<postgres url>' -f scripts/temporary/pab-backfill/backfill.sql`.
4. merge; the deploy starts the new slot. if it fails, start the stopped slot again, and
   repeat from step 1 before the next try.

on prod, the cutover runs it after the import. delete this folder after prod.
