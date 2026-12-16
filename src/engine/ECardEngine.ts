import {
  DEFAULT_WAGER_YEN,
  MAX_WAGER_YEN,
  MIN_WAGER_YEN,
  ROUNDS_PER_SET,
  TOTAL_ROUNDS,
  TOTAL_SETS,
  UNIT_YEN,
  computePayout,
  createHandForRole,
  getFirstMoverRole,
  getPlayerByRole,
  getRolesForRound,
  getSetNumber,
  otherPlayer,
  resolveDuel,
  shuffleArray,
} from './rules.js';
import type {
  ClientViewState,
  DiscardPair,
  GamePhase,
  HandCard,
  MatchConfig,
  PlayerId,
  RevealOutcome,
  Role,
  RoundLogEntry,
} from './types.js';

export class ECardEngine {
  private readonly config: Required<MatchConfig>;
  private readonly rng: () => number;

  private round = 1;
  private turn = 1;
  private phase: GamePhase = 'WAGER';
  private roles: Record<PlayerId, Role> = { p1: 'EMPEROR', p2: 'SLAVE' };
  private activeActor: PlayerId | null = null;
  private wagerYen = DEFAULT_WAGER_YEN;
  private scores: Record<PlayerId, number>;
  private hands: Record<PlayerId, HandCard[]> = { p1: [], p2: [] };
  private placedCards: Record<PlayerId, HandCard | null> = { p1: null, p2: null };
  private discards: DiscardPair[] = [];
  private lastReveal: RevealOutcome | null = null;
  private roundHistory: RoundLogEntry[] = [];

  constructor(config: MatchConfig, rng: () => number = Math.random) {
    this.rng = rng;
    this.config = {
      playerNames: {
        p1: config.playerNames.p1.trim() || 'Player 1',
        p2: config.playerNames.p2.trim() || 'Player 2',
      },
      startingYen: config.startingYen,
      wagerMode: config.wagerMode,
      fixedWagerYen: config.fixedWagerYen ?? DEFAULT_WAGER_YEN,
      startingEmperor: config.startingEmperor ?? 'p1',
    };
    this.scores = {
      p1: this.config.startingYen,
      p2: this.config.startingYen,
    };
    this.setupRound(1);
  }

  private setupRound(roundNumber: number): void {
    this.round = roundNumber;
    this.turn = 1;
    this.roles = getRolesForRound(roundNumber, this.config.startingEmperor);
    this.hands = {
      p1: createHandForRole(this.roles.p1, roundNumber, this.rng),
      p2: createHandForRole(this.roles.p2, roundNumber, this.rng),
    };
    this.placedCards = { p1: null, p2: null };
    this.discards = [];
    this.lastReveal = null;

    if (this.config.wagerMode === 'FIXED_200K') {
      this.wagerYen = this.config.fixedWagerYen;
      this.phase = 'FIRST_PLACE';
      this.activeActor = this.getFirstMoverForTurn(1);
    } else {
      this.wagerYen = DEFAULT_WAGER_YEN;
      this.phase = 'WAGER';
      this.activeActor = getPlayerByRole(this.roles, 'SLAVE');
    }
  }

  private getFirstMoverForTurn(turn: number): PlayerId {
    const firstRole = getFirstMoverRole(turn);
    return getPlayerByRole(this.roles, firstRole);
  }

  public submitWager(playerId: PlayerId, wagerYen: number): void {
    if (this.phase !== 'WAGER') {
      throw new Error(`Cannot submit wager during phase ${this.phase}`);
    }
    const slavePlayer = getPlayerByRole(this.roles, 'SLAVE');
    if (playerId !== slavePlayer) {
      throw new Error(`Only the Slave player (${slavePlayer}) can set the wager`);
    }
    if (
      !Number.isInteger(wagerYen) ||
      wagerYen < MIN_WAGER_YEN ||
      wagerYen > MAX_WAGER_YEN ||
      wagerYen % UNIT_YEN !== 0
    ) {
      throw new Error(
        `Wager must be a multiple of ¥${UNIT_YEN} between ¥${MIN_WAGER_YEN} and ¥${MAX_WAGER_YEN}`,
      );
    }

    this.wagerYen = wagerYen;
    this.phase = 'FIRST_PLACE';
    this.activeActor = this.getFirstMoverForTurn(this.turn);
  }

  public shuffleHand(playerId: PlayerId): void {
    if (
      this.phase === 'REVEAL' ||
      this.phase === 'ROUND_END' ||
      this.phase === 'MATCH_END'
    ) {
      return;
    }
    this.hands[playerId] = shuffleArray(this.hands[playerId], this.rng);
  }

