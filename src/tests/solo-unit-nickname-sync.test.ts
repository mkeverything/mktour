import { expect, test } from 'bun:test';

import { db } from '@/server/db';
import { fixtures } from '@/server/db/seed';
import { editPlayer } from '@/server/mutations/club-managing';
import { mergePlayers } from '@/server/mutations/player-merge';

const unitNickname = async (id: string) =>
  (await db.query.tournament_units.findFirst({ where: { id } }))?.nickname;

test('solo unit nickname follows player rename and merge', async () => {
  const { clubId, playerIds, unitIds } = fixtures.ready.next().value!;

  await editPlayer({
    values: { playerId: playerIds[0], nickname: 'renamed player' },
    user: fixtures.organizer,
  });
  expect(await unitNickname(unitIds[0])).toBe('renamed player');

  await mergePlayers({
    clubId,
    basePlayerId: playerIds[5],
    mergedPlayerId: playerIds[0],
  });
  const basePlayer = await db.query.players.findFirst({
    where: { id: playerIds[5] },
  });
  expect(await unitNickname(unitIds[0])).toBe(basePlayer?.nickname);
});
