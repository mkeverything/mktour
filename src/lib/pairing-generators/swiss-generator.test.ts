import { RoundProps } from '@/lib/pairing-generators/common-generator';
import { faker } from '@faker-js/faker';
import { describe, expect, test } from 'bun:test';

import {
  INITIAL_ONGOING_ROUND,
  fillRandomResult,
  generatePlayerModel,
  generateRandomDatabaseTournament,
  updatePlayerScores,
} from '@/lib/pairing-generators/common-generator.test';
import { generateWeightedSwissRound } from '@/lib/pairing-generators/swiss-generator';
import type { UnitModel } from '@/server/zod/tournaments';
import { GameModel } from '@/server/zod/tournaments';

/** Starting seed for testing */
const BASE_SEED = 14;

/** Number of different seeds to test */
const SEEDS_TO_TEST = 5;

/**
 * Swiss system player range for testing
 * Fixed at 128 players for consistent testing
 */
const SWISS_PLAYER_NUMBER_FAKEOPTS = {
  min: 32,
  max: 32,
};

/** Smallest player count where mid-tournament withdrawal still produces a real pairing (1 game + 1 PAB). */
const WITHDRAWAL_TEST_PLAYER_COUNT = 4;

/** Index of the player that gets withdrawn in withdrawal scenarios — the last one by pairing number. */
const WITHDRAWN_PLAYER_INDEX = WITHDRAWAL_TEST_PLAYER_COUNT - 1;

/** Round number used when testing withdrawal between two played rounds. */
const SECOND_ONGOING_ROUND = INITIAL_ONGOING_ROUND + 1;

/** Per FIDE C.04.3 §C.5, at most one PAB per round per bracket — and exactly one when the active count is odd. */
const EXPECTED_PAB_COUNT_FOR_ODD_ACTIVE = 1;

/** colour index after one game: +1 as white, −1 as black, as production applies it. */
const WHITE_COLOUR_INDEX_AFTER_ONE_GAME = 1;
const BLACK_COLOUR_INDEX_AFTER_ONE_GAME = -1;

/** two boards and no bye, so every unit plays in round 1. */
const TWO_BOARD_PLAYER_COUNT = 4;
const GAMES_AFTER_ONE_ROUND = 1;

/** round 1 has no history to pass. */
const NO_RECORDED_GAMES: GameModel[] = [];

const STARTING_ORDER_PLAYER_COUNT = 8;
const LAST_STARTING_NUMBER = STARTING_ORDER_PLAYER_COUNT - 1;
const EQUAL_RATING = 1500;

/**
 * Generates a complete Swiss tournament with the given seed
 * @param seed - Random seed for deterministic generation
 * @returns Object with tournament results
 */
function generateTournamentWithSeed(
  seed: number,
  playerCount?: number,
  maxRounds?: number,
): {
  playerCount: number;
  roundsCompleted: number;
  roundsToTest: number;
  optimalRounds: number;
} {
  faker.seed(seed);

  const randomPlayerNumber =
    playerCount ?? faker.number.int(SWISS_PLAYER_NUMBER_FAKEOPTS);

  // Generate players
  const randomPlayers: UnitModel[] = [];
  for (let playerIndex = 0; playerIndex < randomPlayerNumber; playerIndex++) {
    randomPlayers.push(generatePlayerModel());
  }

  // Assign pairing numbers (0, 1, 2, ...)
  randomPlayers.forEach((player, index) => {
    player.number = index;
  });

  // Generate tournament context
  const randomTournament = generateRandomDatabaseTournament();

  // Track games and rounds
  const previousGames: GameModel[] = [];
  let currentRound = INITIAL_ONGOING_ROUND;

  // Swiss rounds = n/2 for n players (standard tournament length)
  const SWISS_OPTIMAL_ROUNDS = Math.floor(randomPlayerNumber / 2);
  const roundsToTest = maxRounds ?? SWISS_OPTIMAL_ROUNDS;

  // Generate rounds until test limit reached
  while (currentRound <= roundsToTest) {
    // Update player scores based on previous games
    const updatedPlayers = updatePlayerScores(randomPlayers, previousGames);

    const nextSwissRoundProps: RoundProps = {
      players: updatedPlayers,
      games: previousGames,
      roundNumber: currentRound,
      tournamentId: randomTournament.id,
    };

    // Generate next round using weighted Blossom algorithm
    const gamesToInsert = generateWeightedSwissRound(nextSwissRoundProps);

    // No games generated = completion
    if (gamesToInsert.length === 0) {
      break;
    }

    // Fill results randomly
    gamesToInsert.forEach(fillRandomResult);

    // Add to history
    previousGames.push(...gamesToInsert);

    currentRound++;
  }

  return {
    playerCount: randomPlayerNumber,
    roundsCompleted: currentRound - INITIAL_ONGOING_ROUND,
    roundsToTest,
    optimalRounds: SWISS_OPTIMAL_ROUNDS,
  };
}