  public placeCard(playerId: PlayerId, cardId: string): void {
    if (this.phase !== 'FIRST_PLACE' && this.phase !== 'SECOND_PLACE') {
      throw new Error(`Cannot place a card during phase ${this.phase}`);
    }
    if (playerId !== this.activeActor) {
      throw new Error(`Not ${playerId}'s turn to place a card`);
    }
    if (this.placedCards[playerId] !== null) {
      throw new Error(`${playerId} has already placed a card this turn`);
    }

    const index = this.hands[playerId].findIndex((c) => c.id === cardId);
    if (index === -1) {
      throw new Error(`Card ${cardId} not found in ${playerId}'s hand`);
    }

    const [selected] = this.hands[playerId].splice(index, 1);
    this.placedCards[playerId] = selected;

    if (this.phase === 'FIRST_PLACE') {
      this.phase = 'SECOND_PLACE';
      this.activeActor = otherPlayer(playerId);
    } else {
      this.phase = 'READY_TO_OPEN';
      this.activeActor = null;
    }
  }

  public openCards(): RevealOutcome {
    if (this.phase !== 'READY_TO_OPEN') {
      throw new Error(`Cannot open cards during phase ${this.phase}`);
    }
    const p1CardObj = this.placedCards.p1;
    const p2CardObj = this.placedCards.p2;
    if (!p1CardObj || !p2CardObj) {
      throw new Error('Both players must place a card before opening');
    }

    const p1Card = p1CardObj.type;
    const p2Card = p2CardObj.type;
    const winner = resolveDuel(p1Card, p2Card);

    if (winner === 'DRAW') {
      this.discards.push({ turn: this.turn, p1: p1Card, p2: p2Card });
      this.lastReveal = {
        p1Card,
        p2Card,
        winner: 'DRAW',
        winnerRole: null,
        payoutYen: 0,
        upset5x: false,
      };
      this.phase = 'REVEAL';
      return this.lastReveal;
    }

    const winnerRole = this.roles[winner];
    const payoutYen = computePayout(winnerRole, this.wagerYen);
    const upset5x = winnerRole === 'SLAVE';
    const loser = otherPlayer(winner);

    this.scores[winner] += payoutYen;
    this.scores[loser] -= payoutYen;

    this.lastReveal = {
      p1Card,
      p2Card,
      winner,
      winnerRole,
      payoutYen,
      upset5x,
    };

    this.roundHistory.push({
      round: this.round,
      setNumber: getSetNumber(this.round),
      emperorPlayer: getPlayerByRole(this.roles, 'EMPEROR'),
      slavePlayer: getPlayerByRole(this.roles, 'SLAVE'),
      wagerYen: this.wagerYen,
      winner,
      winnerRole,
      payoutYen,
      turnsPlayed: this.turn,
      finalP1Card: p1Card,
      finalP2Card: p2Card,
    });

    this.phase = this.round >= TOTAL_ROUNDS ? 'MATCH_END' : 'ROUND_END';
    return this.lastReveal;
  }

  public advanceAfterReveal(): void {
    if (this.phase === 'REVEAL') {
      this.placedCards = { p1: null, p2: null };
      this.lastReveal = null;
      this.turn += 1;
      this.phase = 'FIRST_PLACE';
      this.activeActor = this.getFirstMoverForTurn(this.turn);
      return;
    }

    if (this.phase === 'ROUND_END') {
      if (this.round >= TOTAL_ROUNDS) {
        this.phase = 'MATCH_END';
        return;
      }
      this.setupRound(this.round + 1);
      return;
    }

    throw new Error(`Cannot advance from phase ${this.phase}`);
  }

  public getClientView(viewer: PlayerId | 'SHARED'): ClientViewState {
    const isRevealVisible =
      this.phase === 'REVEAL' || this.phase === 'ROUND_END' || this.phase === 'MATCH_END';

    const myPlayerId = viewer === 'SHARED' ? null : viewer;
    const myHand = myPlayerId ? this.hands[myPlayerId].map((c) => ({ ...c })) : [];

    return {
      config: {
        playerNames: { ...this.config.playerNames },
        startingYen: this.config.startingYen,
        wagerMode: this.config.wagerMode,
      },
      round: this.round,
      totalRounds: TOTAL_ROUNDS,
      setNumber: getSetNumber(this.round),
      totalSets: TOTAL_SETS,
      turn: this.turn,
      phase: this.phase,
      roles: { ...this.roles },
      firstMover: this.getFirstMoverForTurn(this.turn),
      activeActor: this.activeActor,
      wagerYen: this.wagerYen,
      scores: { ...this.scores },
      myPlayerId,
      myHand,
      handCounts: {
        p1: this.hands.p1.length,
        p2: this.hands.p2.length,
      },
      placedSet: {
        p1: this.placedCards.p1 !== null,
        p2: this.placedCards.p2 !== null,
      },
      discards: this.discards.map((d) => ({ ...d })),
      lastReveal: isRevealVisible && this.lastReveal ? { ...this.lastReveal } : null,
      roundHistory: this.roundHistory.map((r) => ({ ...r })),
      rolesSwapNextRound: this.round < TOTAL_ROUNDS && this.round % ROUNDS_PER_SET === 0,
    };
  }
}
