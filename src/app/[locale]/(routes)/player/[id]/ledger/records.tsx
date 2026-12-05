import { Count } from '@/app/[locale]/(routes)/clubs/[id]/club-panel';
import { SidebarBlock } from '@/app/[locale]/(routes)/player/[id]/ledger/section';
import SegmentedToggle from '@/app/[locale]/(routes)/player/[id]/ledger/segmented-toggle';
import RecordSummary from '@/app/[locale]/(routes)/player/[id]/record-summary';
import {
  usePlayerAuthStats,
  usePlayerStats,
} from '@/components/hooks/query-hooks/use-player-stats';
import type { PlayerModel } from '@/server/zod/players';
import { useTranslations } from 'next-intl';
import { FC, useState } from 'react';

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

type Side = 'all' | 'white' | 'black';

const SIDES: Side[] = ['all', 'white', 'black'];

/** the career record as one bar, narrowed to either colour by a toggle over it */
export const CareerRecord: FC<{ playerId: string }> = ({ playerId }) => {
  const t = useTranslations('Player.Page');
  const { data: stats } = usePlayerStats(playerId);
  const [side, setSide] = useState<Side>('all');
  if (!stats?.gamesPlayed) return null;

  const records = {
    all: {
      wins: stats.gamesWon,
      draws: stats.gamesDrawn,
      losses: stats.gamesLost,
    },
    ...splitByColour(
      playerId,
      stats.gamesWon,
      stats.gamesDrawn,
      stats.gamesLost,
    ),
  };
  const record = records[side];

  return (
    <SidebarBlock
      title={
        <>
          {t('record')}
          <Count value={record.wins + record.draws + record.losses} />
        </>
      }
    >
      <SegmentedToggle
        options={SIDES.map((option) => ({
          value: option,
          label: t(option === 'all' ? 'allColours' : option),
        }))}
        value={side}
        onChange={setSide}
        className="w-full"
      />
      <RecordSummary {...record} />
    </SidebarBlock>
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
        <span className="min-w-0 truncate">
          {t('vsYou', { player: player.nickname })}
        </span>
      }
    >
      <RecordSummary {...record} />
    </SidebarBlock>
  );
};
