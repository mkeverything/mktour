import { AppError } from '@/lib/errors';
import type { GameModel, UnitModel } from '@/server/zod/tournaments';

type PabUnit = Pick<UnitModel, 'id' | 'isOut' | 'isPabReceived'>;
type PairedGame = Pick<GameModel, 'whiteUnitId' | 'blackUnitId'>;

export const findPabReceiver = <T extends PabUnit>(
  units: readonly T[],
  roundGames: readonly PairedGame[],
): T | null => {
  const pairedIds = new Set(
    roundGames.flatMap((game) => [game.whiteUnitId, game.blackUnitId]),
  );
  const receivers = units.filter(
    (unit) => !unit.isOut && !pairedIds.has(unit.id),
  );
  if (receivers.length === 0) return null;
  if (receivers.length > 1) {
    throw new AppError('PAIRING_GENERATOR_ERROR', {
      details: `more than one unit is simultaneously receiving a pab: ${receivers.map(({ id }) => id).join(', ')}`,
    });
  }
  const [receiver] = receivers;
  if (receiver.isPabReceived) {
    throw new AppError('PAB_DUPLICATE', { details: receiver.id });
  }
  return receiver;
};

export const applyPabToUnits = <T extends PabUnit>(
  units: T[],
  roundGames: readonly PairedGame[],
): T[] => {
  const receiver = findPabReceiver(units, roundGames);
  if (!receiver) return units;
  return units.with(units.indexOf(receiver), {
    ...receiver,
    isPabReceived: true,
  });
};