/**
 * builds units with pairing numbers set, which the engine requires.
 *
 * @param count - how many units to build
 * @returns units numbered from 0 in creation order
 */
function numberedPlayers(count: number): UnitModel[] {
  const players: UnitModel[] = [];
  for (let index = 0; index < count; index++) {
    const player = generatePlayerModel();
    player.number = index;
    players.push(player);
  }
  return players;
}

/**
 * plays round 1 with random results.
 *
 * @param players - units entering the tournament
 * @returns round 1's games, every result filled in
 */
function playFirstRound(players: UnitModel[]): GameModel[] {
  const tournament = generateRandomDatabaseTournament();
  const firstRound = generateWeightedSwissRound({
    players,
    games: NO_RECORDED_GAMES,
    roundNumber: INITIAL_ONGOING_ROUND,
    tournamentId: tournament.id,
  });
  firstRound.forEach(fillRandomResult);
  return firstRound;
}

/** units under their ids, so a game's unit ids lead straight to its units. */
type UnitLookupMap = ReadonlyMap<UnitModel['id'], UnitModel>;

/**
 * indexes units by id.
 *
 * @param players - units to index
 * @returns each unit under its id
 */
function indexById(players: UnitModel[]): UnitLookupMap {
  const playerById = new Map<UnitModel['id'], UnitModel>();
  for (const player of players) {
    playerById.set(player.id, player);
  }
  return playerById;
}

/**
 * looks up a unit by id, failing loudly on an unknown id.
 *
 * a game naming a unit outside the field is a generator bug, not a missing value.
 */
function lookUpUnit(
  unitId: UnitModel['id'],
  unitById: UnitLookupMap,
): UnitModel {
  const unit = unitById.get(unitId);
  if (unit === undefined) {
    throw new Error(`game references a unit outside the field: ${unitId}`);
  }
  return unit;
}

function equallyRatedField(): UnitModel[] {
  return numberedPlayers(STARTING_ORDER_PLAYER_COUNT).map((unit, index) => ({
    ...unit,
    unitNickname: `unit ${index}`,
    players: unit.players.map((player) => ({
      ...player,
      rating: EQUAL_RATING,
    })),
  }));
}

function projectRound(props: RoundProps) {
  return generateWeightedSwissRound(props).map(
    ({ gameNumber, whiteUnitId, blackUnitId }) => ({
      gameNumber,
      whiteUnitId,
      blackUnitId,
    }),
  );
}

