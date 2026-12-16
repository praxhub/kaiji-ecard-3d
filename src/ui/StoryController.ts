import type { SoundEngine } from '../audio/SoundEngine.js';
import {
  PROLOGUE_BEATS,
  type DialogueLine,
  type StoryCutsceneBeat,
  type StorySpeaker,
} from '../story/storyData.js';
import { renderPortraitSvg } from './portraits.js';

export interface StoryCutsceneCallbacks {
  onBeatChange: (beat: StoryCutsceneBeat | null) => void;
  onFinishCutscene: () => void;
}

export class StoryController {
  // Cutscene Bar DOM
  private readonly cutsceneBar = document.getElementById('story-cutscene-bar') as HTMLElement;
  private readonly cutsceneChapter = document.getElementById('cutscene-chapter') as HTMLElement;
  private readonly cutsceneProgress = document.getElementById('cutscene-progress') as HTMLElement;
  private readonly cutscenePortrait = document.getElementById('cutscene-portrait') as HTMLElement;
  private readonly cutsceneSpeaker = document.getElementById('cutscene-speaker') as HTMLElement;
  private readonly cutsceneText = document.getElementById('cutscene-text') as HTMLElement;
  private readonly cutsceneAutoBtn = document.getElementById('cutscene-auto-btn') as HTMLButtonElement;
  private readonly cutsceneSkipBtn = document.getElementById('cutscene-skip-btn') as HTMLButtonElement;
  private readonly cutsceneNextBtn = document.getElementById('cutscene-next-btn') as HTMLButtonElement;

  // In-Match Dialogue Strip DOM
  private readonly dialogueStrip = document.getElementById('dialogue-strip') as HTMLElement;
  private readonly dialoguePortrait = document.getElementById('dialogue-portrait') as HTMLElement;
  private readonly dialogueSpeaker = document.getElementById('dialogue-speaker') as HTMLElement;
  private readonly dialogueText = document.getElementById('dialogue-text') as HTMLElement;
  private readonly dialogueCloseBtn = document.getElementById('dialogue-close-btn') as HTMLButtonElement;
  private readonly storyToggleBtn = document.getElementById('story-toggle-btn') as HTMLButtonElement;

  private activeCutscene = false;
  private beatIndex = 0;
  private autoPlay = false;
  private dialogueEnabled = true;

  private typingTimer: number | null = null;
  private autoAdvanceTimer: number | null = null;
  private fullCutsceneText = '';
  private typingPos = 0;
  private currentSpeaker: StorySpeaker = 'NARRATOR';

  private matchTypingTimer: number | null = null;
  private lastDialogueKey = '';

  constructor(
    private readonly sound: SoundEngine,
    private readonly callbacks: StoryCutsceneCallbacks,
  ) {
    this.cutsceneNextBtn.addEventListener('click', () => this.advanceCutscene());
    this.cutsceneSkipBtn.addEventListener('click', () => this.finishCutscene());
    this.cutsceneAutoBtn.addEventListener('click', () => {
      this.autoPlay = !this.autoPlay;
      this.cutsceneAutoBtn.textContent = this.autoPlay ? 'Auto: On' : 'Auto: Off';
      this.cutsceneAutoBtn.setAttribute('aria-pressed', this.autoPlay ? 'true' : 'false');
      if (this.autoPlay && this.typingTimer === null && this.activeCutscene) {
        this.scheduleAutoAdvance();
      } else if (!this.autoPlay && this.autoAdvanceTimer !== null) {
        window.clearTimeout(this.autoAdvanceTimer);
        this.autoAdvanceTimer = null;
      }
    });

    this.dialogueCloseBtn.addEventListener('click', () => {
      this.dialogueStrip.hidden = true;
    });

    this.storyToggleBtn.addEventListener('click', () => {
      this.dialogueEnabled = !this.dialogueEnabled;
      this.storyToggleBtn.textContent = this.dialogueEnabled ? 'Dialogue: On' : 'Dialogue: Off';
      this.storyToggleBtn.setAttribute('aria-pressed', this.dialogueEnabled ? 'true' : 'false');
      if (!this.dialogueEnabled) {
        this.dialogueStrip.hidden = true;
      }
    });
  }

  public isCutsceneActive(): boolean {
    return this.activeCutscene;
  }

  public startCutscene(): void {
    this.clearCutsceneTimers();
    this.activeCutscene = true;
    this.beatIndex = 0;
    this.dialogueStrip.hidden = true;
    this.cutsceneBar.hidden = false;
    this.renderCurrentBeat();
    this.cutsceneNextBtn.focus();
  }

