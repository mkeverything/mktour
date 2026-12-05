import {
  highlightOn,
  type SetHighlight,
} from '@/app/[locale]/(routes)/player/[id]/ledger/highlight';
import { SidebarBlock } from '@/app/[locale]/(routes)/player/[id]/ledger/section';
import ResultScore from '@/app/[locale]/(routes)/player/[id]/result-score';
import { getTournamentState } from '@/app/[locale]/(routes)/player/[id]/tournament-state';
import type { PlayerResultRow } from '@/app/[locale]/(routes)/player/[id]/use-player-results-rows';
import { useTournamentTitle } from '@/components/hooks/use-tournament-fallback-title';
import { GLICKO2_CONSTANTS } from '@/lib/glicko2';
import type { RatingPoint } from '@/lib/rating-chart';
import type { PlayerModel } from '@/server/zod/players';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { FC } from 'react';

/** mock: estimates tournament performance rating from the player's best finished tournament */
function getBestPerformance(
  rows: PlayerResultRow[],
  points: RatingPoint[],
  fallbackRating: number,
) {
  const finished = rows.filter(
    ({ tournament, unit }) =>
      getTournamentState(tournament) === 'finished' &&
      unit.wins + unit.draws + unit.losses > 0,
  );
  const rated = finished.filter((row) => row.pointIndex !== null);
  const candidates = rated.length ? rated : finished;
  if (!candidates.length) return null;

  return candidates.reduce<{
    row: PlayerResultRow;
    tpr: number;
    games: number;
  } | null>((best, row) => {
    const { wins, draws, losses } = row.unit;
    const games = wins + draws + losses;
    const score = (wins + 0.5 * draws) / games;
    const point = row.pointIndex === null ? null : points[row.pointIndex];
    const baseRating = point
      ? point.rating - (point.delta ?? 0)
      : fallbackRating;
    const raw = Math.round(baseRating + 400 * (2 * score - 1));
    const tpr = Math.min(
      GLICKO2_CONSTANTS.MAX_RATING,
      Math.max(GLICKO2_CONSTANTS.MIN_RATING, raw),
    );
    if (!best || tpr > best.tpr || (tpr === best.tpr && games > best.games)) {
      return { row, tpr, games };
    }
    return best;
  }, null);
}

export const BestPerformance: FC<{
  player: PlayerModel;
  rows: PlayerResultRow[];
  points: RatingPoint[];
  setHighlight: SetHighlight;
}> = ({ player, rows, points, setHighlight }) => {
  const t = useTranslations('Player.Page');
  const getTitle = useTournamentTitle();
  const best = getBestPerformance(rows, points, player.rating);
  if (!best) return null;

  const { row, tpr } = best;
  const { place } = row.unit;

  return (
    <SidebarBlock title={t('bestPerformance')}>
      <Link
        href={`/tournaments/${row.tournament.id}`}
        {...highlightOn(row, 'stats', setHighlight)}
        className="bg-card hover:bg-muted/50 focus-visible:ring-ring/50 active:bg-muted flex flex-col gap-1 rounded-xl border px-3 py-2 transition-colors outline-none focus-visible:ring-[3px] active:transition-none"
      >
        <div className="flex items-baseline justify-between gap-3 tabular-nums">
          <span className="text-base leading-none font-semibold tracking-tight">
            {tpr}
          </span>
          <ResultScore
            {...row.unit}
            className="text-muted-foreground text-xs"
          />
        </div>
        <div className="flex items-baseline justify-between gap-3 text-xs">
          <span className="text-foreground truncate font-medium">
            {getTitle(row.tournament)}
          </span>
          {place !== null && (
            <span className="text-muted-foreground whitespace-nowrap tabular-nums">
              {t('place', { place, count: row.unitsCount })}
            </span>
          )}
        </div>
      </Link>
    </SidebarBlock>
  );
};
