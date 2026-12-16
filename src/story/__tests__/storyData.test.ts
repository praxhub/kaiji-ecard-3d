import { describe, expect, it } from 'vitest';
import { ECardEngine } from '../../engine/ECardEngine.js';
import { PROLOGUE_BEATS, buildMatchDialogue } from '../storyData.js';

describe('Kaiji E-Card story & dynamic dialogue', () => {
  it('defines a complete 6-beat 3D prologue covering backstory, 30mm stakes, hierarchy, and rebellion', () => {
    expect(PROLOGUE_BEATS).toHaveLength(6);
    expect(PROLOGUE_BEATS[0].cue).toBe('CHAMBER_WIDE');
    expect(PROLOGUE_BEATS.some((b) => b.cue === 'NEEDLE_STAKES')).toBe(true);
    expect(PROLOGUE_BEATS.some((b) => b.cue === 'TRIAD_ORBIT')).toBe(true);
    expect(PROLOGUE_BEATS.some((b) => b.cue === 'SLAVE_REBELLION')).toBe(true);
  });

  it('produces contextual character dialogue for round start, high wagers, Slave 5x upset, and role swaps', () => {
    const engine = new ECardEngine(
      {
        playerNames: { p1: 'Kaiji', p2: 'Tonegawa' },
        startingYen: 3_000_000,
        wagerMode: 'SLAVE_CHOICE',
      },
      () => 0.5,
    );

    const r1Initial = engine.getClientView('p2');
    const lineStart = buildMatchDialogue(r1Initial, null);
    expect(lineStart?.speaker).toBe('KAIJI');

    engine.submitWager('p2', 600_000);
    const r1AfterWager = engine.getClientView('p1');
    const lineWager = buildMatchDialogue(r1AfterWager, r1Initial);
    expect(lineWager?.speaker).toBe('TONEGAWA');
    expect(lineWager?.text).toContain('600,000');

    const emp = engine.getClientView('p1').myHand.find((c) => c.type === 'EMPEROR')!;
    engine.placeCard('p1', emp.id);
    const slv = engine.getClientView('p2').myHand.find((c) => c.type === 'SLAVE')!;
    engine.placeCard('p2', slv.id);
    engine.openCards();

    const r1Reveal = engine.getClientView('SHARED');
    const lineUpset = buildMatchDialogue(r1Reveal, r1AfterWager);
    expect(lineUpset?.speaker).toBe('TONEGAWA');
    expect(lineUpset?.mood).toBe('victorious');
    expect(lineUpset?.poses?.p1).toBe('shocked');
    expect(lineUpset?.poses?.p2).toBe('victorious');
  });
});
