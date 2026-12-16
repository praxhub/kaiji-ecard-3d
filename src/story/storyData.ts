import type { ClientViewState, PlayerId } from '../engine/types.js';
import type { CharacterPose } from '../scene/CharacterRig.js';

export type StorySpeaker = 'NARRATOR' | 'KAIJI' | 'TONEGAWA';
export type PortraitMood = 'calm' | 'smug' | 'tense' | 'determined' | 'shocked' | 'victorious';
export type CutsceneCue =
  | 'CHAMBER_WIDE'
  | 'TONEGAWA_CLOSE'
  | 'NEEDLE_STAKES'
  | 'TRIAD_ORBIT'
  | 'SLAVE_REBELLION'
  | 'DEAL_TABLE';

export interface StoryCutsceneBeat {
  id: string;
  chapter: string;
  speaker: StorySpeaker;
  speakerTitle: string;
  mood: PortraitMood;
  cue: CutsceneCue;
  kaijiPose: CharacterPose;
  tonegawaPose: CharacterPose;
  text: string;
}

export interface DialogueLine {
  key: string;
  speaker: StorySpeaker;
  speakerLabel: string;
  mood: PortraitMood;
  text: string;
  poses?: Partial<Record<PlayerId, CharacterPose>>;
}

function speakerForPlayer(playerId: PlayerId): StorySpeaker {
  return playerId === 'p1' ? 'KAIJI' : 'TONEGAWA';
}

export const PROLOGUE_BEATS: StoryCutsceneBeat[] = [
  {
    id: 'act-1-abyss',
    chapter: 'PROLOGUE I · STARSIDE UNDERGROUND',
    speaker: 'NARRATOR',
    speakerTitle: 'Teiai Debt Chronicles',
    mood: 'calm',
    cue: 'CHAMBER_WIDE',
    kaijiPose: 'tense',
    tonegawaPose: 'confident',
    text: 'Three floors below Starside Hotel, after surviving the electrified steel beam crossing, Kaiji Ito sits trapped beneath ¥20,000,000 in crushing Teiai debt.',
  },
  {
    id: 'act-2-challenge',
    chapter: 'PROLOGUE II · THE EXECUTIVE’S TERMS',
    speaker: 'TONEGAWA',
    speakerTitle: 'Yukio Tonegawa · Teiai Executive',
    mood: 'smug',
    cue: 'TONEGAWA_CLOSE',
    kaijiPose: 'tense',
    tonegawaPose: 'confident',
    text: '“No dice, no spinning wheels, Kaiji. Just ten cards across this felt. Five in my hand, five in yours. This game is called E-Card.”',
  },
  {
    id: 'act-3-stakes',
    chapter: 'PROLOGUE III · THIRTY MILLIMETERS OF NERVE',
    speaker: 'TONEGAWA',
    speakerTitle: 'Yukio Tonegawa · Teiai Executive',
    mood: 'calm',
    cue: 'NEEDLE_STAKES',
    kaijiPose: 'tense',
    tonegawaPose: 'idle',
    text: '“I wager cold cash. You wager your eardrum against a 30-millimeter needle. Each millimeter risks ¥100,000—unless your Slave card slays my Emperor for a 5× payout.”',
  },
  {
    id: 'act-4-hierarchy',
    chapter: 'PROLOGUE IV · THE IRON HIERARCHY',
    speaker: 'NARRATOR',
    speakerTitle: 'Rules of E-Card',
    mood: 'calm',
    cue: 'TRIAD_ORBIT',
    kaijiPose: 'idle',
    tonegawaPose: 'confident',
    text: 'The Emperor commands four Citizens and crushes the Citizen. The Citizen crushes the Slave. Four times out of five, power defends itself—that is why the weak lose.',
  },
  {
    id: 'act-5-rebellion',
    chapter: 'PROLOGUE V · THE ONLY REBELLION',
    speaker: 'KAIJI',
    speakerTitle: 'Kaiji Ito · Challenger',
    mood: 'determined',
    cue: 'SLAVE_REBELLION',
    kaijiPose: 'slam',
    tonegawaPose: 'shocked',
    text: '“Four-to-one odds? Good enough! A Citizen only buys survival, Tonegawa—only the Slave can pierce your throne and take five times everything!”',
  },
  {
    id: 'act-6-match',
    chapter: 'PROLOGUE VI · TWELVE ROUNDS BEGIN',
    speaker: 'NARRATOR',
    speakerTitle: 'Chamber Protocol',
    mood: 'calm',
    cue: 'DEAL_TABLE',
    kaijiPose: 'idle',
    tonegawaPose: 'idle',
    text: 'Twelve rounds across four sets of three. Every three rounds, Emperor and Slave trade thrones. Odd turns, Emperor sets first; even turns, Slave sets first.',
  },
];

