import {
  Count,
  PanelScroller,
} from '@/app/[locale]/(routes)/clubs/[id]/club-panel';
import {
  highlightOn,
  type Highlight,
  type SetHighlight,
} from '@/app/[locale]/(routes)/player/[id]/ledger/highlight';
import Section from '@/app/[locale]/(routes)/player/[id]/ledger/section';
import RatingDelta from '@/app/[locale]/(routes)/player/[id]/rating-delta';
import ResultScore from '@/app/[locale]/(routes)/player/[id]/result-score';
import Medal from '@/app/[locale]/(routes)/tournaments/[id]/dashboard/medal';
import { getTournamentState } from '@/app/[locale]/(routes)/player/[id]/tournament-state';
import {
  usePlayerResultRows,
  type PlayerResultRow,
} from '@/app/[locale]/(routes)/player/[id]/use-player-results-rows';
import Empty from '@/components/empty';
import { usePlayerStats } from '@/components/hooks/query-hooks/use-player-stats';
import { useMediaQuery } from '@/components/providers/media-query-provider';
import SkeletonList from '@/components/skeleton-list';
import {
  TournamentMonths,
  TournamentRow,
} from '@/components/tournament-months';
import type { RatingPoint } from '@/lib/rating-chart';
import { cn } from '@/lib/utils';
import { useTranslations } from 'next-intl';
import { FC, RefObject, useEffect, useRef } from 'react';

/** every tournament the player entered, as on the club page, each with how it went for them */
const TournamentResults: FC<{
  playerId: string;
  points: RatingPoint[];
  highlight: Highlight;
  setHighlight: SetHighlight;
  chartRef: RefObject<HTMLDivElement | null>;
}> = ({ playerId, points, highlight, setHighlight, chartRef }) => {
  const t = useTranslations('Player.Page');
  const panelRef = useRef<HTMLElement>(null);
  const isColumnLayout = useMediaQuery('(min-width: 1024px)', false);
  const { data: stats } = usePlayerStats(playerId);
  const { rows, isPending, hasNextPage, isFetchingNextPage, fetchNextPage } =
    usePlayerResultRows(playerId, points);

  // a tournament picked elsewhere is brought into view. on a phone the page is
  // the scroller and the chart follows it instead, so nothing moves there
  useEffect(() => {
    if (!highlight?.tournamentId || highlight.source === 'list') return;
    if (!isColumnLayout) return;
    panelRef.current
      ?.querySelector(`[data-tournament="${highlight.tournamentId}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [highlight, isColumnLayout]);

  // on a phone nothing hovers: the row passing under the pinned chart is the one highlighted
  useEffect(() => {
    const panel = panelRef.current;
    if (isColumnLayout || !panel) return;
    let frame = 0;
    const follow = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const chartBottom =
          chartRef.current?.getBoundingClientRect().bottom ?? 0;
        const monthHeading = [
          ...panel.querySelectorAll<HTMLElement>('h3'),
        ].findLast(
          (heading) => heading.getBoundingClientRect().top <= chartBottom + 1,
        );
        const pinnedBottom = Math.max(
          chartBottom,
          monthHeading?.getBoundingClientRect().bottom ?? 0,
        );
        const { tournament: tournamentId, point } =
          (panel.getBoundingClientRect().top < pinnedBottom
            ? [
                ...panel.querySelectorAll<HTMLElement>('[data-tournament]'),
              ].find((row) => row.getBoundingClientRect().bottom > pinnedBottom)
            : undefined
          )?.dataset ?? {};
        setHighlight((current) => {
          if (current?.source === 'chart') return current;
          if (!tournamentId) return null;
          if (
            current?.source === 'list' &&
            current.tournamentId === tournamentId
          ) {
            return current;
          }
          return {
            tournamentId,
            pointIndex: point === undefined ? null : Number(point),
            source: 'list',
          };
        });
      });
    };
    window.addEventListener('scroll', follow, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', follow, { capture: true });
    };
  }, [isColumnLayout, setHighlight, chartRef]);

  return (
    <Section
      ref={panelRef}
      title={
        <>
          {t('tournaments')}
          <Count value={stats?.tournamentsPlayed} />
        </>
      }
      className="gap-0 lg:min-h-0 lg:flex-1"
    >
      <PanelScroller
        hasNextPage={hasNextPage}
        isFetchingNextPage={isFetchingNextPage}
        fetchNextPage={fetchNextPage}
        skeleton={<SkeletonList length={3} className="mt-2 h-16" />}
      >
        {isPending ? (
          <SkeletonList length={5} className="h-16" />
        ) : (
          !rows.length && <Empty>{t('noTournaments')}</Empty>
        )}
        <TournamentMonths
          items={rows}
          getDate={({ tournament }) => tournament.date}
        >
          {(row) => (
            <ResultRow
              key={row.tournament.id}
              row={row}
              point={points[row.pointIndex ?? -1]}
              isHighlighted={
                highlight?.tournamentId === row.tournament.id &&
                highlight.source !== 'list'
              }
              setHighlight={setHighlight}
            />
          )}
        </TournamentMonths>
      </PanelScroller>
    </Section>
  );
};

/** the club page's tournament row, led by how it went for the player. it highlights its tournament, and one that published no rating point leaves the chart at rest */
const ResultRow: FC<{
  row: PlayerResultRow;
  point?: RatingPoint;
  isHighlighted: boolean;
  setHighlight: SetHighlight;
}> = ({ row, point, isHighlighted, setHighlight }) => {
  const t = useTranslations('Player.Page');
  const { tournament, pointIndex, unit, unitsCount } = row;
  const state = getTournamentState(tournament);
  const place = state === 'finished' ? unit.place : null;

  return (
    <TournamentRow
      tournament={tournament}
      result={{
        place: place !== null && (
          <span
            className={cn(
              'whitespace-nowrap tabular-nums',
              place <= 3
                ? 'text-foreground font-medium'
                : 'text-muted-foreground',
            )}
          >
            {place <= 3 && (
              <Medal
                place={place}
                aria-hidden
                className="mr-1.5 inline-block size-2.5"
              />
            )}
            {t('place', { place, count: unitsCount })}
          </span>
        ),
        score: state !== 'upcoming' && (
          <>
            <ResultScore {...unit} />
            {point?.delta != null && <RatingDelta value={point.delta} />}
          </>
        ),
      }}
      data-tournament={tournament.id}
      data-point={pointIndex ?? undefined}
      {...highlightOn(row, 'list', setHighlight)}
      className={cn(
        'scroll-mt-8',
        isHighlighted && 'bg-muted/50 transition-none',
      )}
    />
  );
};

export default TournamentResults;
