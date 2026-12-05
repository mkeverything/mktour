import { SidebarBlock } from '@/app/[locale]/(routes)/player/[id]/ledger/section';
import ProvisionalMark from '@/app/[locale]/(routes)/player/[id]/provisional-mark';
import ResultScore from '@/app/[locale]/(routes)/player/[id]/result-score';
import { useMockOpponents } from '@/app/[locale]/(routes)/player/[id]/use-mock-opponents';
import { usePlayerStats } from '@/components/hooks/query-hooks/use-player-stats';
import { PlayerCell, PlayerTable } from '@/components/player-table';
import SkeletonList from '@/components/skeleton-list';
import {
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import type { ClubPlayerModel, PlayerModel } from '@/server/zod/players';
import { useTranslations } from 'next-intl';
import { FC, ReactNode } from 'react';

/** the players met most often and the strongest ones beaten */
export const Opponents: FC<{ player: PlayerModel }> = ({ player }) => {
  const t = useTranslations('Player');
  const { data: stats } = usePlayerStats(player.id);
  const { rivals, victories, isPending } = useMockOpponents(player);
  if (!stats?.gamesPlayed) return null;
  if (isPending) return <SkeletonList length={3} className="h-8" />;

  return (
    <>
      {rivals.length > 0 && (
        <SidebarBlock title={t('Page.mostPlayed')}>
          <OpponentTable
            rows={rivals}
            column={{
              head: t('Page.record'),
              cell: (rival) => (
                <ResultScore
                  {...rival}
                  className="text-muted-foreground text-xs"
                />
              ),
            }}
          />
        </SidebarBlock>
      )}
      {stats.gamesWon > 0 && victories.length > 0 && (
        <SidebarBlock title={t('Page.bestVictories')}>
          <OpponentTable
            rows={victories}
            column={{
              head: t('rating'),
              cell: ({ opponent }) => (
                <span
                  className={cn(
                    'font-medium',
                    !opponent.isRatingEstablished && 'text-muted-foreground',
                  )}
                >
                  {opponent.rating}
                  {!opponent.isRatingEstablished && <ProvisionalMark />}
                </span>
              ),
            }}
          />
        </SidebarBlock>
      )}
    </>
  );
};

/** opponents in the club page's table: the name first, then what the table is about */
const OpponentTable = <
  T extends { opponent: Pick<ClubPlayerModel, 'id' | 'nickname'> },
>({
  rows,
  column,
}: {
  rows: T[];
  column: { head: ReactNode; cell: (row: T) => ReactNode };
}) => {
  const t = useTranslations('Player');
  return (
    // its outer columns sit on the column's edges, under the block's heading
    <PlayerTable className="[&_tbody_tr:last-child_td]:border-b-0 [&_td:first-child_a]:pl-0 [&_td:last-child_a]:pr-0">
      <TableHeader className="sr-only">
        <TableRow>
          <TableHead>{t('nickname')}</TableHead>
          <TableHead>{column.head}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.opponent.id}>
            <PlayerCell
              playerId={row.opponent.id}
              isName
              className="w-full max-w-0"
            >
              <span className="block truncate">{row.opponent.nickname}</span>
            </PlayerCell>
            <PlayerCell
              playerId={row.opponent.id}
              className="text-right tabular-nums"
            >
              {column.cell(row)}
            </PlayerCell>
          </TableRow>
        ))}
      </TableBody>
    </PlayerTable>
  );
};
