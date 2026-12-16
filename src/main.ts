import './styles/main.css';
import { SoundEngine } from './audio/SoundEngine.js';
import { ECardEngine } from './engine/ECardEngine.js';
import type { ClientViewState, PlayerId, WagerMode } from './engine/types.js';
import { LanClient } from './network/LanClient.js';
import { TableScene } from './scene/TableScene.js';
import { buildMatchDialogue, type DialogueLine } from './story/storyData.js';
import { HudController } from './ui/HudController.js';
import { LobbyDialog, type PassPlayStartConfig } from './ui/LobbyDialog.js';
import { RulesAndSummaryDialogs } from './ui/RulesDialog.js';
import { StoryController } from './ui/StoryController.js';

class AppController {
  private readonly sound = new SoundEngine();
  private readonly canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  private readonly stageContainer = document.getElementById('stage-container') as HTMLElement;
  private readonly storyIntroBtn = document.getElementById('story-intro-btn') as HTMLButtonElement;
  private readonly tableScene: TableScene;
  private readonly hud: HudController;
  private readonly lobby: LobbyDialog;
  private readonly dialogs: RulesAndSummaryDialogs;
  private readonly story: StoryController;

  private mode: 'PASS_PLAY' | 'LAN' = 'PASS_PLAY';
  private localEngine: ECardEngine | null = null;
  private localConfig: PassPlayStartConfig | null = null;
  private startingEmperor: PlayerId = 'p1';

  private passPlayViewer: PlayerId | 'SHARED' = 'p1';
  private curtainTarget: PlayerId | 'BOTH_REVEAL' | null = null;
  private selectedCardId: string | null = null;

  private lanClient: LanClient | null = null;
  private lanRoomCode: string | null = null;
  private lanOpponentConnected = true;
  private currentState: ClientViewState | null = null;
  private previousState: ClientViewState | null = null;
  private pendingDialogue: DialogueLine | null = null;
  private summaryShownForMatch = false;

  constructor() {
    this.tableScene = new TableScene(this.canvas, {
      onCardHover: (cardId) => {
        if (cardId) this.sound.playHover();
      },
      onCardClick: (cardId) => {
        if (!this.canCurrentViewerSelectCard()) return;
        if (this.selectedCardId === cardId) {
          this.confirmPlaceCard(cardId);
        } else {
          this.selectCard(cardId);
        }
      },
    });

    this.hud = new HudController({
      onSelectCard: (cardId) => this.selectCard(cardId),
      onConfirmSetCard: (cardId) => this.confirmPlaceCard(cardId),
      onShuffleHand: () => this.shuffleActiveHand(),
      onConfirmWager: (wagerYen) => this.submitWager(wagerYen),
      onOpenCards: () => this.openCards(),
      onAdvanceAfterReveal: () => this.advanceAfterReveal(),
      onCurtainReady: () => this.dismissCurtain(),
      onToggleMute: () => {
        const next = !this.sound.isMuted();
        this.sound.setMuted(next);
        this.hud.setMutedState(next);
      },
      onOpenRules: () => this.dialogs.openRules(),
      onOpenSetup: () => this.lobby.open(this.currentState !== null),
    });

    this.dialogs = new RulesAndSummaryDialogs({
      onRematch: () => this.handleRematch(),
      onReturnToSetup: () => this.lobby.open(false),
    });

    this.lobby = new LobbyDialog({
      onStartPassPlay: (config) => this.startPassPlayMatch(config),
      onCreateLanRoom: (hostName, startingYen, wagerMode) =>
        this.createLanRoom(hostName, startingYen, wagerMode),
      onJoinLanRoom: (roomCode, guestName) => this.joinLanRoom(roomCode, guestName),
      onReplayStoryIntro: () => this.playStoryPrologue(),
    });

    this.story = new StoryController(this.sound, {
      onBeatChange: (beat) => {
        this.tableScene.setStoryBeat(beat);
        this.hud.setZawaActive(beat?.cue === 'SLAVE_REBELLION' || beat?.cue === 'TRIAD_ORBIT');
      },
      onFinishCutscene: () => {
        this.stageContainer.classList.remove('cutscene-mode');
        if (this.currentState) {
          const isCurtained = this.mode === 'PASS_PLAY' && this.curtainTarget !== null;
          this.tableScene.syncState(this.currentState, isCurtained);
          this.hud.setZawaActive(false);
        } else {
          this.lobby.open(false);
        }
      },
    });

    this.storyIntroBtn.addEventListener('click', () => {
      this.lobby.close();
      this.playStoryPrologue();
    });

    this.bindKeyboardShortcuts();

    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    const savedLan = LanClient.loadSavedSession();

    if (roomParam) {
      this.lobby.open(false);
      this.lobby.prefillJoinCode(roomParam);
    } else if (savedLan) {
      this.lobby.open(false);
      this.ensureLanClient().rejoinSaved(savedLan);
    } else {
      this.playStoryPrologue();
    }
  }

  private playStoryPrologue(): void {
    this.stageContainer.classList.add('cutscene-mode');
    this.story.startCutscene();
  }

