'use client';

import EditButton from '@/app/[locale]/(routes)/player/[id]/edit-button';
import type { Highlight } from '@/app/[locale]/(routes)/player/[id]/ledger/highlight';
import Medals from '@/app/[locale]/(routes)/player/[id]/ledger/medals';
import { Opponents } from '@/app/[locale]/(routes)/player/[id]/ledger/opponents';
import { BestPerformance } from '@/app/[locale]/(routes)/player/[id]/ledger/performance';
import RatingHistory from '@/app/[locale]/(routes)/player/[id]/ledger/rating-history';
import {
  CareerRecord,
  VsYou,
} from '@/app/[locale]/(routes)/player/[id]/ledger/records';
import TournamentResults from '@/app/[locale]/(routes)/player/[id]/ledger/tournament-results';
import type { PlayerPageDesignProps } from '@/app/[locale]/(routes)/player/[id]/player-page-props';
import PlayingNow from '@/app/[locale]/(routes)/player/[id]/playing-now';
import { RecordBar } from '@/app/[locale]/(routes)/player/[id]/record-summary';
import ProvisionalMark from '@/app/[locale]/(routes)/player/[id]/provisional-mark';
import RatingDelta from '@/app/[locale]/(routes)/player/[id]/rating-delta';
import { getTournamentState } from '@/app/[locale]/(routes)/player/[id]/tournament-state';
import { usePlayerRating } from '@/app/[locale]/(routes)/player/[id]/use-player-rating';
import { usePlayerResultRows } from '@/app/[locale]/(routes)/player/[id]/use-player-results-rows';
import { turboPascal } from '@/app/fonts';
import { useClubStats } from '@/components/hooks/query-hooks/use-club-stats';
import { usePlayerStats } from '@/components/hooks/query-hooks/use-player-stats';
import { useMediaQuery } from '@/components/providers/media-query-provider';
import SidebarLayout from '@/components/sidebar-layout';
import type { RatingPoint } from '@/lib/rating-chart';
import { cn } from '@/lib/utils';
import type { PlayerModel } from '@/server/zod/players';
import { ChevronDown, Home } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { FC, PropsWithChildren, useId, useRef, useState } from 'react';

/**
 * laid out like the club page, a column for each question: who the player is,
 * how they got here, and what their games add up to. the chart, the list and
 * the best performance show the same tournaments, so pointing at one marks it in the others
 */
const Ledger: FC<PlayerPageDesignProps> = ({
  player,
  club,
  status,
  actions,
}) => {
  const { points, latest } = usePlayerRating(player.id);
  const t = useTranslations('Player.Page');
  const { rows, isPending } = usePlayerResultRows(player.id, points);
  const { data: stats } = usePlayerStats(player.id);
  const { data: clubStats } = useClubStats(player.clubId);
  const [highlight, setHighlight] = useState<Highlight>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const hasStats = Boolean(stats?.gamesPlayed);
  const isNew = !isPending && !rows.length && points.length < 2;
  const liveTournament = rows.find(
    ({ tournament }) => getTournamentState(tournament) === 'live',
  )?.tournament;

  return (
    <SidebarLayout
      sidebar={
        <div className="flex flex-col gap-4 lg:min-h-full lg:gap-6">
          <Identity
            player={player}
            club={club}
            status={status}
            actions={actions}
            latest={latest}
          />
          <div className="flex flex-col gap-3 max-lg:contents lg:sticky lg:bottom-0 lg:order-last lg:mt-auto">
            <PlayingNow tournament={liveTournament} />
            {status && (
              <EditButton
                player={{ playerId: player.id, ...player }}
                status={status}
                isWide
                className="w-full max-lg:hidden"
              />
            )}
          </div>
          <Medals rows={rows} />
          <VsYou player={player} />
        </div>
      }
    >
      {isNew ? (
        <NothingYet />
      ) : (
        <div
          className={cn(
            'flex flex-col gap-6 max-lg:pt-2 lg:min-h-0 lg:gap-8',
            hasStats &&
              'lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:grid-rows-[minmax(0,1fr)] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_18rem] xl:gap-8 2xl:grid-cols-[minmax(0,1fr)_20rem]',
          )}
        >
          {/* the endless list goes last on a phone, under its chart pinned to the top. the two are one series, so they sit closer than sections do */}
          <div
            className={cn(
              'flex min-w-0 flex-col gap-4 max-lg:order-last lg:min-h-0 lg:flex-1 lg:[--list-sticky-top:-1px]',
              points.length < 2
                ? '[--list-sticky-top:calc(var(--spacing-mk-navbar-total-height)-1px)]'
                : '[--list-sticky-top:calc(var(--spacing-mk-navbar-total-height)+11.5rem)]',
            )}
          >
            <RatingHistory
              ref={chartRef}
              points={points}
              highlight={highlight}
              setHighlight={setHighlight}
            />
            <TournamentResults
              playerId={player.id}
              points={points}
              highlight={highlight}
              setHighlight={setHighlight}
              chartRef={chartRef}
            />
          </div>
          {hasStats && (
            <Stats playerId={player.id}>
              <CareerRecord playerId={player.id} />
              <BestPerformance
                player={player}
                rows={rows}
                points={points}
                setHighlight={setHighlight}
              />
              {(clubStats?.playersCount ?? 0) > 1 && (
                <Opponents player={player} />
              )}
              <p className="text-muted-foreground/60 text-2xs leading-none">
                {t('mock')}
              </p>
            </Stats>
          )}
        </div>
      )}
    </SidebarLayout>
  );
};

