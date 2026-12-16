import { describe, expect, it } from 'vitest';
import { ECardEngine } from '../ECardEngine.js';
import {
  DEFAULT_WAGER_YEN,
  computePayout,
  getFirstMoverRole,
  getRolesForRound,
  resolveDuel,
} from '../rules.js';

describe('E-Card core rules', () => {
  it('enforces exact conquering matrix', () => {
    expect(resolveDuel('EMPEROR', 'CITIZEN')).toBe('p1');
    expect(resolveDuel('CITIZEN', 'SLAVE')).toBe('p1');
    expect(resolveDuel('SLAVE', 'EMPEROR')).toBe('p1');
    expect(resolveDuel('CITIZEN', 'EMPEROR')).toBe('p2');
    expect(resolveDuel('SLAVE', 'CITIZEN')).toBe('p2');
    expect(resolveDuel('EMPEROR', 'SLAVE')).toBe('p2');
    expect(resolveDuel('CITIZEN', 'CITIZEN')).toBe('DRAW');
  });

  it('alternates first mover correctly across turns 1 to 5', () => {
    expect(getFirstMoverRole(1)).toBe('EMPEROR');
    expect(getFirstMoverRole(2)).toBe('SLAVE');
    expect(getFirstMoverRole(3)).toBe('EMPEROR');
    expect(getFirstMoverRole(4)).toBe('SLAVE');
    expect(getFirstMoverRole(5)).toBe('EMPEROR');
  });

  it('switches Emperor and Slave roles every 3 rounds across 12 rounds', () => {
    for (let round = 1; round <= 12; round++) {
      const roles = getRolesForRound(round, 'p1');
      const expectedP1 = Math.floor((round - 1) / 3) % 2 === 0 ? 'EMPEROR' : 'SLAVE';
      expect(roles.p1).toBe(expectedP1);
      expect(roles.p2).toBe(expectedP1 === 'EMPEROR' ? 'SLAVE' : 'EMPEROR');
    }
  });

  it('computes 1x Emperor and 5x Slave payouts', () => {
    expect(computePayout('EMPEROR', 300_000)).toBe(300_000);
    expect(computePayout('SLAVE', 300_000)).toBe(1_500_000);
  });
});

