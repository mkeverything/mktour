import { describe, expect, test } from 'bun:test';
import { asc, eq } from 'drizzle-orm';

import { generateTournamentRound } from '@/lib/pairing-generators/utils';
import { newid } from '@/lib/utils';
import { db } from '@/server/db';
import { players, rating_events } from '@/server/db/schema/players';
import {
  games,
  tournament_units,
  tournaments,
} from '@/server/db/schema/tournaments';
import { fixtures } from '@/server/db/seed';
import {
  deleteTournament,
  finishTournament,
  resetTournament,
  startTournament,
  updateSwissRoundsNumber,
} from '@/server/mutations/tournament-lifecycle';
import {
  saveRound,
  setTournamentGameResult,
} from '@/server/mutations/tournament-games';
import {
  removeUnit,
  reorderTournamentUnits,
  resetTournamentUnits,
} from '@/server/mutations/tournament-units';
import { getTournamentGames } from '@/server/queries/get-tournament-games';
import {
  getRawTournamentUnits,
  getTournamentUnits,
} from '@/server/queries/get-tournament-units';

const eventsOf = (playerId: string) =>
  db
    .select()
    .from(rating_events)
    .where(eq(rating_events.playerId, playerId))
    .orderBy(asc(rating_events.publishedAt), asc(rating_events.id));

const tournamentRow = async (tournamentId: string) =>
  (
    await db.select().from(tournaments).where(eq(tournaments.id, tournamentId))
  )[0];

