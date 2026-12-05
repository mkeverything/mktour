import { ChessTournamentEntity } from '@/lib/pairing-generators/common-generator';
import { GameModel } from '@/server/zod/tournaments';

/**
 * Generic numeric comparison for sorting (ascending order - lower values first)
 *
 * WHY: Centralised numeric comparison avoids code duplication and provides
 * consistent comparison semantics across the Swiss generator system.
 *
 * @param firstValue - First numeric value
 * @param secondValue - Second numeric value
 * @returns negative if firstValue < secondValue, positive if firstValue > secondValue, 0 if equal
 */
export function compareNumeric(
  firstValue: number,
  secondValue: number,
): number {
  return firstValue - secondValue;
}

const compareStrings = (firstValue: string, secondValue: string): number =>
  firstValue < secondValue ? -1 : firstValue > secondValue ? 1 : 0;

/**
 * Compares two games by round number for sorting (ascending order)
 * @param firstGame - First game
 * @param secondGame - Second game
 * @returns Comparison result for sorting
 */
export function compareGamesByRound(
  firstGame: GameModel,
  secondGame: GameModel,
): number {
  return compareNumeric(firstGame.roundNumber, secondGame.roundNumber);
}

/**
 * Compares two entities by their pairing number (ascending order)
 * @param firstEntity - First entity
 * @param secondEntity - Second entity
 * @returns Comparison result for sorting
 */
export function compareByPairingNumber(
  firstEntity: ChessTournamentEntity,
  secondEntity: ChessTournamentEntity,
): number {
  return compareNumeric(firstEntity.pairingNumber, secondEntity.pairingNumber);
}

/**
 * Compares two entities by their score (descending order - higher score first)
 *
 * WHY: Descending order needed for FIDE Swiss pairing where higher scores pair first.
 *
 * @param firstEntity - First entity
 * @param secondEntity - Second entity
 * @returns Comparison result for sorting
 */
export function compareByScore(
  firstEntity: ChessTournamentEntity,
  secondEntity: ChessTournamentEntity,
): number {
  // Note: Reversed order (secondEntity - firstEntity) for descending sort
  return compareNumeric(secondEntity.entityScore, firstEntity.entityScore);
}
/**
 * orders entities by rating, then title, nickname and id.
 */
export function getInitialOrdering(matchedEntities: ChessTournamentEntity[]) {
  return matchedEntities.toSorted(
    (firstPlayer, secondPlayer) =>
      compareNumeric(firstPlayer.entityRating, secondPlayer.entityRating) ||
      compareNumeric(firstPlayer.entityTitle, secondPlayer.entityTitle) ||
      compareStrings(firstPlayer.entityNickname, secondPlayer.entityNickname) ||
      compareStrings(firstPlayer.entityId, secondPlayer.entityId),
  );
}
