import type { PlayerResultRow } from '@/app/[locale]/(routes)/player/[id]/use-player-results-rows';
import type { Dispatch, PointerEvent, SetStateAction } from 'react';

/**
 * the tournament in focus and the rating point it published. either may be
 * missing: an unrated tournament publishes no point, and the starting rating
 * has no tournament. whoever set it is the one part that does not follow it
 */
export type Highlight = {
  tournamentId: string | null;
  pointIndex: number | null;
  source: 'chart' | 'list' | 'medals';
} | null;

export type SetHighlight = Dispatch<SetStateAction<Highlight>>;

/** keeps a tournament highlighted while the mouse or the focus is on its element */
export const highlightOn = (
  { tournament, pointIndex }: PlayerResultRow,
  source: NonNullable<Highlight>['source'],
  setHighlight: SetHighlight,
) => {
  const mark = () =>
    setHighlight({ tournamentId: tournament.id, pointIndex, source });
  const clear = () =>
    setHighlight((current) =>
      current?.source === source && current.tournamentId === tournament.id
        ? null
        : current,
    );

  return {
    onPointerEnter: (event: PointerEvent) =>
      event.pointerType === 'mouse' && mark(),
    onPointerLeave: (event: PointerEvent) =>
      event.pointerType === 'mouse' && clear(),
    onFocus: mark,
    onBlur: clear,
  };
};