  private bindKeyboardShortcuts(): void {
    window.addEventListener('keydown', (e) => {
      if (document.querySelector('dialog[open]')) return;

      if (this.story.isCutsceneActive()) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.story.advanceCutscene();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          this.story.finishCutscene();
        }
        return;
      }

      if (!this.currentState) return;

      if (this.curtainTarget) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.dismissCurtain();
        }
        return;
      }

      if (this.currentState.phase === 'READY_TO_OPEN' && e.key === ' ') {
        e.preventDefault();
        this.openCards();
        return;
      }

      if (!this.canCurrentViewerSelectCard()) return;
      const hand = this.hud.getCurrentHand();
      if (e.key >= '1' && e.key <= '5') {
        const idx = Number(e.key) - 1;
        if (hand[idx]) {
          this.selectCard(hand[idx].id);
        }
      } else if (e.key.toLowerCase() === 's') {
        this.shuffleActiveHand();
      } else if (e.key === 'Enter' && this.selectedCardId) {
        e.preventDefault();
        this.confirmPlaceCard(this.selectedCardId);
      }
    });
  }

  private canCurrentViewerSelectCard(): boolean {
    if (!this.currentState || this.curtainTarget) return false;
    const { phase, activeActor, myPlayerId } = this.currentState;
    return (
      (phase === 'FIRST_PLACE' || phase === 'SECOND_PLACE') &&
      myPlayerId !== null &&
      activeActor === myPlayerId
    );
  }

  private selectCard(cardId: string | null): void {
    this.selectedCardId = cardId;
    this.tableScene.setSelectedCard(cardId);
    this.hud.setSelectedCard(cardId);
    if (cardId) this.sound.playHover();
  }

  private ensureLanClient(): LanClient {
    if (this.lanClient) return this.lanClient;
    this.lanClient = new LanClient({
      onRoomCreated: (info) => {
        this.mode = 'LAN';
        this.lanRoomCode = info.roomCode;
        this.lobby.showRoomCreated(info.roomCode);
      },
      onRoomJoined: (info) => {
        this.mode = 'LAN';
        this.lanRoomCode = info.roomCode;
        this.lobby.close();
      },
      onState: (state, connected) => {
        this.lobby.close();
        const oppId: PlayerId = state.myPlayerId === 'p1' ? 'p2' : 'p1';
        this.lanOpponentConnected = connected[oppId];
        this.hud.setLanIndicator(this.lanRoomCode, this.lanOpponentConnected);
        this.applyState(state);
      },
      onOpponentStatus: (connected) => {
        this.lanOpponentConnected = connected.p1 && connected.p2;
        this.hud.setLanIndicator(this.lanRoomCode, this.lanOpponentConnected);
      },
      onError: (msg) => {
        this.lobby.showJoinError(msg);
      },
      onConnectionChange: (online) => {
        if (!online && this.mode === 'LAN') {
          this.hud.setLanIndicator(this.lanRoomCode, false);
        }
      },
    });
    return this.lanClient;
  }

  private startPassPlayMatch(config: PassPlayStartConfig): void {
    if (this.lanClient) {
      this.lanClient.disconnect();
      this.lanRoomCode = null;
    }
    this.mode = 'PASS_PLAY';
    this.hud.setLanIndicator(null, true);
    this.localConfig = config;
    this.startingEmperor = 'p1';
    this.summaryShownForMatch = false;
    this.previousState = null;
    this.pendingDialogue = null;
    this.story.resetMatchDialogue();
    this.dialogs.closeSummary();

    this.localEngine = new ECardEngine({
      playerNames: { p1: config.p1Name, p2: config.p2Name },
      startingYen: config.startingYen,
      wagerMode: config.wagerMode,
    });
    this.syncPassPlayFromEngine(true);
  }

  private createLanRoom(hostName: string, startingYen: number, wagerMode: WagerMode): void {
    this.localEngine = null;
    this.previousState = null;
    this.pendingDialogue = null;
    this.story.resetMatchDialogue();
    this.summaryShownForMatch = false;
    this.ensureLanClient().createRoom(hostName, startingYen, wagerMode);
  }

  private joinLanRoom(roomCode: string, guestName: string): void {
    this.localEngine = null;
    this.previousState = null;
    this.pendingDialogue = null;
    this.story.resetMatchDialogue();
    this.summaryShownForMatch = false;
    this.ensureLanClient().joinRoom(roomCode, guestName);
  }

  private syncPassPlayFromEngine(requireCurtainForNewActor: boolean): void {
    if (!this.localEngine) return;
    const shared = this.localEngine.getClientView('SHARED');

    if (shared.phase === 'WAGER' || shared.phase === 'FIRST_PLACE' || shared.phase === 'SECOND_PLACE') {
      const nextActor = shared.activeActor!;
      if (requireCurtainForNewActor) {
        this.curtainTarget = nextActor;
      }
      this.passPlayViewer = nextActor;
      this.applyState(this.localEngine.getClientView(nextActor));
    } else if (shared.phase === 'READY_TO_OPEN') {
      if (requireCurtainForNewActor) {
        this.curtainTarget = 'BOTH_REVEAL';
      }
      this.passPlayViewer = 'SHARED';
      this.applyState(shared);
    } else {
      this.curtainTarget = null;
      this.passPlayViewer = 'SHARED';
      this.applyState(shared);
    }
  }

  private dismissCurtain(): void {
    if (this.curtainTarget === 'BOTH_REVEAL') {
      this.curtainTarget = null;
      this.openCards();
      return;
    }
    this.curtainTarget = null;
    if (this.localEngine && this.mode === 'PASS_PLAY') {
      this.applyState(this.localEngine.getClientView(this.passPlayViewer));
    }
  }

  private submitWager(wagerYen: number): void {
    this.sound.playHover();
    if (this.mode === 'LAN') {
      this.lanClient?.submitWager(wagerYen);
      return;
    }
    if (!this.localEngine || this.passPlayViewer === 'SHARED') return;
    this.localEngine.submitWager(this.passPlayViewer, wagerYen);
    this.syncPassPlayFromEngine(true);
  }

  private shuffleActiveHand(): void {
    this.sound.playHover();
    this.selectCard(null);
    if (this.mode === 'LAN') {
      this.lanClient?.shuffleHand();
      return;
    }
    if (!this.localEngine || this.passPlayViewer === 'SHARED') return;
    this.localEngine.shuffleHand(this.passPlayViewer);
    this.syncPassPlayFromEngine(false);
  }

  private confirmPlaceCard(cardId: string): void {
    this.sound.playSet();
    this.selectCard(null);
    if (this.mode === 'LAN') {
      this.lanClient?.placeCard(cardId);
      return;
    }
    if (!this.localEngine || this.passPlayViewer === 'SHARED') return;
    this.localEngine.placeCard(this.passPlayViewer, cardId);
    this.syncPassPlayFromEngine(true);
  }

  private openCards(): void {
    this.sound.playOpen();
    if (this.mode === 'LAN') {
      this.lanClient?.openCards();
      return;
    }
    if (!this.localEngine) return;
    this.localEngine.openCards();
    this.syncPassPlayFromEngine(false);
  }

  private advanceAfterReveal(): void {
    if (this.mode === 'LAN') {
      this.lanClient?.advanceAfterReveal();
      return;
    }
    if (!this.localEngine) return;
    if (this.localEngine.getClientView('SHARED').phase === 'MATCH_END') {
      this.dialogs.openSummary(this.localEngine.getClientView('SHARED'));
      return;
    }
    this.localEngine.advanceAfterReveal();
    this.syncPassPlayFromEngine(true);
  }

  private handleRematch(): void {
    this.summaryShownForMatch = false;
    this.previousState = null;
    this.pendingDialogue = null;
    this.story.resetMatchDialogue();
    if (this.mode === 'LAN') {
      this.lanClient?.rematch();
      return;
    }
    if (!this.localConfig) {
      this.lobby.open(false);
      return;
    }
    this.startingEmperor = this.startingEmperor === 'p1' ? 'p2' : 'p1';
    this.localEngine = new ECardEngine({
      playerNames: { p1: this.localConfig.p1Name, p2: this.localConfig.p2Name },
      startingYen: this.localConfig.startingYen,
      wagerMode: this.localConfig.wagerMode,
      startingEmperor: this.startingEmperor,
    });
    this.syncPassPlayFromEngine(true);
  }

  private applyState(state: ClientViewState): void {
    const prevState = this.currentState;
    const prevReveal = prevState?.lastReveal;
    this.previousState = prevState;
    this.currentState = state;
    this.selectCard(null);

    const isCurtained = this.mode === 'PASS_PLAY' && this.curtainTarget !== null;
    this.tableScene.syncState(state, isCurtained);
    this.hud.render(state, {
      isLanMode: this.mode === 'LAN',
      curtainTarget: this.curtainTarget,
    });

    const candidate = buildMatchDialogue(state, this.previousState);
    if (candidate) {
      this.pendingDialogue = candidate;
    }

    if (isCurtained) {
      this.story.showMatchDialogue(null, true);
    } else {
      const toShow = this.pendingDialogue;
      this.pendingDialogue = null;
      this.story.showMatchDialogue(toShow, false);
      if (toShow?.poses) {
        this.tableScene.setPlayerPoses(toShow.poses);
      } else if (state.phase === 'READY_TO_OPEN') {
        this.tableScene.setOpponentPose('tense');
      } else if (state.phase === 'FIRST_PLACE' || state.phase === 'SECOND_PLACE') {
        this.tableScene.setOpponentPose('idle');
      }
    }

    if (state.lastReveal && !prevReveal) {
      if (state.lastReveal.winner === 'DRAW') this.sound.playOutcome('DRAW');
      else if (state.lastReveal.upset5x) this.sound.playOutcome('SLAVE_5X');
      else this.sound.playOutcome('EMPEROR');
    }

    if (state.phase === 'MATCH_END' && !this.summaryShownForMatch) {
      this.summaryShownForMatch = true;
      window.setTimeout(() => {
        if (this.currentState?.phase === 'MATCH_END') {
          this.dialogs.openSummary(this.currentState);
        }
      }, 1500);
    }
  }
}

new AppController();
