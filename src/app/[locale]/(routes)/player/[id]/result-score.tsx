import { cn } from '@/lib/utils';
import type { PlayerResultModel } from '@/server/zod/players';
import { useTranslations } from 'next-intl';
import { FC } from 'react';

/** wins, draws and losses the way crosstables write them: +6 =0 −1 */
const ResultScore: FC<
  Pick<PlayerResultModel['unit'], 'wins' | 'draws' | 'losses'> & {
    className?: string;
  }
> = ({ wins, draws, losses, className }) => {
  const t = useTranslations('Player.Page');
  return (
    <span
      aria-label={`${wins} ${t('won')}, ${draws} ${t('drawn')}, ${losses} ${t('lost')}`}
      className={cn('whitespace-nowrap tabular-nums', className)}
    >
      <span aria-hidden>
        +{wins} ={draws} −{losses}
      </span>
    </span>
  );
};

export default ResultScore;