const Stats: FC<PropsWithChildren<{ playerId: string }>> = ({
  playerId,
  children,
}) => {
  const t = useTranslations('Player.Page');
  const { data: stats } = usePlayerStats(playerId);
  const isColumnLayout = useMediaQuery('(min-width: 1024px)', false);
  const [isOpen, setIsOpen] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLHeadingElement>(null);
  const panelId = useId();

  const toggle = () => {
    setIsOpen(!isOpen);
    const bar = barRef.current;
    if (!isOpen || !bar) return;
    const stickyTop = parseFloat(getComputedStyle(bar).top) || 0;
    if ((sectionRef.current?.getBoundingClientRect().top ?? 0) < stickyTop)
      sectionRef.current?.scrollIntoView({ block: 'start' });
  };

  return (
    <section
      ref={sectionRef}
      className="scroll-mt-mk-navbar-total-height flex min-w-0 flex-col lg:min-h-0 lg:gap-3"
    >
      <h2 className="hidden h-9 shrink-0 items-center gap-1.5 text-sm font-medium lg:flex">
        {t('stats')}
      </h2>
      <h2
        ref={barRef}
        className={cn(
          'bg-background/80 [@media(prefers-contrast:more)]:bg-background [@media(prefers-reduced-transparency:reduce)]:bg-background -mx-mk-2 px-mk-2 top-mk-navbar-total-height sticky z-20 border-y backdrop-blur-xl backdrop-saturate-150 lg:hidden [@media(prefers-contrast:more)]:[backdrop-filter:none] [@media(prefers-reduced-transparency:reduce)]:[backdrop-filter:none]',
          isOpen && 'border-t-transparent',
        )}
      >
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={toggle}
          className="focus-visible:ring-ring/50 flex h-10 w-full items-center gap-3 rounded-sm text-sm font-medium outline-none focus-visible:ring-[3px]"
        >
          <span className="flex-1 text-left">{t('stats')}</span>
          {stats && (
            <span
              aria-hidden
              className={cn(
                'flex items-center gap-2 transition-opacity duration-200 ease-out motion-reduce:transition-none',
                isOpen && 'opacity-0',
              )}
            >
              <RecordBar
                wins={stats.gamesWon}
                draws={stats.gamesDrawn}
                losses={stats.gamesLost}
                className="h-1.5 w-16"
                isCompact
              />
              <span className="text-muted-foreground text-xs font-normal tabular-nums">
                {stats.gamesPlayed}
              </span>
            </span>
          )}
          <ChevronDown
            aria-hidden
            className={cn(
              'text-muted-foreground size-4 transition-transform duration-200 ease-out motion-reduce:transition-none',
              isOpen && 'rotate-180',
            )}
          />
        </button>
      </h2>
      <div
        id={panelId}
        inert={!isOpen && !isColumnLayout}
        className={cn(
          'motion-reduce:transition-none max-lg:grid max-lg:transition-[grid-template-rows] max-lg:duration-200 max-lg:ease-out lg:contents',
          isOpen ? 'max-lg:grid-rows-[1fr]' : 'max-lg:grid-rows-[0fr]',
        )}
      >
        {/* -mx-1.5/px-1.5 gives focus rings 6px inside the clip without shifting the column */}
        <div className="lg:small-scrollbar relative -mx-1.5 min-h-0 px-1.5 max-lg:overflow-hidden lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
          <div className="flex flex-col gap-6 max-lg:pt-4">{children}</div>
        </div>
      </div>
    </section>
  );
};

