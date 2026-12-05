import { normalizePlayerNickname } from '@/lib/player-nickname';
import { lower } from '@/lib/sql-lower';
import { db, type Database } from '@/server/db';
import { players } from '@/server/db/schema/players';
import { and, eq, ne } from 'drizzle-orm';

export async function playerExistsInClub({
  nickname,
  clubId,
  excludePlayerId,
  database = db,
}: {
  nickname: string;
  clubId: string;
  excludePlayerId?: string;
  database?: Database;
}) {
  const normalized = normalizePlayerNickname(nickname);
  const conditions = [
    eq(lower(players.nickname), normalized.toLowerCase()),
    eq(players.clubId, clubId),
  ];
  if (excludePlayerId) {
    conditions.push(ne(players.id, excludePlayerId));
  }
  return await database
    .select({ id: players.id })
    .from(players)
    .where(and(...conditions))
    .then((rows) => rows.at(0));
}