  public advanceCutscene(): void {
    if (!this.activeCutscene) return;
    // If still typing, finish current line instantly first
    if (this.typingTimer !== null) {
      window.clearInterval(this.typingTimer);
      this.typingTimer = null;
      this.cutsceneText.textContent = this.fullCutsceneText;
      if (this.autoPlay) this.scheduleAutoAdvance();
      return;
    }

    if (this.beatIndex + 1 >= PROLOGUE_BEATS.length) {
      this.finishCutscene();
      return;
    }
    this.beatIndex += 1;
    this.renderCurrentBeat();
  }

  public finishCutscene(): void {
    if (!this.activeCutscene) return;
    this.clearCutsceneTimers();
    this.activeCutscene = false;
    this.cutsceneBar.hidden = true;
    this.callbacks.onBeatChange(null);
    this.callbacks.onFinishCutscene();
  }

  private clearCutsceneTimers(): void {
    if (this.typingTimer !== null) {
      window.clearInterval(this.typingTimer);
      this.typingTimer = null;
    }
    if (this.autoAdvanceTimer !== null) {
      window.clearTimeout(this.autoAdvanceTimer);
      this.autoAdvanceTimer = null;
    }
  }

  private scheduleAutoAdvance(): void {
    if (this.autoAdvanceTimer !== null) {
      window.clearTimeout(this.autoAdvanceTimer);
    }
    this.autoAdvanceTimer = window.setTimeout(() => {
      if (this.activeCutscene && this.autoPlay) {
        this.advanceCutscene();
      }
    }, 2400);
  }

  private renderCurrentBeat(): void {
    this.clearCutsceneTimers();
    const beat = PROLOGUE_BEATS[this.beatIndex];
    this.callbacks.onBeatChange(beat);

    this.cutsceneChapter.textContent = beat.chapter;
    this.cutsceneProgress.textContent = `${this.beatIndex + 1} / ${PROLOGUE_BEATS.length}`;
    this.cutsceneSpeaker.textContent = beat.speakerTitle;
    this.cutscenePortrait.innerHTML = renderPortraitSvg(beat.speaker, beat.mood);
    this.cutsceneNextBtn.textContent =
      this.beatIndex === PROLOGUE_BEATS.length - 1 ? 'ENTER TABLE ▸' : 'NEXT ▸';

    this.fullCutsceneText = beat.text;
    this.currentSpeaker = beat.speaker;
    this.typingPos = 0;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.cutsceneText.textContent = beat.text;
      if (this.autoPlay) this.scheduleAutoAdvance();
      return;
    }

    this.cutsceneText.textContent = '';
    this.typingTimer = window.setInterval(() => {
      this.typingPos += 2;
      if (this.typingPos >= this.fullCutsceneText.length) {
        this.cutsceneText.textContent = this.fullCutsceneText;
        if (this.typingTimer !== null) {
          window.clearInterval(this.typingTimer);
          this.typingTimer = null;
        }
        if (this.autoPlay) this.scheduleAutoAdvance();
        return;
      }
      this.cutsceneText.textContent = this.fullCutsceneText.slice(0, this.typingPos);
      if (this.typingPos % 6 === 0) {
        this.sound.playVoiceBlip(this.currentSpeaker);
      }
    }, 22);
  }

  public showMatchDialogue(line: DialogueLine | null, isCurtained: boolean): void {
    if (this.activeCutscene || !this.dialogueEnabled || isCurtained) {
      this.dialogueStrip.hidden = true;
      return;
    }
    if (!line || line.key === this.lastDialogueKey) return;
    this.lastDialogueKey = line.key;

    if (this.matchTypingTimer !== null) {
      window.clearInterval(this.matchTypingTimer);
      this.matchTypingTimer = null;
    }

    this.dialogueSpeaker.textContent = line.speakerLabel;
    this.dialoguePortrait.innerHTML = renderPortraitSvg(line.speaker, line.mood);
    this.dialogueStrip.dataset.speaker = line.speaker.toLowerCase();
    this.dialogueStrip.hidden = false;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.dialogueText.textContent = line.text;
      return;
    }

    let pos = 0;
    this.dialogueText.textContent = '';
    this.matchTypingTimer = window.setInterval(() => {
      pos += 3;
      if (pos >= line.text.length) {
        this.dialogueText.textContent = line.text;
        if (this.matchTypingTimer !== null) {
          window.clearInterval(this.matchTypingTimer);
          this.matchTypingTimer = null;
        }
        return;
      }
      this.dialogueText.textContent = line.text.slice(0, pos);
      if (pos % 9 === 0) {
        this.sound.playVoiceBlip(line.speaker);
      }
    }, 24);
  }

  public resetMatchDialogue(): void {
    this.lastDialogueKey = '';
    if (this.matchTypingTimer !== null) {
      window.clearInterval(this.matchTypingTimer);
      this.matchTypingTimer = null;
    }
    this.dialogueStrip.hidden = true;
  }
}
