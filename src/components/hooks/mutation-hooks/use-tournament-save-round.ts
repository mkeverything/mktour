import { useTournamentCache } from '@/components/hooks/mutation-hooks/tournament-cache';
import { useTRPC } from '@/components/trpc/client';
import { getAppErrorMessage } from '@/lib/errors';
import { gameSchema } from '@/server/zod/tournaments';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import posthog from 'posthog-js';
import { Dispatch, SetStateAction } from 'react';
import { toast } from 'sonner';

export default function useSaveRound(
  tournamentId: string,
  props: SaveRoundMutationProps,
) {
  const tErrors = useTranslations('Errors');
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { settle } = useTournamentCache(tournamentId);

  return useMutation(
    trpc.tournament.saveRound.mutationOptions({
      onMutate: ({ tournamentId, roundNumber, newGames }) => {
        if (props.isTournamentGoing) {
          props.setRoundInView(roundNumber);
        }
        queryClient.cancelQueries({
          queryKey: trpc.tournament.roundGames.queryKey({
            tournamentId,
            roundNumber,
          }),
        });
        if (props.isTournamentGoing) {
          queryClient.setQueryData(
            trpc.tournament.info.queryKey({ tournamentId }),
            (cache) => {
              if (!cache) return cache;
              cache.tournament.ongoingRound = roundNumber;
              return cache;
            },
          );
        }
        const optimisticGames = gameSchema.array().safeParse(newGames);
        if (optimisticGames.success) {
          queryClient.setQueryData(
            trpc.tournament.roundGames.queryKey({ tournamentId, roundNumber }),
            optimisticGames.data,
          );
        }
      },
      onSuccess: (canonicalGames, { roundNumber, tournamentId, newGames }) => {
        posthog.capture('round_saved', {
          tournament_id: tournamentId,
          round_number: roundNumber,
          projection_matched:
            canonicalGames.length === newGames.length &&
            canonicalGames.every((game) =>
              newGames.some(
                (newGame) =>
                  newGame.gameNumber === game.gameNumber &&
                  newGame.whiteUnitId === game.whiteUnitId &&
                  newGame.blackUnitId === game.blackUnitId,
              ),
            ),
        });
        queryClient.setQueryData(
          trpc.tournament.roundGames.queryKey({ tournamentId, roundNumber }),
          canonicalGames,
        );
      },
      onSettled: () => settle('saveRound'),
      onError: (error, { tournamentId, roundNumber }) => {
        console.error(error);
        posthog.capture('round_save_failed', {
          tournament_id: tournamentId,
          round_number: roundNumber,
          error: getAppErrorMessage(error),
        });
        if (props.isTournamentGoing) {
          props.setRoundInView(roundNumber - 1);
        }
        queryClient.setQueryData(
          trpc.tournament.info.queryKey({ tournamentId }),
          (cache) => {
            if (!cache) return cache;
            cache.tournament.ongoingRound = roundNumber - 1;
            return cache;
          },
        );
        queryClient.removeQueries({
          queryKey: trpc.tournament.roundGames.queryKey({
            tournamentId,
            roundNumber,
          }),
        });
        toast.error(tErrors(getAppErrorMessage(error)));
      },
    }),
  );
}
type SaveRoundMutationProps =
  | {
      isTournamentGoing: true;
      setRoundInView: Dispatch<SetStateAction<number>>;
    }
  | {
      isTournamentGoing: false;
    };