describe('Swiss Generator Black-Box Tests', () => {
  describe('Multi-Seed Testing', () => {
    for (let seedOffset = 0; seedOffset < SEEDS_TO_TEST; seedOffset++) {
      const currentSeed = BASE_SEED + seedOffset;

      test(`Seed ${currentSeed}: Complete tournament without errors`, () => {
        const result = generateTournamentWithSeed(currentSeed);
        expect(result.roundsCompleted).toBeGreaterThan(0);
      });
    }
  });

  describe('Specific Seed Regression', () => {
    test('Seed 19: completes all test rounds', () => {
      const result = generateTournamentWithSeed(19);
      expect(result.roundsCompleted).toBe(result.roundsToTest);
    });

    test('withdrawn player is excluded from future pairings', () => {
      const players = Array.from({ length: 4 }, (_, index) => {
        const player = generatePlayerModel();
        player.number = index;
        return player;
      });

      const withdrawnPlayer = players[3];
      withdrawnPlayer.isOut = true;

      const round = generateWeightedSwissRound({
        players,
        games: [],
        roundNumber: 1,
        tournamentId: generateRandomDatabaseTournament().id,
      });

      expect(round).toHaveLength(1);
      expect(
        round.some(
          (game) =>
            game.whiteUnitId === withdrawnPlayer.id ||
            game.blackUnitId === withdrawnPlayer.id,
        ),
      ).toBe(false);
    });

    test('odd active count after withdrawal yields exactly one PAB recipient', () => {
      const players = Array.from(
        { length: WITHDRAWAL_TEST_PLAYER_COUNT },
        (_, index) => {
          const player = generatePlayerModel();
          player.number = index;
          return player;
        },
      );

      players[WITHDRAWN_PLAYER_INDEX].isOut = true;

      const round = generateWeightedSwissRound({
        players,
        games: [],
        roundNumber: INITIAL_ONGOING_ROUND,
        tournamentId: generateRandomDatabaseTournament().id,
      });

      const activeIds = players
        .filter((player) => !player.isOut)
        .map((player) => player.id);
      const pairedIds = new Set(
        round.flatMap((game) => [game.whiteUnitId, game.blackUnitId]),
      );
      const pabRecipients = activeIds.filter((id) => !pairedIds.has(id));

      expect(pabRecipients).toHaveLength(EXPECTED_PAB_COUNT_FOR_ODD_ACTIVE);
    });

    test('withdrawal between rounds keeps the withdrawn player out of the next pairing', () => {
      const players = Array.from(
        { length: WITHDRAWAL_TEST_PLAYER_COUNT },
        (_, index) => {
          const player = generatePlayerModel();
          player.number = index;
          return player;
        },
      );
      const tournamentId = generateRandomDatabaseTournament().id;

      const firstRound = generateWeightedSwissRound({
        players,
        games: [],
        roundNumber: INITIAL_ONGOING_ROUND,
        tournamentId,
      });
      firstRound.forEach(fillRandomResult);

      const withdrawnPlayer = players[WITHDRAWN_PLAYER_INDEX];
      withdrawnPlayer.isOut = true;

      const secondRound = generateWeightedSwissRound({
        players: updatePlayerScores(players, firstRound),
        games: firstRound,
        roundNumber: SECOND_ONGOING_ROUND,
        tournamentId,
      });

      expect(
        secondRound.some(
          (game) =>
            game.whiteUnitId === withdrawnPlayer.id ||
            game.blackUnitId === withdrawnPlayer.id,
        ),
      ).toBe(false);
    });
  });

  describe.skip('Edge Cases: Small Tournament Failure Estimation', () => {
    const EDGE_CASE_SEEDS = 100_000;

    function runFailureEstimation(players: number, rounds: number): void {
      const failedSeeds: number[] = [];
      let successCount = 0;

      for (let seedOffset = 0; seedOffset < EDGE_CASE_SEEDS; seedOffset++) {
        const currentSeed = BASE_SEED + seedOffset;
        try {
          const result = generateTournamentWithSeed(
            currentSeed,
            players,
            rounds,
          );
          if (result.roundsCompleted === result.roundsToTest) {
            successCount++;
          } else {
            failedSeeds.push(currentSeed);
          }
        } catch {
          failedSeeds.push(currentSeed);
        }
      }

      const successRate = (successCount / EDGE_CASE_SEEDS) * 100;
      console.log(
        `[${players}p/${rounds}r] ${successCount}/${EDGE_CASE_SEEDS} completed (${successRate.toFixed(1)}%)`,
      );
      // if (failedSeeds.length > 0) {
      //   console.log(
      //     `[${players}p/${rounds}r] Failed seeds: ${failedSeeds.join(', ')}`,
      //   );
      // }

      // Log-only — no hard assertion on success rate
      expect(true).toBe(true);
    }

    test('10 players, 8 rounds', () => runFailureEstimation(10, 8));
    test('12 players, 8 rounds', () => runFailureEstimation(12, 8));
    test('15 players, 8 rounds', () => runFailureEstimation(15, 8));

    // test('30 players, 28 rounds', () => runFailureEstimation(30, 28));
    // test('40 players, 37 rounds', () => runFailureEstimation(40, 37));

    // test('128 players, 125 rounds', () => runFailureEstimation(50, 48));
  });
});