describe('finishing a tournament', () => {
  test('requires a start and all persisted games to be decided', async () => {
    const { tournamentId } = fixtures.ready.next().value!;
    await db
      .update(tournaments)
      .set({ startedAt: null })
      .where(eq(tournaments.id, tournamentId));
    await expect(finishTournament({ tournamentId })).rejects.toMatchObject({
      message: 'TOURNAMENT_NOT_STARTED',
    });
    await db
      .update(tournaments)
      .set({ startedAt: new Date() })
      .where(eq(tournaments.id, tournamentId));
    await db
      .update(games)
      .set({ result: null })
      .where(eq(games.tournamentId, tournamentId));
    await expect(finishTournament({ tournamentId })).rejects.toMatchObject({
      message: 'INCOMPLETE_GAMES',
    });
    expect((await tournamentRow(tournamentId)).closedAt).toBeNull();
  });

  test('requires the configured final round; shortening a swiss is explicit', async () => {
    const { tournamentId } = fixtures.ready.next().value!;
    await db
      .update(tournaments)
      .set({ format: 'swiss', roundsNumber: 2 })
      .where(eq(tournaments.id, tournamentId));
    await expect(finishTournament({ tournamentId })).rejects.toMatchObject({
      message: 'TOURNAMENT_NOT_COMPLETED',
    });
    await updateSwissRoundsNumber({ tournamentId, roundsNumber: 1 });
    await finishTournament({ tournamentId });
    expect((await tournamentRow(tournamentId)).closedAt).not.toBeNull();
  });

  test('cannot start or reset units on a closed legacy pre-start tournament', async () => {
    const { tournamentId } = fixtures.ready.next().value!;
    await db
      .update(tournaments)
      .set({ startedAt: null, closedAt: new Date() })
      .where(eq(tournaments.id, tournamentId));
    await expect(
      startTournament({
        tournamentId,
        startedAt: new Date(),
        format: 'round robin',
        roundsNumber: 1,
      }),
    ).rejects.toMatchObject({ message: 'TOURNAMENT_ALREADY_FINISHED' });
    await expect(resetTournamentUnits({ tournamentId })).rejects.toMatchObject({
      message: 'TOURNAMENT_ALREADY_FINISHED',
    });
  });

  test('transactional checks block removing and reordering started or finished units', async () => {
    const { tournamentId } = fixtures.ready.next().value!;
    const units = await db
      .select()
      .from(tournament_units)
      .where(eq(tournament_units.tournamentId, tournamentId));
    const unitIds = units.map((unit) => unit.id);

    for (const closedAt of [null, new Date()]) {
      await db
        .update(tournaments)
        .set({ closedAt })
        .where(eq(tournaments.id, tournamentId));
      const message = closedAt
        ? 'TOURNAMENT_ALREADY_FINISHED'
        : 'TOURNAMENT_ALREADY_STARTED';
      await expect(
        removeUnit({ tournamentId, unitId: unitIds[0] }),
      ).rejects.toMatchObject({ message });
      await expect(
        reorderTournamentUnits({ tournamentId, unitIds }),
      ).rejects.toMatchObject({ message });
      expect(
        await db
          .select()
          .from(tournament_units)
          .where(eq(tournament_units.tournamentId, tournamentId)),
      ).toEqual(units);
    }
  });

  test('rejects a result request paused before its transaction when closure wins', async () => {
    const {
      tournamentId,
      playerIds,
      gameIds: [gameId],
    } = fixtures.ready.next().value!;
    const reached = Promise.withResolvers<void>();
    const resume = Promise.withResolvers<void>();
    const original = db.transaction.bind(db);
    let pauseNext = true;
    db.transaction = (async (...args: Parameters<typeof db.transaction>) => {
      if (pauseNext) {
        pauseNext = false;
        reached.resolve();
        await resume.promise;
      }
      return original(...args);
    }) as typeof db.transaction;
    const pending = setTournamentGameResult(
      { gameId, result: '0-1' },
      fixtures.organizer.id,
    );
    try {
      await reached.promise;
      await finishTournament({ tournamentId });
      const published = await eventsOf(playerIds[0]);
      resume.resolve();
      await expect(pending).rejects.toMatchObject({
        message: 'TOURNAMENT_ALREADY_FINISHED',
      });
      expect(
        (await db.select().from(games).where(eq(games.id, gameId)))[0].result,
      ).toBe('1-0');
      expect(await eventsOf(playerIds[0])).toEqual(published);
    } finally {
      resume.resolve();
      db.transaction = original;
      await pending.catch(() => {});
    }
  });

  test('rolls closure and player writes back if publication fails', async () => {
    const { tournamentId, playerIds } = fixtures.ready.next().value!;
    const before = await db
      .select()
      .from(players)
      .where(eq(players.id, playerIds[0]));
    await db.insert(rating_events).values({
      id: newid(),
      playerId: playerIds[0],
      sourceTournamentId: tournamentId,
      publishedAt: new Date(),
      rating: 1500,
      ratingDeviation: 350,
      isStarting: false,
    });
    await expect(finishTournament({ tournamentId })).rejects.toBeDefined();
    expect((await tournamentRow(tournamentId)).closedAt).toBeNull();
    expect(
      await db.select().from(players).where(eq(players.id, playerIds[0])),
    ).toEqual(before);
    expect(
      (
        await db
          .select()
          .from(tournament_units)
          .where(eq(tournament_units.tournamentId, tournamentId))
      ).every((unit) => unit.place === null),
    ).toBe(true);
  });

  test('unrated closure leaves ratings and the starting-only timeline unchanged', async () => {
    const { tournamentId, playerIds } = fixtures.ready.next().value!;
    await db
      .update(tournaments)
      .set({ isRated: false })
      .where(eq(tournaments.id, tournamentId));
    const before = await eventsOf(playerIds[0]);
    await finishTournament({ tournamentId });
    expect(await eventsOf(playerIds[0])).toEqual(before);
  });
  test('uses one server instant for closedAt, rating publication and lastSeenAt', async () => {
    const { tournamentId, playerIds } = fixtures.ready.next().value!;
    const before = Date.now();

    const { closedAt } = await finishTournament({ tournamentId });

    expect(closedAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(closedAt.getTime()).toBeLessThanOrEqual(Date.now());

    const tournament = await tournamentRow(tournamentId);
    expect(tournament.closedAt?.getTime()).toBe(closedAt.getTime());

    // the fifth player sat out on a bye and the sixth never entered
    for (const playerId of playerIds.slice(0, 4)) {
      const player = (
        await db.select().from(players).where(eq(players.id, playerId))
      )[0];
      const events = await eventsOf(playerId);
      expect(player.lastSeenAt.getTime()).toBe(closedAt.getTime());
      expect(player.ratingLastUpdateAt.getTime()).toBe(closedAt.getTime());
      expect(events).toHaveLength(2);
      expect(
        events.find((e) => e.sourceTournamentId === tournamentId)?.publishedAt,
      ).toEqual(closedAt);
    }
  });

  test('is irreversible: no second finish, no reset, only deletion', async () => {
    const { tournamentId, playerIds } = fixtures.ready.next().value!;
    await finishTournament({ tournamentId });
    const eventsBefore = await eventsOf(playerIds[0]);

    await expect(finishTournament({ tournamentId })).rejects.toMatchObject({
      message: 'TOURNAMENT_ALREADY_FINISHED',
    });
    await expect(resetTournament({ tournamentId })).rejects.toMatchObject({
      message: 'FINISHED_TOURNAMENT_IS_FINAL',
    });

    const tournament = await tournamentRow(tournamentId);
    expect(tournament.closedAt).not.toBeNull();
    expect(tournament.startedAt).not.toBeNull();
    expect(await eventsOf(playerIds[0])).toEqual(eventsBefore);

    await deleteTournament({ tournamentId });

    expect(await tournamentRow(tournamentId)).toBeUndefined();
    const eventsAfter = await eventsOf(playerIds[0]);
    expect(eventsAfter).toHaveLength(2);
    const outcome = eventsBefore.find((event) => !event.isStarting)!;
    expect(eventsAfter.find((event) => !event.isStarting)).toMatchObject({
      sourceTournamentId: null,
      rating: outcome.rating,
      ratingDeviation: outcome.ratingDeviation,
      publishedAt: outcome.publishedAt,
    });
  });
});

describe('recording the pairing-allocated bye', () => {
  test('resetTournament clears it and startTournament gives it to the round-1 recipient', async () => {
    const { tournamentId, unitIds } = fixtures.ready.next().value!;
    const pabIds = async () =>
      (await getRawTournamentUnits(tournamentId))
        .filter((unit) => unit.isPabReceived)
        .map((unit) => unit.id);

    await resetTournament({ tournamentId });
    expect(await pabIds()).toEqual([]);

    const roundGames = await startTournament({
      tournamentId,
      startedAt: new Date(),
      format: 'swiss',
      roundsNumber: 2,
    });
    const paired = new Set(
      roundGames.flatMap((game) => [game.whiteUnitId, game.blackUnitId]),
    );
    expect(await pabIds()).toEqual(unitIds.filter((id) => !paired.has(id)));

    await expect(
      startTournament({
        tournamentId,
        startedAt: new Date(),
        format: 'swiss',
        roundsNumber: 2,
      }),
    ).rejects.toMatchObject({ message: 'TOURNAMENT_ALREADY_STARTED' });
  });

  test('saveRound marks the round-2 bye recipient and skips the round-1 recipient', async () => {
    const { tournamentId, unitIds } = fixtures.ready.next().value!;
    await updateSwissRoundsNumber({ tournamentId, roundsNumber: 2 });

    const newGames = generateTournamentRound('swiss', {
      players: await getTournamentUnits(tournamentId),
      games: await getTournamentGames(tournamentId),
      roundNumber: 2,
      tournamentId,
    });
    await saveRound({ tournamentId, roundNumber: 2, newGames });

    const paired = new Set(
      newGames.flatMap((game) => [game.whiteUnitId, game.blackUnitId]),
    );
    const round2Bye = unitIds.find((id) => !paired.has(id))!;
    expect(round2Bye).not.toBe(unitIds[4]);

    const pabIds = (await getRawTournamentUnits(tournamentId))
      .filter((unit) => unit.isPabReceived)
      .map((unit) => unit.id);
    expect(pabIds.toSorted()).toEqual([unitIds[4], round2Bye].toSorted());
  });
});
