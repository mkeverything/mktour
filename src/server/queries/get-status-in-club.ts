import { caseWhen } from '@/lib/sql-case-when';
import { db } from '@/server/db';
import { clubs_to_users } from '@/server/db/schema/clubs';
import { clubDisplayStatusEnum, StatusInClub } from '@/server/zod/enums';
import { and, eq, exists, ne } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { cache } from 'react';

const otherCoOwners = alias(clubs_to_users, 'other_co_owners');

export const clubDisplayStatus = () =>
  caseWhen(eq(clubs_to_users.status, 'admin'), 'admin')
    .when(
      exists(
        db
          .select({ userId: otherCoOwners.userId })
          .from(otherCoOwners)
          .where(
            and(
              eq(otherCoOwners.clubId, clubs_to_users.clubId),
              eq(otherCoOwners.status, 'co-owner'),
              ne(otherCoOwners.userId, clubs_to_users.userId),
            ),
          ),
      ),
      'co-owner',
    )
    .else('owner')
    .mapWith(clubDisplayStatusEnum.parse);

export async function uncachedGetStatusInClub({
  userId,
  clubId,
}: UserClubsQueryProps): Promise<StatusInClub | null> {
  return (
    (
      await db
        .select()
        .from(clubs_to_users)
        .where(
          and(
            eq(clubs_to_users.userId, userId),
            eq(clubs_to_users.clubId, clubId),
          ),
        )
    )[0]?.status ?? null
  );
}

const getStatusInClub = cache(uncachedGetStatusInClub);

export default getStatusInClub;

type UserClubsQueryProps = {
  userId: string;
  clubId: string;
};
