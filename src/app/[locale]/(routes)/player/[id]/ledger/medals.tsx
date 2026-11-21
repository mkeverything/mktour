import { Count } from '@/app/[locale]/(routes)/clubs/[id]/club-panel';
import { SidebarBlock } from '@/app/[locale]/(routes)/player/[id]/ledger/section';
import { getTournamentState } from '@/app/[locale]/(routes)/player/[id]/tournament-state';
import type { PlayerResultRow } from '@/app/[locale]/(routes)/player/[id]/use-player-results-rows';
import Medal from '@/app/[locale]/(routes)/tournaments/[id]/dashboard/medal';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useFormatDate } from '@/components/hooks/use-format-date';
import { useTournamentTitle } from '@/components/hooks/use-tournament-fallback-title';
import { Portal as TooltipPortal } from '@radix-ui/react-tooltip';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { FC } from 'react';

const PODIUM_PLACES = [1, 2, 3];

/** every medal won, golds first, each one naming its tournament on hover */
const Medals: FC<{ rows: PlayerResultRow[] }> = ({ rows }) => {
  const t = useTranslations('Player.Page');
  const getTitle = useTournamentTitle();
  const formatDate = useFormatDate();
  const medals = rows
    .flatMap((row) => {
      const { place } = row.unit;
      return getTournamentState(row.tournament) === 'finished' &&
        place !== null &&
        PODIUM_PLACES.includes(place)
        ? [{ row, place }]
        : [];
    })
    .sort((a, b) => a.place - b.place);
  if (!medals.length) return null;

  return (
    <SidebarBlock
      title={
        <>
          {t('medals')}
          <Count value={medals.length} />
        </>
      }
    >
      <TooltipProvider delayDuration={300} disableHoverableContent>
        <div className="-mt-1.5 flex w-fit max-w-full flex-wrap gap-1 py-1.5">
          {medals.map(({ row, place }) => (
            <Tooltip key={row.tournament.id}>
              <TooltipTrigger asChild>
                <Link
                  href={`/tournaments/${row.tournament.id}`}
                  aria-label={getTitle(row.tournament)}
                  className="focus-visible:ring-ring/50 inline-flex rounded-full transition-transform duration-150 ease-out outline-none hover:scale-115 focus-visible:ring-[3px] active:scale-95 active:transition-none motion-reduce:transition-none"
                >
                  <Medal place={place} className="size-3.5" />
                </Link>
              </TooltipTrigger>
              <TooltipPortal>
                <TooltipContent
                  sideOffset={6}
                  collisionPadding={8}
                  className="max-w-56 px-2.5 py-1 text-xs text-balance"
                >
                  {getTitle(row.tournament)}
                  {row.tournament.title && (
                    <span className="text-muted-foreground block">
                      {formatDate(row.tournament.date, 'short')}
                    </span>
                  )}
                </TooltipContent>
              </TooltipPortal>
            </Tooltip>
          ))}
        </div>
      </TooltipProvider>
    </SidebarBlock>
  );
};

export default Medals;
