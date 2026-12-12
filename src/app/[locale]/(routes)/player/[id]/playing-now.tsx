import { useTournamentTitle } from '@/components/hooks/use-tournament-fallback-title';
import { LiveRound } from '@/components/tournament-months';
import { cn } from '@/lib/utils';
import type { TournamentModel } from '@/server/zod/tournaments';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { FC } from 'react';

/** a way into the tournament the player is in right now, if there is one */
const PlayingNow: FC<{ tournament?: TournamentModel; className?: string }> = ({
  tournament,
  className,
}) => {
  const t = useTranslations('Player.Page');
  const getTitle = useTournamentTitle();
  if (!tournament) return null;

  return (
    <Link
      href={`/tournaments/${tournament.id}`}
      className={cn(
        'bg-card hover:bg-muted/50 focus-visible:ring-ring/50 active:bg-muted flex flex-col gap-0.5 rounded-xl border px-3 py-2.25 transition-colors outline-none focus-visible:ring-[3px] active:transition-none',
        className,
      )}
    >
      <span className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs">
        <span className="text-muted-foreground whitespace-nowrap">
          {t('playingNow')}
        </span>
        <LiveRound tournament={tournament} />
      </span>
      <span className="truncate text-sm font-medium">
        {getTitle(tournament)}
      </span>
    </Link>
  );
};

export default PlayingNow;