// a player who has entered nothing has one thing to say, so it is said once, where the eye lands
const NothingYet: FC = () => {
  const t = useTranslations('Player.Page');
  return (
    <div className="flex flex-col items-center justify-center gap-1 px-4 py-16 text-center text-sm">
      <h2 className="font-medium">{t('noTournaments')}</h2>
      <p className="text-muted-foreground max-w-xs text-balance">
        {t('noTournamentsHint')}
      </p>
    </div>
  );
};

const Identity: FC<PlayerPageDesignProps & { latest?: RatingPoint }> = ({
  player,
  club,
  status,
  actions,
  latest,
}) => (
  <div className="flex flex-col gap-4 lg:gap-6">
    <ClubLink club={club} />
    {/* claiming the player is a claim on the name, so it sits under it */}
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <h1
            className={cn(
              turboPascal.className,
              'min-w-0 text-2xl leading-tight text-balance break-words md:text-3xl',
            )}
          >
            {player.nickname}
          </h1>
          {status && (
            <EditButton
              player={{ playerId: player.id, ...player }}
              status={status}
              className="shrink-0 lg:hidden"
            />
          )}
        </div>
        {player.realname && (
          <span className="text-muted-foreground text-sm">
            {player.realname}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-2 empty:hidden">{actions}</div>
    </div>
    <Standing player={player} latest={latest} />
  </div>
);

const ClubLink: FC<Pick<PlayerPageDesignProps, 'club'>> = ({ club }) => (
  <div className="border-b pt-1 pb-3">
    <Link
      href={`/clubs/${club.id}`}
      className="focus-visible:ring-ring/50 -mx-1 flex items-center gap-2 rounded-sm px-1 py-1 text-balance outline-none *:transition-opacity hover:*:opacity-70 focus-visible:ring-[3px] active:*:opacity-50 active:*:transition-none"
    >
      <Home aria-hidden className="text-muted-foreground size-4 shrink-0" />
      <span className="line-clamp-2 min-w-0 text-sm font-medium break-words">
        {club.name}
      </span>
    </Link>
  </div>
);

// the rating is the one big figure; the club rank is a quiet line under it
const Standing: FC<{ player: PlayerModel; latest?: RatingPoint }> = ({
  player,
  latest,
}) => {
  const t = useTranslations('Player');
  const { data: stats } = usePlayerStats(player.id);
  const { data: clubStats } = useClubStats(player.clubId);

  return (
    <dl className="flex flex-col gap-1.5">
      <dt className="text-muted-foreground text-xs">{t('rating')}</dt>
      <dd className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
        <span className="text-3xl leading-none font-semibold tracking-tight">
          {player.rating}
          {!player.isEstablished && <ProvisionalMark />}
        </span>
        {latest?.delta != null && (
          <RatingDelta value={latest.delta} className="text-sm" />
        )}
      </dd>
      {stats?.ratingRank && clubStats && (
        <dd className="text-muted-foreground text-xs tabular-nums">
          {t('Page.clubRank', {
            rank: stats.ratingRank,
            count: clubStats.playersCount,
          })}
        </dd>
      )}
    </dl>
  );
};

export default Ledger;
