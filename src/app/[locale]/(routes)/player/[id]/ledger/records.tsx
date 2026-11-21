import { Count } from '@/app/[locale]/(routes)/clubs/[id]/club-panel';
import Section, {
  SidebarBlock,
} from '@/app/[locale]/(routes)/player/[id]/ledger/section';
import RecordSummary from '@/app/[locale]/(routes)/player/[id]/record-summary';
import {
  usePlayerAuthStats,
  usePlayerStats,
} from '@/components/hooks/query-hooks/use-player-stats';
import { cn } from '@/lib/utils';
import type { PlayerModel } from '@/server/zod/players';
import { useTranslations } from 'next-intl';
import { FC } from 'react';

const hash = (text: string) =>
  [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 9973, 7);

/** mock: deterministic white/black split summing exactly to the player's real record */
function splitByColour(
  playerId: string,
  wins: number,
  draws: number,
  losses: number,
) {
  const jitter = ((hash(playerId) % 9) - 4) * 0.01;
  const whiteWins = Math.min(
    wins,
    Math.max(0, Math.round(wins * (0.54 + jitter))),
  );
  const whiteDraws = Math.min(draws, Math.max(0, Math.round(draws * 0.5)));
  const whiteLosses = Math.min(
    losses,
    Math.max(0, Math.round(losses * (0.46 - jitter))),
  );
  return {
    white: { wins: whiteWins, draws: whiteDraws, losses: whiteLosses },
    black: {
      wins: wins - whiteWins,
      draws: draws - whiteDraws,
      losses: losses - whiteLosses,
    },
  };
}

export const ByColour: FC<{ playerId: string }> = ({ playerId }) => {
  const t = useTranslations('Player.Page');
  const { data: stats } = usePlayerStats(playerId);
  if (!stats?.gamesPlayed) return null;

  const { white, black } = splitByColour(
    playerId,
    stats.gamesWon,
    stats.gamesDrawn,
    stats.gamesLost,
  );
  const sides = [
    {
      key: 'white',
      label: t('white'),
      record: white,
      swatch: 'bg-white border border-foreground/30 dark:border-transparent',
    },
    {
      key: 'black',
      label: t('black'),
      record: black,
      swatch:
        'bg-neutral-900 border border-transparent dark:border-foreground/30',
    },
  ];

  return (
    <Section
      isMock
      title={
        <>
          {t('byColour')}
          <Count value={stats.gamesPlayed} />
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        {sides.map(({ key, label, record, swatch }) => (
          <div key={key} className="flex flex-col gap-1.5">
            <div className="text-muted-foreground flex items-center gap-1.5 text-xs">
              <span
                aria-hidden
                className={cn('size-2 shrink-0 rounded-full', swatch)}
              />
              <span>{label}</span>
              <Count value={record.wins + record.draws + record.losses} />
            </div>
            <RecordSummary {...record} />
          </div>
        ))}
      </div>
    </Section>
  );
};

export const VsYou: FC<{ player: PlayerModel }> = ({ player }) => {
  const t = useTranslations('Player.Page');
  const { data: score } = usePlayerAuthStats(player.id);
  if (!score) return null;
  const record = {
    wins: score.userWins,
    draws: score.draws,
    losses: score.playerWins,
  };

  return (
    <SidebarBlock
      title={
        <>
          <span className="min-w-0 truncate">
            {t('vsYou', { player: player.nickname })}
          </span>
          <Count value={record.wins + record.draws + record.losses} />
        </>
      }
    >
      <RecordSummary {...record} />
    </SidebarBlock>
  );
};
