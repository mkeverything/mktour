import { ChessTournamentEntity } from '@/lib/pairing-generators/common-generator';
import { compareNumeric } from '@/lib/pairing-generators/swiss-generator/ordering';

const NICKNAME_COLLATOR = new Intl.Collator('en');

/**
 * CURRENTLY UNUSED
 *
 * This function gets a list of entities as an input, and then prepares the ordering by FIDE dutch system rules
 *
 * WHY: FIDE requires stable multi-key sorting - primary by rating, then by title, then by name.
 * We use toSorted() to preserve immutability and apply sorts in reverse priority order.
 *
 * @param matchedEntities listlike of chess entities with the nickname, title, and rating set
 * @returns an ordered list of entities
 */
export function getInitialOrdering(matchedEntities: ChessTournamentEntity[]) {
  const nameSortedEntities = matchedEntities.toSorted(
    (firstPlayer, secondPlayer) =>
      NICKNAME_COLLATOR.compare(
        firstPlayer.entityNickname,
        secondPlayer.entityNickname,
      ),
  );

  const titleSortedEntities = nameSortedEntities.toSorted(
    (firstPlayer, secondPlayer) =>
      compareNumeric(firstPlayer.entityTitle, secondPlayer.entityTitle),
  );

  const rankingSortedEntities = titleSortedEntities.toSorted(
    (firstPlayer, secondPlayer) =>
      compareNumeric(firstPlayer.entityRating, secondPlayer.entityRating),
  );

  return rankingSortedEntities;
}
