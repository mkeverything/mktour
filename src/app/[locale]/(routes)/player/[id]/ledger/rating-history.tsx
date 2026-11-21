import type {
  Highlight,
  SetHighlight,
} from '@/app/[locale]/(routes)/player/[id]/ledger/highlight';
import Section from '@/app/[locale]/(routes)/player/[id]/ledger/section';
import ProvisionalMark from '@/app/[locale]/(routes)/player/[id]/provisional-mark';
import RatingDelta from '@/app/[locale]/(routes)/player/[id]/rating-delta';
import { useRatingPointLabel } from '@/app/[locale]/(routes)/player/[id]/use-rating-point-label';
import { useMediaQuery } from '@/components/providers/media-query-provider';
import RatingChart from '@/components/rating-chart';
import type { RatingPoint } from '@/lib/rating-chart';
import { cn } from '@/lib/utils';
import * as m from 'framer-motion/m';
import { useTranslations } from 'next-intl';
import { FC, RefObject, useEffect, useState } from 'react';

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const RANGE_SPRING = {
  type: 'spring' as const,
  bounce: 0,
  visualDuration: 0.25,
};

/** the chart over the tournaments it charts, with a readout of the point in focus. on a phone it pins over them */
const RatingHistory: FC<{
  ref: RefObject<HTMLDivElement | null>;
  points: RatingPoint[];
  highlight: Highlight;
  setHighlight: SetHighlight;
}> = ({ ref, points, highlight, setHighlight }) => {
  const t = useTranslations('Player');
  const getLabel = useRatingPointLabel();
  const isColumnLayout = useMediaQuery('(min-width: 1024px)', false);
  const [range, setRange] = useState<'year' | 'all'>('all');
  const [isPinned, setIsPinned] = useState(false);

  // reveal the sticky divider only once the chart pins over scrolling content on mobile
  useEffect(() => {
    if (isColumnLayout || points.length < 2) return;
    let frame = 0;
    const check = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const el = ref.current;
        if (!el) return;
        const stickyTop = parseFloat(getComputedStyle(el).top) || 0;
        setIsPinned(el.getBoundingClientRect().top <= stickyTop + 1);
      });
    };
    check();
    window.addEventListener('scroll', check, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', check, { capture: true });
    };
  }, [isColumnLayout, points.length, ref]);

  const pointIndex = highlight?.pointIndex ?? null;
  const point = pointIndex === null ? null : points[pointIndex];

  if (points.length < 2)
    return (
      <Section title={t('Rating.history')}>
        <p className="text-muted-foreground text-sm text-balance">
          {t('Page.noRatedTournaments')}
        </p>
      </Section>
    );

  const isLongHistory =
    points[points.length - 1].publishedAt.getTime() -
      points[0].publishedAt.getTime() >
    YEAR_MS;

  return (
    // on desktop it keeps the list's scrollbar gutter, so the chart ends where the cards do;
    // -m-1.5/p-1.5 leaves 6px inside overflow-hidden so the chart's focus ring never clips
    <div
      ref={ref}
      className={cn(
        'bg-background/80 max-lg:[@media(prefers-contrast:more)]:bg-background max-lg:[@media(prefers-reduced-transparency:reduce)]:bg-background -mx-mk-2 px-mk-2 top-mk-navbar-total-height small-scrollbar sticky z-20 flex shrink-0 flex-col gap-1 border-b py-2 transition-colors max-lg:backdrop-blur-xl max-lg:backdrop-saturate-150 lg:static lg:-m-1.5 lg:[scrollbar-gutter:stable] lg:gap-2 lg:overflow-hidden lg:border-0 lg:bg-transparent lg:p-1.5 max-lg:[@media(prefers-contrast:more)]:[backdrop-filter:none] max-lg:[@media(prefers-reduced-transparency:reduce)]:[backdrop-filter:none]',
        isPinned && !isColumnLayout ? 'border-border' : 'border-transparent',
      )}
    >
      <div className="flex h-9 items-center justify-between gap-4 text-xs">
        <h2 className={cn('text-sm font-medium', point && 'sr-only')}>
          {t('Rating.history')}
        </h2>
        {point && (
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="text-sm font-semibold tabular-nums">
              {point.rating}
              {!point.isEstablished && <ProvisionalMark />}
            </span>
            {point.delta !== null && <RatingDelta value={point.delta} />}
            <span className="text-muted-foreground truncate">
              {getLabel(point)}
            </span>
          </span>
        )}
        {isLongHistory && (
          <div
            role="group"
            className="bg-muted relative grid shrink-0 grid-cols-2 rounded-lg p-0.5"
          >
            <m.span
              aria-hidden
              initial={false}
              animate={{ x: range === 'year' ? '0%' : '100%' }}
              transition={RANGE_SPRING}
              className="bg-background pointer-events-none absolute inset-y-0.5 left-0.5 w-[calc(50%-2px)] rounded-md shadow-xs"
            />
            {(['year', 'all'] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={range === option}
                onClick={() => setRange(option)}
                className={cn(
                  'focus-visible:ring-ring/50 relative z-10 rounded-md px-2.5 py-1 transition-[color,transform] duration-150 outline-none after:absolute after:inset-x-0 after:-inset-y-2 focus-visible:ring-[3px] focus-visible:ring-inset active:scale-[0.97] active:transition-none motion-reduce:transition-none',
                  range === option
                    ? 'text-foreground font-medium'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t(option === 'year' ? 'Page.rangeYear' : 'Page.rangeAll')}
              </button>
            ))}
          </div>
        )}
      </div>
      <RatingChart
        points={points}
        period={range === 'year' ? YEAR_MS : undefined}
        activeIndex={pointIndex}
        onActiveIndexChange={(index) =>
          setHighlight(
            index === null
              ? null
              : {
                  tournamentId: points[index].tournament?.id ?? null,
                  pointIndex: index,
                  source: 'chart',
                },
          )
        }
        label={t('Rating.history')}
        className="h-32 lg:h-[clamp(14rem,34svh,24rem)]"
      />
    </div>
  );
};

export default RatingHistory;