describe('updatePlayerScores', () => {
  test('carries the colour each unit played into its colour index', () => {
    // every seeded unit used to stay at colour index 0, so colour rules never fired
    const players = numberedPlayers(TWO_BOARD_PLAYER_COUNT);
    const firstRound = playFirstRound(players);

    const updatedPlayers = updatePlayerScores(players, firstRound);
    const updatedPlayerById = indexById(updatedPlayers);

    for (const game of firstRound) {
      const whitePlayer = lookUpUnit(game.whiteUnitId, updatedPlayerById);
      const blackPlayer = lookUpUnit(game.blackUnitId, updatedPlayerById);

      expect(whitePlayer.colorIndex).toBe(WHITE_COLOUR_INDEX_AFTER_ONE_GAME);
      expect(blackPlayer.colorIndex).toBe(BLACK_COLOUR_INDEX_AFTER_ONE_GAME);
    }
  });

  test('counts exactly one game for every unit after round 1', () => {
    // guards the rewrite: results now come from the same deltas production applies
    const players = numberedPlayers(TWO_BOARD_PLAYER_COUNT);
    const firstRound = playFirstRound(players);

    const updatedPlayers = updatePlayerScores(players, firstRound);

    for (const player of updatedPlayers) {
      const gamesPlayed = player.wins + player.draws + player.losses;
      expect(gamesPlayed).toBe(GAMES_AFTER_ONE_ROUND);
    }
  });
});

describe('starting order', () => {
  test('keeps pairings when units are renamed and reordered mid-tournament', () => {
    const players = equallyRatedField();
    const firstRound = playFirstRound(players);
    const updatedPlayers = updatePlayerScores(players, firstRound);
    const secondRound = {
      games: firstRound,
      roundNumber: SECOND_ONGOING_ROUND,
      tournamentId: generateRandomDatabaseTournament().id,
    };

    const renamedPlayers = updatedPlayers
      .map((unit, index) => ({
        ...unit,
        unitNickname: `unit ${LAST_STARTING_NUMBER - index}`,
      }))
      .toReversed();

    expect(projectRound({ ...secondRound, players: renamedPlayers })).toEqual(
      projectRound({ ...secondRound, players: updatedPlayers }),
    );
  });

  test('pairs by the stored starting order', () => {
    const players = equallyRatedField();
    const firstRound = {
      games: NO_RECORDED_GAMES,
      roundNumber: INITIAL_ONGOING_ROUND,
      tournamentId: generateRandomDatabaseTournament().id,
    };

    const swappedPlayers = players.map((unit, index) => {
      if (index === 0) return { ...unit, number: 1 };
      if (index === 1) return { ...unit, number: 0 };
      return unit;
    });
    const swappedIds = new Map([
      [players[0].id, players[1].id],
      [players[1].id, players[0].id],
    ]);
    const remapId = (id: string) => swappedIds.get(id) ?? id;
    const expectedPairings = projectRound({ ...firstRound, players }).map(
      ({ gameNumber, whiteUnitId, blackUnitId }) => ({
        gameNumber,
        whiteUnitId: remapId(whiteUnitId),
        blackUnitId: remapId(blackUnitId),
      }),
    );

    expect(projectRound({ ...firstRound, players: swappedPlayers })).toEqual(
      expectedPairings,
    );
  });
});
