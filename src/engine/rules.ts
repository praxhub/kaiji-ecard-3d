import type { CardType, HandCard, PlayerId, Role } from './types.js';

export const TOTAL_ROUNDS = 12;
export const ROUNDS_PER_SET = 3;
export const TOTAL_SETS = TOTAL_ROUNDS / ROUNDS_PER_SET;
export const UNIT_YEN = 100_000;
export const MIN_WAGER_YEN = 100_000;
export const MAX_WAGER_YEN = 1_000_000;
export const DEFAULT_WAGER_YEN = 200_000;
export const SLAVE_MULTIPLIER = 5;

export function otherPlayer(playerId: PlayerId): PlayerId {
  return playerId === 'p1' ? 'p2' : 'p1';
}

export function getSetNumber(round: number): number {
  if (round < 1 || round > TOTAL_ROUNDS) {
    throw new RangeError(`Round must be between 1 and ${TOTAL_ROUNDS}, received ${round}`);
  }
  return Math.floor((round - 1) / ROUNDS_PER_SET) + 1;
}

export function getRolesForRound(
  round: number,
  startingEmperor: PlayerId = 'p1',
): Record<PlayerId, Role> {
  const setIndex = getSetNumber(round) - 1;
  const swapped = setIndex % 2 === 1;
  const emperorPlayer = swapped ? otherPlayer(startingEmperor) : startingEmperor;
  return {
    p1: emperorPlayer === 'p1' ? 'EMPEROR' : 'SLAVE',
    p2: emperorPlayer === 'p2' ? 'EMPEROR' : 'SLAVE',
  };
}

export function getFirstMoverRole(turn: number): Role {
  if (turn < 1 || turn > 5) {
    throw new RangeError(`Turn must be between 1 and 5, received ${turn}`);
  }
  // Kaiji exact rule: Odd turns (1, 3, 5) Emperor sets first; Even turns (2, 4) Slave sets first.
  return turn % 2 === 1 ? 'EMPEROR' : 'SLAVE';
}

export function getPlayerByRole(roles: Record<PlayerId, Role>, role: Role): PlayerId {
  return roles.p1 === role ? 'p1' : 'p2';
}

export function resolveDuel(p1Card: CardType, p2Card: CardType): PlayerId | 'DRAW' {
  if (p1Card === p2Card) {
    return 'DRAW';
  }
  if (
    (p1Card === 'EMPEROR' && p2Card === 'CITIZEN') ||
    (p1Card === 'CITIZEN' && p2Card === 'SLAVE') ||
    (p1Card === 'SLAVE' && p2Card === 'EMPEROR')
  ) {
    return 'p1';
  }
  return 'p2';
}

export function computePayout(winnerRole: Role, wagerYen: number): number {
  return winnerRole === 'SLAVE' ? wagerYen * SLAVE_MULTIPLIER : wagerYen;
}

export function shuffleArray<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createHandForRole(
  role: Role,
  round: number,
  rng: () => number = Math.random,
): HandCard[] {
  const special: CardType = role === 'EMPEROR' ? 'EMPEROR' : 'SLAVE';
  const prefix = `r${round}-${role.toLowerCase()}`;
  const cards: HandCard[] = [
    { id: `${prefix}-special`, type: special },
    { id: `${prefix}-c1`, type: 'CITIZEN' },
    { id: `${prefix}-c2`, type: 'CITIZEN' },
    { id: `${prefix}-c3`, type: 'CITIZEN' },
    { id: `${prefix}-c4`, type: 'CITIZEN' },
  ];
  return shuffleArray(cards, rng);
}