export function buildMatchDialogue(
  state: ClientViewState,
  prev: ClientViewState | null,
): DialogueLine | null {
  const p1Name = state.config.playerNames.p1;
  const p2Name = state.config.playerNames.p2;
  const emperorId: PlayerId = state.roles.p1 === 'EMPEROR' ? 'p1' : 'p2';
  const slaveId: PlayerId = emperorId === 'p1' ? 'p2' : 'p1';
  const emperorName = state.config.playerNames[emperorId];
  const slaveName = state.config.playerNames[slaveId];

  // Match End Epilogue
  if (state.phase === 'MATCH_END') {
    const p1 = state.scores.p1;
    const p2 = state.scores.p2;
    if (p1 === p2) {
      return {
        key: `match-end-tie`,
        speaker: 'NARRATOR',
        speakerLabel: 'Chamber Verdict',
        mood: 'calm',
        text: 'Twelve grueling rounds end dead even. Neither throne nor shackles claimed victory tonight.',
      };
    }
    const champId: PlayerId = p1 > p2 ? 'p1' : 'p2';
    const loserId: PlayerId = champId === 'p1' ? 'p2' : 'p1';
    const champName = state.config.playerNames[champId];
    const inDebt = state.scores[loserId] < 0;
    return {
      key: `match-end-${champId}`,
      speaker: speakerForPlayer(champId),
      speakerLabel: `${champName} · Match Victor`,
      mood: 'victorious',
      poses: { [champId]: 'victorious', [loserId]: 'shocked' },
      text: inDebt
        ? `“The 12th round closes! ${champName} walks away victorious while ${state.config.playerNames[loserId]} sinks into crimson Teiai debt!”`
        : `“All twelve rounds settled! ${champName} outread every bluff and commands the underground table!”`,
    };
  }

  // Reveal Outcome Reaction
  if (state.lastReveal && (!prev?.lastReveal || prev.round !== state.round || prev.turn !== state.turn)) {
    const rev = state.lastReveal;
    if (rev.winner === 'DRAW') {
      if (state.turn >= 4) {
        return {
          key: `draw-${state.round}-${state.turn}`,
          speaker: speakerForPlayer(slaveId),
          speakerLabel: `${slaveName} (Slave)`,
          mood: 'tense',
          poses: { p1: 'tense', p2: 'tense' },
          text: '“All four Citizens are gone! Nothing left on either side now—only the Emperor and the Slave remain!”',
        };
      }
      return {
        key: `draw-${state.round}-${state.turn}`,
        speaker: speakerForPlayer(emperorId),
        speakerLabel: `${emperorName} (Emperor)`,
        mood: 'calm',
        poses: { p1: 'idle', p2: 'idle' },
        text: `“Citizen meets Citizen... Neither of us blinked on Turn ${state.turn}. Discard them and draw closer to the edge.”`,
      };
    }

    if (rev.upset5x) {
      return {
        key: `win-slave-${state.round}`,
        speaker: speakerForPlayer(slaveId),
        speakerLabel: `${slaveName} (Slave · 5× Upset)`,
        mood: 'victorious',
        poses: { [slaveId]: 'victorious', [emperorId]: 'shocked' },
        text: `“OPEN!! The Slave cuts down the Emperor! Fivefold payout—that’s how the underdog flips the table!”`,
      };
    }

    return {
      key: `win-emp-${state.round}`,
      speaker: speakerForPlayer(emperorId),
      speakerLabel: `${emperorName} (Emperor)`,
      mood: 'smug',
      poses: { [emperorId]: 'confident', [slaveId]: 'shocked' },
      text:
        rev.p1Card === 'SLAVE' || rev.p2Card === 'SLAVE'
          ? `“A desperate Slave crushed by an ordinary Citizen! Power doesn’t even need the Emperor to break you.”`
          : `“The Emperor sweeps the Citizen aside. Calculated, inevitable—another round in the bank.”`,
    };
  }

  // Round 1 Start
  if (state.round === 1 && state.turn === 1 && (state.phase === 'WAGER' || (!prev && state.phase === 'FIRST_PLACE'))) {
    return {
      key: 'round-1-start',
      speaker: speakerForPlayer(emperorId),
      speakerLabel: `${p2Name} vs ${p1Name}`,
      mood: 'smug',
      poses: { [emperorId]: 'confident', [slaveId]: 'tense' },
      text: `“Set 1 begins. ${emperorName} holds the Emperor’s throne; ${slaveName} commands only the Slave. Show me your nerve.”`,
    };
  }

  // Role Swap Start (Rounds 4, 7, 10)
  if (
    state.turn === 1 &&
    (state.round === 4 || state.round === 7 || state.round === 10) &&
    prev?.round !== state.round
  ) {
    return {
      key: `swap-${state.round}`,
      speaker: 'NARRATOR',
      speakerLabel: `Set ${state.setNumber} · Role Switch`,
      mood: 'calm',
      poses: { p1: 'tense', p2: 'tense' },
      text: `Three rounds complete—thrones reversed! ${emperorName} now claims the Emperor side while ${slaveName} takes up the Slave.`,
    };
  }

  // High wager reaction on FIRST_PLACE of Turn 1
  if (
    state.turn === 1 &&
    state.phase === 'FIRST_PLACE' &&
    prev?.phase === 'WAGER' &&
    state.wagerYen >= 500_000
  ) {
    return {
      key: `high-wager-${state.round}`,
      speaker: speakerForPlayer(slaveId),
      speakerLabel: `${slaveName} (Slave)`,
      mood: 'determined',
      poses: { [slaveId]: 'slam', [emperorId]: 'tense' },
      text: `“¥${state.wagerYen.toLocaleString('en-US')} on the table! At 5× return, one read changes the entire match!”`,
    };
  }

  // Turn 5 Climax
  if (state.turn === 5 && state.phase === 'FIRST_PLACE' && prev?.turn !== 5) {
    return {
      key: `turn-5-${state.round}`,
      speaker: 'NARRATOR',
      speakerLabel: 'Final Turn Showdown',
      mood: 'tense',
      poses: { p1: 'tense', p2: 'shocked' },
      text: `Turn 5! All four Citizens are discarded—only Emperor and Slave remain. The Slave rebellion is unavoidable!`,
    };
  }

  // Turn 3 Mid-round pressure
  if (state.turn === 3 && state.phase === 'FIRST_PLACE' && prev?.turn !== 3) {
    return {
      key: `turn-3-${state.round}`,
      speaker: speakerForPlayer(slaveId),
      speakerLabel: `${slaveName} · Psychological Pressure`,
      mood: 'tense',
      poses: { p1: 'tense', p2: 'tense' },
      text: `“Two Citizens burned. Odd turn—Emperor must set first again. Will they strike now or hide behind a third Citizen?”`,
    };
  }

  return null;
}
