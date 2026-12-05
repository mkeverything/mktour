import { describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';

import { AppError } from '@/lib/errors';
import { newid } from '@/lib/utils';
import { db } from '@/server/db';
import {
  players_to_units,
  tournament_units,
  tournaments,
} from '@/server/db/schema/tournaments';
import { fixtures } from '@/server/db/seed';
import { editPlayer } from '@/server/mutations/club-managing';
import { mergePlayers } from '@/server/mutations/player-merge';
import { addSoloUnit } from '@/server/mutations/tournament-players';
import { getTournamentGames } from '@/server/queries/get-tournament-games';
import { getRawTournamentUnits } from '@/server/queries/get-tournament-units';

const nextReadyFixture = () => {
  const next = fixtures.ready.next();
  if (next.done) throw new AppError('NO_TOURNAMENT_DATA');
  return next.value;
};

const requirePlayer = async (id: string) => {
  const player = await db.query.players.findFirst({
    where: { id },
  });
  if (!player) throw new AppError('PLAYER_NOT_FOUND');
  return player;
};

const createDoublesUnit = async ({
  clubId,
  firstPlayerId,
  secondPlayerId,
  nickname,
}: {
  clubId: string;
  firstPlayerId: string;
  secondPlayerId: string;
  nickname: string;
}) => {
  const tournamentId = newid();
  const unitId = newid();
  await db.insert(tournaments).values({
    id: tournamentId,
    clubId,
    format: 'swiss',
    type: 'doubles',
    date: '2026-01-01',
    createdAt: new Date(),
    roundsNumber: 1,
    ongoingRound: 1,
    isRated: false,
  });
  await db.insert(tournament_units).values({
    id: unitId,
    tournamentId,
    size: 2,
    number: 1,
    nickname,
  });
  await db.insert(players_to_units).values([
    { playerId: firstPlayerId, unitId, tournamentId, numberInUnit: 1 },
    { playerId: secondPlayerId, unitId, tournamentId, numberInUnit: 2 },
  ]);
  return unitId;
};

describe('solo unit nickname sync', () => {
  test('editPlayer syncs solo unit nicknames and leaves doubles units unchanged', async () => {
    const { clubId, tournamentId, playerIds, unitIds } = nextReadyFixture();
    const renamedPlayerId = playerIds[0];
    const doublesUnitId = await createDoublesUnit({
      clubId,
      firstPlayerId: renamedPlayerId,
      secondPlayerId: playerIds[1],
      nickname: 'kept team name',
    });

    const updated = await editPlayer({
      values: { playerId: renamedPlayerId, nickname: 'renamed player' },
      user: fixtures.organizer,
    });

    expect(updated.nickname).toBe('renamed player');

    const [soloUnit] = await db
      .select({ nickname: tournament_units.nickname })
      .from(tournament_units)
      .where(eq(tournament_units.id, unitIds[0]));
    expect(soloUnit?.nickname).toBe('renamed player');

    const [doublesUnit] = await db
      .select({ nickname: tournament_units.nickname })
      .from(tournament_units)
      .where(eq(tournament_units.id, doublesUnitId));
    expect(doublesUnit?.nickname).toBe('kept team name');

    const units = await getRawTournamentUnits(tournamentId);
    expect(units.find((unit) => unit.id === unitIds[0])?.unitNickname).toBe(
      'renamed player',
    );

    const roundGames = await getTournamentGames(tournamentId);
    expect(
      roundGames.find((game) => game.whiteUnitId === unitIds[0])?.whiteNickname,
    ).toBe('renamed player');
  });

  test('editPlayer rejects duplicate nickname without changing solo units', async () => {
    const { playerIds, unitIds } = nextReadyFixture();
    const [targetPlayerId, takenPlayerId] = playerIds;
    const targetBefore = await requirePlayer(targetPlayerId);
    const taken = await requirePlayer(takenPlayerId);

    await expect(
      editPlayer({
        values: { playerId: targetPlayerId, nickname: taken.nickname },
        user: fixtures.organizer,
      }),
    ).rejects.toMatchObject({ message: 'PLAYER_EXISTS_ERROR' });

    const [soloUnit] = await db
      .select({ nickname: tournament_units.nickname })
      .from(tournament_units)
      .where(eq(tournament_units.id, unitIds[0]));
    expect(soloUnit?.nickname).toBe(targetBefore.nickname);
  });

  test('mergePlayers updates merged solo units to base player nickname and preserves doubles', async () => {
    const { clubId, tournamentId, playerIds, unitIds } = nextReadyFixture();
    const mergedPlayerId = playerIds[0];
    const basePlayerId = playerIds[5];
    const basePlayer = await requirePlayer(basePlayerId);

    const doublesUnitId = await createDoublesUnit({
      clubId,
      firstPlayerId: mergedPlayerId,
      secondPlayerId: playerIds[4],
      nickname: 'merged doubles team',
    });

    await mergePlayers({
      clubId,
      basePlayerId,
      mergedPlayerId,
    });

    const [soloUnit] = await db
      .select({ nickname: tournament_units.nickname })
      .from(tournament_units)
      .where(eq(tournament_units.id, unitIds[0]));
    expect(soloUnit?.nickname).toBe(basePlayer.nickname);

    const [doublesUnit] = await db
      .select({ nickname: tournament_units.nickname })
      .from(tournament_units)
      .where(eq(tournament_units.id, doublesUnitId));
    expect(doublesUnit?.nickname).toBe('merged doubles team');

    const roundGames = await getTournamentGames(tournamentId);
    expect(
      roundGames.find((game) => game.whiteUnitId === unitIds[0])?.whiteNickname,
    ).toBe(basePlayer.nickname);
  });

  test('addSoloUnit reads the locked player nickname instead of stale input', async () => {
    const { clubId, playerIds } = nextReadyFixture();
    const player = await requirePlayer(playerIds[5]);

    const tournamentId = newid();
    await db.insert(tournaments).values({
      id: tournamentId,
      clubId,
      format: 'swiss',
      type: 'solo',
      date: '2026-01-01',
      createdAt: new Date(),
      roundsNumber: 1,
      ongoingRound: 1,
      isRated: false,
    });

    const units = await addSoloUnit({
      tournamentId,
      player: { ...player, nickname: 'stale client name' },
    });

    expect(units).toHaveLength(1);
    expect(units[0]?.unitNickname).toBe(player.nickname);
  });
});