describe('ECardEngine match simulation', () => {
  const deterministicRng = () => 0.5;

  it('deals 1 special + 4 citizen cards and hides opponent cards before OPEN', () => {
    const engine = new ECardEngine(
      {
        playerNames: { p1: 'Kaiji', p2: 'Tonegawa' },
        startingYen: 3_000_000,
        wagerMode: 'SLAVE_CHOICE',
      },
      deterministicRng,
    );

    const p1View = engine.getClientView('p1');
    const p2View = engine.getClientView('p2');

    expect(p1View.phase).toBe('WAGER');
    expect(p1View.activeActor).toBe('p2');
    expect(p1View.myHand).toHaveLength(5);
    expect(p1View.myHand.filter((c) => c.type === 'EMPEROR')).toHaveLength(1);
    expect(p2View.myHand.filter((c) => c.type === 'SLAVE')).toHaveLength(1);

    engine.submitWager('p2', 400_000);
    const afterWagerP1 = engine.getClientView('p1');
    expect(afterWagerP1.phase).toBe('FIRST_PLACE');
    expect(afterWagerP1.activeActor).toBe('p1');

    const empCard = afterWagerP1.myHand.find((c) => c.type === 'EMPEROR')!;
    engine.placeCard('p1', empCard.id);

    const p2BeforePlace = engine.getClientView('p2');
    expect(p2BeforePlace.placedSet.p1).toBe(true);
    expect(p2BeforePlace.lastReveal).toBeNull();

    const slaveCard = p2BeforePlace.myHand.find((c) => c.type === 'SLAVE')!;
    engine.placeCard('p2', slaveCard.id);

    const readyShared = engine.getClientView('SHARED');
    expect(readyShared.phase).toBe('READY_TO_OPEN');
    expect(readyShared.lastReveal).toBeNull();

    const reveal = engine.openCards();
    expect(reveal.winner).toBe('p2');
    expect(reveal.upset5x).toBe(true);
    expect(reveal.payoutYen).toBe(2_000_000);

    const afterOpen = engine.getClientView('p1');
    expect(afterOpen.scores.p2).toBe(5_000_000);
    expect(afterOpen.scores.p1).toBe(1_000_000);
  });

  it('handles 4 consecutive citizen draws and forces Turn 5 Emperor vs Slave upset', () => {
    const engine = new ECardEngine(
      {
        playerNames: { p1: 'Kaiji', p2: 'Tonegawa' },
        startingYen: 3_000_000,
        wagerMode: 'FIXED_200K',
      },
      deterministicRng,
    );

    for (let turn = 1; turn <= 4; turn++) {
      const state = engine.getClientView('SHARED');
      expect(state.turn).toBe(turn);
      const first = state.activeActor!;
      const second = first === 'p1' ? 'p2' : 'p1';

      const firstCitizen = engine.getClientView(first).myHand.find((c) => c.type === 'CITIZEN')!;
      engine.placeCard(first, firstCitizen.id);

      const secondCitizen = engine.getClientView(second).myHand.find((c) => c.type === 'CITIZEN')!;
      engine.placeCard(second, secondCitizen.id);

      const outcome = engine.openCards();
      expect(outcome.winner).toBe('DRAW');
      expect(engine.getClientView('SHARED').phase).toBe('REVEAL');
      engine.advanceAfterReveal();
    }

    // Turn 5: Only Emperor and Slave remain; Emperor sets first
    const turn5 = engine.getClientView('SHARED');
    expect(turn5.turn).toBe(5);
    expect(turn5.firstMover).toBe('p1');
    expect(turn5.discards).toHaveLength(4);

    const p1Final = engine.getClientView('p1').myHand[0];
    expect(p1Final.type).toBe('EMPEROR');
    engine.placeCard('p1', p1Final.id);

    const p2Final = engine.getClientView('p2').myHand[0];
    expect(p2Final.type).toBe('SLAVE');
    engine.placeCard('p2', p2Final.id);

    const finalReveal = engine.openCards();
    expect(finalReveal.winner).toBe('p2');
    expect(finalReveal.payoutYen).toBe(DEFAULT_WAGER_YEN * 5);
  });

  it('completes all 12 rounds with side swaps and allows debt below zero', () => {
    const engine = new ECardEngine(
      {
        playerNames: { p1: 'A', p2: 'B' },
        startingYen: 1_000_000,
        wagerMode: 'SLAVE_CHOICE',
      },
      deterministicRng,
    );

    for (let round = 1; round <= 12; round++) {
      const view = engine.getClientView('SHARED');
      expect(view.round).toBe(round);
      const slave = view.roles.p1 === 'SLAVE' ? 'p1' : 'p2';
      const emperor = slave === 'p1' ? 'p2' : 'p1';

      engine.submitWager(slave, 500_000);

      // Turn 1: Emperor plays Emperor, Slave plays Slave -> Slave wins 5x (2,500,000)
      const empCard = engine.getClientView(emperor).myHand.find((c) => c.type === 'EMPEROR')!;
      engine.placeCard(emperor, empCard.id);
      const slvCard = engine.getClientView(slave).myHand.find((c) => c.type === 'SLAVE')!;
      engine.placeCard(slave, slvCard.id);
      engine.openCards();

      if (round < 12) {
        expect(engine.getClientView('SHARED').phase).toBe('ROUND_END');
        expect(engine.getClientView('SHARED').rolesSwapNextRound).toBe(round % 3 === 0);
        engine.advanceAfterReveal();
      } else {
        expect(engine.getClientView('SHARED').phase).toBe('MATCH_END');
      }
    }

    const end = engine.getClientView('SHARED');
    expect(end.roundHistory).toHaveLength(12);
    // Each side won 6 rounds as Slave (+15M / -15M symmetrically)
    expect(end.scores.p1).toBe(1_000_000);
    expect(end.scores.p2).toBe(1_000_000);
  });
});
