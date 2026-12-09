import { ChessTournamentEntity } from '@/lib/pairing-generators/common-generator';
import { compareNumeric } from '@/lib/pairing-generators/swiss-generator/ordering';

// unused for now; kept for future pro mode following strict fide initial ordering
export function getInitialOrdering(matchedEntities: ChessTournamentEntity[]) {
  const nameSortedEntities = matchedEntities.toSorted(
    (firstPlayer, secondPlayer) =>
      firstPlayer.entityNickname.localeCompare(secondPlayer.entityNickname),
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
