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
import type {
  GameModel,
  TournamentModel,
  UnitSelectModel,
} from '@/server/zod/tournaments';
import { inArray, isNotNull } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';

const ACCEPT_UNRESOLVED = '--accept-unresolved';

type Tournament = Pick<TournamentModel, 'id' | 'closedAt'>;
type Unit = Pick<UnitSelectModel, 'id' | 'isOut' | 'isPabReceived'>;
type Game = Pick<GameModel, 'roundNumber' | 'whiteUnitId' | 'blackUnitId'>;
type Unresolved = { tournamentId: string; round: number; reason: string };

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
    const startedTournaments = await tx
      .select({ id: tournaments.id, closedAt: tournaments.closedAt })
      .from(tournaments)
      .where(isNotNull(tournaments.startedAt))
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
      .from(games);

    const unitsByTournament = Map.groupBy(
      unitRows,
      (unit) => unit.tournamentId,
    );
    const gamesByTournament = Map.groupBy(
      gameRows,
      (game) => game.tournamentId,
    );

    const receivers = new Set<string>();
    const unitsWithMissingRound = new Set<string>();
    const unresolved: Unresolved[] = [];

    for (const tournament of startedTournaments) {
      const replay = replayTournament(
        tournament,
        unitsByTournament.get(tournament.id) ?? [],
        gamesByTournament.get(tournament.id) ?? [],
      );
      for (const id of replay.receivers) receivers.add(id);
      for (const id of replay.unitsWithMissingRound) {
        unitsWithMissingRound.add(id);
      }
      unresolved.push(...replay.unresolved);
    }

    if (unresolved.length > 0) {
      console.table(unresolved);
      if (!args.includes(ACCEPT_UNRESOLVED)) {
        throw new AppError('DATABASE_MIGRATION_ERROR', {
          cause: 'pab backfill: unresolved units listed above, nothing written',
        });
      }
    }

    const toClear = unitRows
      .filter(
        (unit) => unit.isPabReceived && !unitsWithMissingRound.has(unit.id),
      )
      .map((unit) => unit.id);
    const toSet = unitRows
      .filter((unit) => !unit.isPabReceived && receivers.has(unit.id))
      .map((unit) => unit.id);

    await tx
      .update(tournament_units)
      .set({ isPabReceived: false })
      .where(inArray(tournament_units.id, toClear));
    await tx
      .update(tournament_units)
      .set({ isPabReceived: true })
      .where(inArray(tournament_units.id, toSet));

    return { set: toSet.length, cleared: toClear.length };
  });
  console.table(counts);
} finally {
  await db.$client.end();
}

function getLastPlayedRounds(tournamentGames: Game[]) {
  const lastRounds = new Map<string, number>();
  for (const { roundNumber, whiteUnitId, blackUnitId } of tournamentGames) {
    for (const unitId of [whiteUnitId, blackUnitId]) {
      const current = lastRounds.get(unitId) ?? 0;
      if (roundNumber > current) lastRounds.set(unitId, roundNumber);
    }
  }
  return lastRounds;
}

function replayTournament(
  tournament: Tournament,
  units: Unit[],
  tournamentGames: Game[],
) {
  const isClosed = tournament.closedAt !== null;
  const rounds = Map.groupBy(tournamentGames, (game) => game.roundNumber);
  const roundNumbers = [...rounds.keys()].toSorted((a, b) => a - b);
  const lastRounds = getLastPlayedRounds(tournamentGames);
  const lastRound = (unitId: string) => lastRounds.get(unitId) ?? 0;

  const isOutForReplay = (unit: Unit, round: number) =>
    unit.isOut && (isClosed || round > Math.max(lastRound(unit.id), 1));
  const hasMissingRoundEvidence = (unit: Unit, round: number) =>
    !unit.isOut || round <= lastRound(unit.id) + 1;

  const receivers = new Set<string>();
  const unitsWithMissingRound = new Set<string>();
  const byeRounds = new Set<number>();
  const unresolved: Unresolved[] = [];

  for (const round of roundNumbers) {
    const roundGames = rounds.get(round);
    if (!roundGames) continue;
    const pairedIds = new Set(
      roundGames.flatMap((game) => [game.whiteUnitId, game.blackUnitId]),
    );
    for (const unit of units) {
      if (!pairedIds.has(unit.id) && hasMissingRoundEvidence(unit, round)) {
        unitsWithMissingRound.add(unit.id);
      }
    }

    const roundUnits = units.map((unit) => ({
      id: unit.id,
      isOut: isOutForReplay(unit, round),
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
        tournamentId: tournament.id,
        round,
        reason: `${error.message}: ${error.details}`,
      });
    }
  }

  if (isClosed) return { receivers, unitsWithMissingRound, unresolved };

  for (const unit of units) {
    if (!unit.isOut || unit.isPabReceived || receivers.has(unit.id)) continue;
    const lastPlayed = lastRound(unit.id);
    const nextRound = lastPlayed + 1;
    if (
      lastPlayed === 0 ||
      !rounds.has(nextRound) ||
      byeRounds.has(nextRound)
    ) {
      continue;
    }
    unresolved.push({
      tournamentId: tournament.id,
      round: nextRound,
      reason: `${unit.id} withdrew after round ${lastPlayed} or got the bye in round ${nextRound}`,
    });
  }

  return { receivers, unitsWithMissingRound, unresolved };
}
