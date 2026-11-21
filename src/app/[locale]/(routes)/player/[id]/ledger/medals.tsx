import { Count } from '@/app/[locale]/(routes)/clubs/[id]/club-panel';
import {
  highlightOn,
  type SetHighlight,
} from '@/app/[locale]/(routes)/player/[id]/ledger/highlight';
import Section from '@/app/[locale]/(routes)/player/[id]/ledger/section';
import { getTournamentState } from '@/app/[locale]/(routes)/player/[id]/tournament-state';
import type { PlayerResultRow } from '@/app/[locale]/(routes)/player/[id]/use-player-results-rows';
import Medal from '@/app/[locale]/(routes)/tournaments/[id]/dashboard/medal';
import { useTournamentTitle } from '@/components/hooks/use-tournament-fallback-title';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { FC } from 'react';

const PODIUM_PLACES = [1, 2, 3];

/** every medal won, golds first, each one standing for its tournament */
const Medals: FC<{
  rows: PlayerResultRow[];
  setHighlight: SetHighlight;
}> = ({ rows, setHighlight }) => {
  const t = useTranslations('Player.Page');
  const getTitle = useTournamentTitle();
  const medals = rows.flatMap((row) => {
    const { place } = row.unit;
    return getTournamentState(row.tournament) === 'finished' &&
      place !== null &&
      PODIUM_PLACES.includes(place)
      ? [{ row, place }]
      : [];
  });
  if (!medals.length) return null;

  return (
    <Section
      title={
        <>
          {t('medals')}
          <Count value={medals.length} />
        </>
      }
    >
      <div className="flex flex-wrap gap-x-3 gap-y-1.5">
        {PODIUM_PLACES.map((place) => (
          <div key={place} className="flex flex-wrap gap-1 empty:hidden">
            {medals
              .filter((medal) => medal.place === place)
              .map(({ row }) => (
                <Link
                  key={row.tournament.id}
                  href={`/tournaments/${row.tournament.id}`}
                  aria-label={getTitle(row.tournament)}
                  {...highlightOn(row, 'medals', setHighlight)}
                  className="focus-visible:ring-ring/50 rounded-full transition-transform outline-none hover:scale-125 focus-visible:ring-[3px] motion-reduce:transition-none"
                >
                  <Medal place={place} className="size-3.5" />
                </Link>
              ))}
          </div>
        ))}
      </div>
    </Section>
  );
};

export default Medals;
