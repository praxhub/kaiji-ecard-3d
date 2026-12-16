export type CardType = 'EMPEROR' | 'CITIZEN' | 'SLAVE';
export type Role = 'EMPEROR' | 'SLAVE';
export type PlayerId = 'p1' | 'p2';
export type WagerMode = 'SLAVE_CHOICE' | 'FIXED_200K';

export type GamePhase =
  | 'WAGER'
  | 'FIRST_PLACE'
  | 'SECOND_PLACE'
  | 'READY_TO_OPEN'
  | 'REVEAL'
  | 'ROUND_END'
  | 'MATCH_END';

export interface HandCard {
  id: string;
  type: CardType;
}

export interface MatchConfig {
  playerNames: Record<PlayerId, string>;
  startingYen: number;
  wagerMode: WagerMode;
  fixedWagerYen?: number;
  startingEmperor?: PlayerId;
}

export interface DiscardPair {
  turn: number;
  p1: CardType;
  p2: CardType;
}

export interface RevealOutcome {
  p1Card: CardType;
  p2Card: CardType;
  winner: PlayerId | 'DRAW';
  winnerRole: Role | null;
  payoutYen: number;
  upset5x: boolean;
}

export interface RoundLogEntry {
  round: number;
  setNumber: number;
  emperorPlayer: PlayerId;
  slavePlayer: PlayerId;
  wagerYen: number;
  winner: PlayerId;
  winnerRole: Role;
  payoutYen: number;
  turnsPlayed: number;
  finalP1Card: CardType;
  finalP2Card: CardType;
}

export interface ClientViewState {
  config: {
    playerNames: Record<PlayerId, string>;
    startingYen: number;
    wagerMode: WagerMode;
  };
  round: number;
  totalRounds: number;
  setNumber: number;
  totalSets: number;
  turn: number;
  phase: GamePhase;
  roles: Record<PlayerId, Role>;
  firstMover: PlayerId;
  activeActor: PlayerId | null;
  wagerYen: number;
  scores: Record<PlayerId, number>;
  myPlayerId: PlayerId | null;
  myHand: HandCard[];
  handCounts: Record<PlayerId, number>;
  placedSet: Record<PlayerId, boolean>;
  discards: DiscardPair[];
  lastReveal: RevealOutcome | null;
  roundHistory: RoundLogEntry[];
  rolesSwapNextRound: boolean;
}
