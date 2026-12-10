/*
one-off backfill of `tournament_units.is_pab_received` for tournaments saved before the
column existed. read README.md first. the target url comes only from TARGET_DATABASE_URL
so no .env file can point it anywhere by accident. everything runs in one transaction:
while a unit is unresolved nothing is written.
*/
import { AppError } from '@/lib/errors';
import { findPabReceiver } from '@/lib/pab';
import {
  games,
  tournament_units,
  tournaments,
} from '@/server/db/schema/tournaments';
import { inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';

const ACCEPT_UNRESOLVED = '--accept-unresolved';

const args = process.argv.slice(2);
const targetUrl = process.env.TARGET_DATABASE_URL;
if (!targetUrl || args.some((arg) => arg !== ACCEPT_UNRESOLVED)) {
  console.error(
    `usage: TARGET_DATABASE_URL=<postgres url> bun scripts/temporary/pab-backfill/backfill.ts [${ACCEPT_UNRESOLVED}]`,
  );
  process.exit(1);
}

const db = drizzle({ connection: targetUrl });

try {
  const counts = await db.transaction(async (tx) => {
    const tournamentRows = await tx
      .select({
        id: tournaments.id,
        startedAt: tournaments.startedAt,
        closedAt: tournaments.closedAt,
      })
      .from(tournaments)
      .orderBy(tournaments.id);
    const unitRows = await tx
      .select({
        id: tournament_units.id,
        tournamentId: tournament_units.tournamentId,
        isOut: tournament_units.isOut,
        isPabReceived: tournament_units.isPabReceived,
      })
      .from(tournament_units)
      .orderBy(tournament_units.id);
    const gameRows = await tx
      .select({
        tournamentId: games.tournamentId,
        roundNumber: games.roundNumber,
        whiteUnitId: games.whiteUnitId,
        blackUnitId: games.blackUnitId,
      })
      .from(games)
      .orderBy(games.roundNumber);

    const unitsByTournament = Map.groupBy(
      unitRows,
      (unit) => unit.tournamentId,
    );
    const gamesByTournament = Map.groupBy(
      gameRows,
      (game) => game.tournamentId,
    );
    const receivers = new Set<string>();
    const missingRoundUnits = new Set<string>();
    const unresolved: {
      tournamentId: string;
      round: number;
      reason: string;
    }[] = [];

    for (const { id: tournamentId, startedAt, closedAt } of tournamentRows) {
      if (!startedAt) continue;
      const units = unitsByTournament.get(tournamentId) ?? [];
      const rounds = Map.groupBy(
        gamesByTournament.get(tournamentId) ?? [],
        (game) => game.roundNumber,
      );
      const lastRounds = new Map<string, number>();
      for (const [round, roundGames] of rounds) {
        for (const game of roundGames) {
          lastRounds.set(game.whiteUnitId, round);
          lastRounds.set(game.blackUnitId, round);
        }
      }
      const lastRound = (unitId: string) => lastRounds.get(unitId) ?? 0;
      const byeRounds = new Set<number>();

      for (const [round, roundGames] of rounds) {
        const pairedIds = new Set(
          roundGames.flatMap((game) => [game.whiteUnitId, game.blackUnitId]),
        );
        for (const unit of units) {
          if (pairedIds.has(unit.id)) continue;
          if (!unit.isOut || round <= lastRound(unit.id) + 1) {
            missingRoundUnits.add(unit.id);
          }
        }
        const roundUnits = units.map((unit) => ({
          id: unit.id,
          isOut:
            unit.isOut &&
            (closedAt !== null || round > Math.max(lastRound(unit.id), 1)),
          isPabReceived: receivers.has(unit.id),
        }));
        try {
          const receiver = findPabReceiver(roundUnits, roundGames);
          if (!receiver) continue;
          receivers.add(receiver.id);
          byeRounds.add(round);
        } catch (error) {
          if (!(error instanceof AppError)) throw error;
          byeRounds.add(round);
          unresolved.push({
            tournamentId,
            round,
            reason: `${error.message}: ${error.details}`,
          });
        }
      }

      for (const unit of units) {
        const withdrawnAfter = lastRound(unit.id);
        if (
          unit.isOut &&
          closedAt === null &&
          withdrawnAfter > 0 &&
          rounds.has(withdrawnAfter + 1) &&
          !byeRounds.has(withdrawnAfter + 1) &&
          !receivers.has(unit.id) &&
          !unit.isPabReceived
        ) {
          unresolved.push({
            tournamentId,
            round: withdrawnAfter + 1,
            reason: `${unit.id} withdrew after round ${withdrawnAfter} or got the bye in round ${withdrawnAfter + 1}`,
          });
        }
      }
    }

    if (unresolved.length > 0) {
      console.table(unresolved);
      if (!args.includes(ACCEPT_UNRESOLVED)) {
        throw new AppError('DATABASE_MIGRATION_ERROR', {
          cause: 'pab backfill: unresolved units listed above, nothing written',
        });
      }
    }

    const cleared = unitRows
      .filter((unit) => unit.isPabReceived && !missingRoundUnits.has(unit.id))
      .map((unit) => unit.id);
    const set = unitRows
      .filter((unit) => !unit.isPabReceived && receivers.has(unit.id))
      .map((unit) => unit.id);
    await tx
      .update(tournament_units)
      .set({ isPabReceived: false })
      .where(inArray(tournament_units.id, cleared));
    await tx
      .update(tournament_units)
      .set({ isPabReceived: true })
      .where(inArray(tournament_units.id, set));
    return { set: set.length, cleared: cleared.length };
  });
  console.table(counts);
} finally {
  await db.$client.end();
}
