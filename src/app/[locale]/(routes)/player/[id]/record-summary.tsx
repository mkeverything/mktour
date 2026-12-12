import { cn } from '@/lib/utils';
import { useFormatter, useTranslations } from 'next-intl';
import { FC } from 'react';

const OUTCOME_COLOURS = [
  'bg-stone-300 dark:bg-stone-100',
  'bg-stone-500',
  'bg-stone-900 dark:bg-stone-800',
];

type Outcomes = { wins: number; draws: number; losses: number };

/** a win-draw-loss record as one bar in the colours of the pieces */
export const RecordBar: FC<
  Outcomes & { className?: string; isCompact?: boolean }
> = ({ wins, draws, losses, className, isCompact }) => {
  const counts = [wins, draws, losses];
  const total = wins + draws + losses;

  return (
    <div aria-hidden className={cn('flex h-2 gap-0.5', className)}>
      {total ? (
        counts.map(
          (count, index) =>
            count > 0 && (
              // a share never gets narrower than a dot, so a rare outcome stays visible
              <span
                key={OUTCOME_COLOURS[index]}
                className={cn(
                  'basis-0 rounded-full transition-[flex-grow] duration-300 ease-out motion-reduce:transition-none',
                  isCompact ? 'min-w-1' : 'min-w-2',
                  OUTCOME_COLOURS[index],
                )}
                style={{ flexGrow: count / total }}
              />
            ),
        )
      ) : (
        <span className="bg-muted flex-1 rounded-full" />
      )}
    </div>
  );
};

/** rounds the running total rather than each share, so the percents add up to 100 */
function toWholePercents(counts: number[]) {
  const total = counts.reduce((sum, count) => sum + count, 0);
  let counted = 0;
  let rounded = 0;
  return counts.map((count) => {
    counted += count;
    const previous = rounded;
    rounded = Math.round((counted / total) * 100);
    return rounded - previous;
  });
}

/** the record's bar with each outcome's count and share under it */
const RecordSummary: FC<Outcomes> = (record) => {
  const t = useTranslations('Player.Page');
  const format = useFormatter();
  const total = record.wins + record.draws + record.losses;
  const parts: [string, number, string][] = [
    [t('won'), record.wins, OUTCOME_COLOURS[0]],
    [t('drawn'), record.draws, OUTCOME_COLOURS[1]],
    [t('lost'), record.losses, OUTCOME_COLOURS[2]],
  ];
  const percents = toWholePercents([record.wins, record.draws, record.losses]);

  return (
    <div className="flex flex-col gap-2.5 tabular-nums">
      <RecordBar {...record} />
      <dl className="grid grid-cols-3 gap-2">
        {parts.map(([name, count, colour], index) => (
          <div
            key={name}
            className={cn(
              'flex min-w-0 flex-col-reverse gap-0.5',
              !count && 'opacity-40',
            )}
          >
            <dt className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs">
              <span
                aria-hidden
                className={cn('size-2 shrink-0 rounded-full', colour)}
              />
              <span className="truncate">{name}</span>
            </dt>
            <dd className="flex flex-wrap items-baseline gap-x-1">
              <span className="text-sm font-medium">{count}</span>
              {total > 0 && (
                <span className="text-muted-foreground text-xs">
                  {format.number(percents[index] / 100, { style: 'percent' })}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
};

export default RecordSummary;
