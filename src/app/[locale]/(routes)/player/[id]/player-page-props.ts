import type { ClubModel } from '@/server/zod/clubs';
import type { StatusInClub } from '@/server/zod/enums';
import type { PlayerModel } from '@/server/zod/players';
import type { ReactNode } from 'react';

export type PlayerPageDesignProps = {
  player: PlayerModel;
  club: Pick<ClubModel, 'id' | 'name'>;
  /** the viewer's status in the club; anyone with one may edit the player */
  status: StatusInClub | null;
  /** claim and link buttons the viewer is allowed to use */
  actions: ReactNode;
};
