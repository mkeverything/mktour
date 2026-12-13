'use client';

import { ClaimActionButton } from '@/app/[locale]/(routes)/player/[id]/claim-button';
import useAffiliationAuthMutation from '@/components/hooks/mutation-hooks/use-affiliation-auth';
import { LoadingSpinner } from '@/components/ui-custom/loading-spinner';
import { PlayerModel } from '@/server/zod/players';
import { UserRoundCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { FC } from 'react';

export const AffiliateButton: FC<{ player: PlayerModel }> = ({ player }) => {
  const { mutate, isPending } = useAffiliationAuthMutation();
  const router = useRouter();
  return (
    <ClaimActionButton
      icon={isPending ? LoadingSpinner : UserRoundCheck}
      messageId="Player.claim"
      disabled={isPending}
      onClick={() =>
        mutate(
          { clubId: player.clubId, playerId: player.id },
          {
            onSuccess: () => {
              router.refresh();
            },
          },
        )
      }
    />
  );
};
