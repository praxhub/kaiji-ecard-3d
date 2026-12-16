import { MAX_WAGER_YEN, MIN_WAGER_YEN, UNIT_YEN } from '../engine/rules.js';
import type { ClientViewState, HandCard, PlayerId } from '../engine/types.js';
import { formatYen } from './RulesDialog.js';

export interface HudCallbacks {
  onSelectCard: (cardId: string | null) => void;
  onConfirmSetCard: (cardId: string) => void;
  onShuffleHand: () => void;
  onConfirmWager: (wagerYen: number) => void;
  onOpenCards: () => void;
  onAdvanceAfterReveal: () => void;
  onCurtainReady: () => void;
  onToggleMute: () => void;
  onOpenRules: () => void;
  onOpenSetup: () => void;
}

export class HudController {
  private readonly roundPill = document.getElementById('round-pill') as HTMLElement;
  private readonly p1Stat = document.getElementById('p1-stat') as HTMLElement;
  private readonly p2Stat = document.getElementById('p2-stat') as HTMLElement;
  private readonly p1Name = document.getElementById('p1-name') as HTMLElement;
  private readonly p2Name = document.getElementById('p2-name') as HTMLElement;
  private readonly p1Role = document.getElementById('p1-role') as HTMLElement;
  private readonly p2Role = document.getElementById('p2-role') as HTMLElement;
  private readonly p1Yen = document.getElementById('p1-yen') as HTMLElement;
  private readonly p2Yen = document.getElementById('p2-yen') as HTMLElement;
  private readonly wagerAmount = document.getElementById('wager-amount') as HTMLElement;

  private readonly lanStatusBtn = document.getElementById('lan-status-btn') as HTMLButtonElement;
  private readonly muteBtn = document.getElementById('mute-btn') as HTMLButtonElement;
  private readonly rulesBtn = document.getElementById('rules-btn') as HTMLButtonElement;
  private readonly newMatchBtn = document.getElementById('new-match-btn') as HTMLButtonElement;

  private readonly turnTag = document.getElementById('turn-tag') as HTMLElement;
  private readonly turnInstruction = document.getElementById('turn-instruction') as HTMLElement;
  private readonly firstMoverLabel = document.getElementById('first-mover-label') as HTMLElement;
  private readonly setStatusLabel = document.getElementById('set-status-label') as HTMLElement;
  private readonly discardsLabel = document.getElementById('discards-label') as HTMLElement;

  private readonly wagerPanel = document.getElementById('wager-panel') as HTMLElement;
  private readonly wagerPreview = document.getElementById('wager-preview') as HTMLOutputElement;
  private readonly wagerDecBtn = document.getElementById('wager-dec') as HTMLButtonElement;
  private readonly wagerIncBtn = document.getElementById('wager-inc') as HTMLButtonElement;
  private readonly confirmWagerBtn = document.getElementById('confirm-wager-btn') as HTMLButtonElement;

  private readonly outcomePanel = document.getElementById('outcome-panel') as HTMLElement;
  private readonly outcomeKicker = document.getElementById('outcome-kicker') as HTMLElement;
  private readonly outcomeTitle = document.getElementById('outcome-title') as HTMLElement;
  private readonly outcomeDetail = document.getElementById('outcome-detail') as HTMLElement;
  private readonly outcomeNextBtn = document.getElementById('outcome-next-btn') as HTMLButtonElement;

  private readonly handDock = document.getElementById('hand-dock') as HTMLElement;
  private readonly handButtons = document.getElementById('hand-buttons') as HTMLElement;
  private readonly shuffleBtn = document.getElementById('shuffle-btn') as HTMLButtonElement;
  private readonly setCardBtn = document.getElementById('set-card-btn') as HTMLButtonElement;
  private readonly openCardsBtn = document.getElementById('open-cards-btn') as HTMLButtonElement;

  private readonly privacyCurtain = document.getElementById('privacy-curtain') as HTMLElement;
  private readonly curtainKicker = document.getElementById('curtain-kicker') as HTMLElement;
  private readonly curtainTitle = document.getElementById('curtain-title') as HTMLElement;
  private readonly curtainRole = document.getElementById('curtain-role') as HTMLElement;
  private readonly curtainHint = document.getElementById('curtain-hint') as HTMLElement;
  private readonly curtainReadyBtn = document.getElementById('curtain-ready-btn') as HTMLButtonElement;

  private readonly disconnectBanner = document.getElementById('disconnect-banner') as HTMLElement;
  private readonly zawaLayer = document.getElementById('zawa-layer') as HTMLElement;
  private readonly liveAnnouncer = document.getElementById('live-announcer') as HTMLElement;

  private pendingWager = 200_000;
  private selectedCardId: string | null = null;
  private currentHand: HandCard[] = [];
  private lastAnnouncement = '';

  constructor(private readonly callbacks: HudCallbacks) {
    this.lanStatusBtn.addEventListener('click', () => this.callbacks.onOpenSetup());
    this.muteBtn.addEventListener('click', () => this.callbacks.onToggleMute());
    this.rulesBtn.addEventListener('click', () => this.callbacks.onOpenRules());
    this.newMatchBtn.addEventListener('click', () => this.callbacks.onOpenSetup());

    this.wagerDecBtn.addEventListener('click', () => this.adjustWager(-UNIT_YEN));
    this.wagerIncBtn.addEventListener('click', () => this.adjustWager(UNIT_YEN));
    this.confirmWagerBtn.addEventListener('click', () => this.callbacks.onConfirmWager(this.pendingWager));

    this.wagerPanel.querySelectorAll<HTMLButtonElement>('[data-wager]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.dataset.wager);
        if (val >= MIN_WAGER_YEN && val <= MAX_WAGER_YEN) {
          this.pendingWager = val;
          this.renderWagerControls();
        }
      });
    });

    this.shuffleBtn.addEventListener('click', () => this.callbacks.onShuffleHand());
    this.setCardBtn.addEventListener('click', () => {
      if (this.selectedCardId) this.callbacks.onConfirmSetCard(this.selectedCardId);
    });
    this.openCardsBtn.addEventListener('click', () => this.callbacks.onOpenCards());
    this.outcomeNextBtn.addEventListener('click', () => this.callbacks.onAdvanceAfterReveal());
    this.curtainReadyBtn.addEventListener('click', () => this.callbacks.onCurtainReady());
  }

  private adjustWager(delta: number): void {
    this.pendingWager = Math.min(MAX_WAGER_YEN, Math.max(MIN_WAGER_YEN, this.pendingWager + delta));
    this.renderWagerControls();
  }

  private renderWagerControls(): void {
    this.wagerPreview.textContent = formatYen(this.pendingWager);
    this.wagerDecBtn.disabled = this.pendingWager <= MIN_WAGER_YEN;
    this.wagerIncBtn.disabled = this.pendingWager >= MAX_WAGER_YEN;
    this.wagerPanel.querySelectorAll<HTMLButtonElement>('[data-wager]').forEach((btn) => {
      const val = Number(btn.dataset.wager);
      btn.classList.toggle('active', val === this.pendingWager);
    });
  }

  public setMutedState(muted: boolean): void {
    this.muteBtn.textContent = muted ? 'Sound: Off' : 'Sound: On';
    this.muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  }

  public setLanIndicator(roomCode: string | null, opponentConnected: boolean): void {
    if (!roomCode) {
      this.lanStatusBtn.hidden = true;
      this.disconnectBanner.hidden = true;
      return;
    }
    this.lanStatusBtn.hidden = false;
    this.lanStatusBtn.textContent = `LAN Room: ${roomCode}`;
    this.disconnectBanner.hidden = opponentConnected;
  }

  public setSelectedCard(cardId: string | null): void {
    this.selectedCardId = cardId;
    this.handButtons.querySelectorAll<HTMLButtonElement>('.hand-card-btn').forEach((btn) => {
      const active = btn.dataset.cardId === cardId;
      btn.classList.toggle('selected', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    this.setCardBtn.disabled = !cardId;
  }

  public getCurrentHand(): HandCard[] {
    return this.currentHand;
  }

  public setZawaActive(active: boolean): void {
    if (!active || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.zawaLayer.replaceChildren();
      return;
    }
    if (this.zawaLayer.childElementCount > 0) return;

    const specs = [
      { top: '18%', left: '8%', delay: '0s', scale: '1.15' },
      { top: '34%', right: '7%', delay: '0.7s', scale: '0.95' },
      { bottom: '24%', left: '12%', delay: '1.2s', scale: '1.05' },
      { bottom: '28%', right: '11%', delay: '0.4s', scale: '1.25' },
    ];

    for (const s of specs) {
      const el = document.createElement('span');
      el.className = 'zawa-glyph';
      el.textContent = 'ざわ…';
      if (s.top) el.style.top = s.top;
      if (s.bottom) el.style.bottom = s.bottom;
      if (s.left) el.style.left = s.left;
      if (s.right) el.style.right = s.right;
      el.style.animationDelay = s.delay;
      el.style.setProperty('--zawa-scale', s.scale);
      this.zawaLayer.appendChild(el);
    }
  }

  public announce(message: string): void {
    if (!message || message === this.lastAnnouncement) return;
    this.lastAnnouncement = message;
    this.liveAnnouncer.textContent = message;
  }

  public render(
    state: ClientViewState,
    options: {
      isLanMode: boolean;
      curtainTarget: PlayerId | 'BOTH_REVEAL' | null;
    },
  ): void {
    const p1Name = state.config.playerNames.p1;
    const p2Name = state.config.playerNames.p2;

    this.roundPill.textContent = `SET ${state.setNumber}/${state.totalSets} · ROUND ${state.round}/${state.totalRounds}`;
    this.p1Name.textContent = p1Name;
    this.p2Name.textContent = p2Name;

    this.p1Role.textContent = state.roles.p1;
    this.p1Role.className = `role-badge ${state.roles.p1.toLowerCase()}`;
    this.p2Role.textContent = state.roles.p2;
    this.p2Role.className = `role-badge ${state.roles.p2.toLowerCase()}`;

    this.p1Yen.textContent = formatYen(state.scores.p1);
    this.p1Yen.classList.toggle('debt', state.scores.p1 < 0);
    this.p2Yen.textContent = formatYen(state.scores.p2);
    this.p2Yen.classList.toggle('debt', state.scores.p2 < 0);

    this.p1Stat.classList.toggle('active-turn', state.activeActor === 'p1');
    this.p2Stat.classList.toggle('active-turn', state.activeActor === 'p2');
    this.wagerAmount.textContent = formatYen(state.wagerYen);

    // Turn & Ledger info
    const firstMoverRole = state.roles[state.firstMover];
    const firstMoverName = state.config.playerNames[state.firstMover];
    this.turnTag.textContent = `TURN ${state.turn} / 5`;
    this.firstMoverLabel.textContent = `${firstMoverName} (${firstMoverRole} · ${
      state.turn % 2 === 1 ? 'Odd Turn' : 'Even Turn'
    })`;

    const setCount = (state.placedSet.p1 ? 1 : 0) + (state.placedSet.p2 ? 1 : 0);
    if (state.phase === 'WAGER') {
      const slaveId: PlayerId = state.roles.p1 === 'SLAVE' ? 'p1' : 'p2';
      this.turnInstruction.textContent = `${state.config.playerNames[slaveId]} (Slave) declares the round wager`;
      this.setStatusLabel.textContent = 'Awaiting Wager';
    } else if (state.phase === 'FIRST_PLACE' || state.phase === 'SECOND_PLACE') {
      const actor = state.activeActor!;
      const actorName = state.config.playerNames[actor];
      const actorRole = state.roles[actor];
      const isMyTurn = !options.isLanMode || state.myPlayerId === actor;
      this.turnInstruction.textContent = isMyTurn
        ? `${actorName} (${actorRole}): Choose a card & SET face-down`
        : `Waiting for ${actorName} (${actorRole}) to SET…`;
      this.setStatusLabel.textContent = setCount === 0 ? '0 / 2 Placed' : '1 / 2 Placed Face-Down';
    } else if (state.phase === 'READY_TO_OPEN') {
      this.turnInstruction.textContent = 'Both cards SET! Press OPEN CARDS to reveal';
      this.setStatusLabel.textContent = '2 / 2 Face-Down (Ready)';
    } else if (state.phase === 'REVEAL') {
      this.turnInstruction.textContent = 'Citizen Draw! Cards discarded';
      this.setStatusLabel.textContent = 'Opened (Draw)';
    } else if (state.phase === 'ROUND_END') {
      this.turnInstruction.textContent = state.rolesSwapNextRound
        ? 'Set complete — Sides will swap next round!'
        : `Round ${state.round} complete`;
      this.setStatusLabel.textContent = 'Round Resolved';
    } else {
      this.turnInstruction.textContent = '12 Rounds Complete!';
      this.setStatusLabel.textContent = 'Match Over';
    }

    this.discardsLabel.textContent =
      state.discards.length === 0
        ? 'None'
        : `${state.discards.length}× Citizen Pair${state.discards.length > 1 ? 's' : ''}`;

    // Privacy Curtain (Pass-and-Play only)
    if (!options.isLanMode && options.curtainTarget) {
      this.privacyCurtain.hidden = false;
      this.wagerPanel.hidden = true;
      this.handDock.hidden = true;
      this.outcomePanel.hidden = true;

      if (options.curtainTarget === 'BOTH_REVEAL') {
        this.curtainKicker.textContent = 'SIMULTANEOUS REVEAL';
        this.curtainTitle.textContent = 'BOTH CARDS ARE SET';
        this.curtainRole.textContent = `Turn ${state.turn} · Round ${state.round} · Stake ${formatYen(state.wagerYen)}`;
        this.curtainHint.textContent = 'Bring both players back to the screen to watch the cards flip!';
        this.curtainReadyBtn.textContent = 'OPEN BOTH CARDS!';
      } else {
        const targetName = state.config.playerNames[options.curtainTarget];
        const targetRole = state.roles[options.curtainTarget];
        const actionDesc =
          state.phase === 'WAGER'
            ? 'Declare the round stake'
            : state.phase === 'FIRST_PLACE'
              ? 'First Mover — SET your card'
              : 'Second Mover — React & SET your card';
        this.curtainKicker.textContent = 'PRIVATE HANDOFF';
        this.curtainTitle.textContent = `PASS CONTROL TO ${targetName.toUpperCase()}`;
        this.curtainRole.textContent = `Role: ${targetRole} · ${actionDesc}`;
        this.curtainHint.textContent = 'Ensure your opponent cannot see your hand before revealing.';
        this.curtainReadyBtn.textContent = `I AM ${targetName.toUpperCase()} — REVEAL`;
      }
      this.setZawaActive(false);
      return;
    }

    this.privacyCurtain.hidden = true;

    // Wager Panel
    const showWager =
      state.phase === 'WAGER' &&
      state.activeActor !== null &&
      (!options.isLanMode || state.myPlayerId === state.activeActor);
    this.wagerPanel.hidden = !showWager;
    if (showWager) {
      this.renderWagerControls();
    }

    // Outcome Panel (REVEAL draw, ROUND_END, or MATCH_END)
    const showOutcome =
      (state.phase === 'REVEAL' || state.phase === 'ROUND_END' || state.phase === 'MATCH_END') &&
      state.lastReveal !== null;
    this.outcomePanel.hidden = !showOutcome;
    if (showOutcome && state.lastReveal) {
      const rev = state.lastReveal;
      if (rev.winner === 'DRAW') {
        this.outcomeKicker.textContent = `TURN ${state.turn} · OPEN!`;
        this.outcomeTitle.textContent = 'CITIZEN DRAW';
        this.outcomeTitle.className = 'outcome-title draw';
        this.outcomeDetail.textContent = `Both Citizens discarded. Proceeding to Turn ${state.turn + 1}.`;
        this.outcomeNextBtn.textContent = `START TURN ${state.turn + 1}`;
      } else {
        const winName = state.config.playerNames[rev.winner];
        this.outcomeKicker.textContent = `ROUND ${state.round} · OPEN!`;
        if (rev.upset5x) {
          this.outcomeTitle.textContent = `SLAVE REBELLION! 5× UPSET`;
          this.outcomeTitle.className = 'outcome-title slave-win';
        } else {
          this.outcomeTitle.textContent = `${winName.toUpperCase()} WINS AS EMPEROR (1×)`;
          this.outcomeTitle.className = 'outcome-title emperor-win';
        }
        const swapNotice = state.rolesSwapNextRound
          ? ' · SET COMPLETE: Sides swap next round!'
          : '';
        this.outcomeDetail.textContent = `${rev.p1Card} vs ${rev.p2Card} — ${winName} wins +${formatYen(rev.payoutYen)}${swapNotice}`;
        this.outcomeNextBtn.textContent =
          state.round >= state.totalRounds ? 'VIEW FINAL STANDINGS' : `START ROUND ${state.round + 1}`;
      }
    }

    // Hand Dock & Accessible Card Controls
    const showDock =
      state.phase === 'FIRST_PLACE' ||
      state.phase === 'SECOND_PLACE' ||
      state.phase === 'READY_TO_OPEN';
    this.handDock.hidden = !showDock;

    if (showDock) {
      this.currentHand = state.myHand;
      const canAct =
        (state.phase === 'FIRST_PLACE' || state.phase === 'SECOND_PLACE') &&
        state.myPlayerId !== null &&
        state.activeActor === state.myPlayerId;

      if (!canAct) {
        this.selectedCardId = null;
      } else if (this.selectedCardId && !state.myHand.some((c) => c.id === this.selectedCardId)) {
        this.selectedCardId = null;
      }

      this.handButtons.replaceChildren();
      state.myHand.forEach((card, index) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `hand-card-btn ${card.type.toLowerCase()}`;
        btn.dataset.cardId = card.id;
        btn.disabled = !canAct;
        btn.setAttribute('aria-pressed', card.id === this.selectedCardId ? 'true' : 'false');
        if (card.id === this.selectedCardId) btn.classList.add('selected');

        const kanji = card.type === 'EMPEROR' ? '皇帝' : card.type === 'SLAVE' ? '奴隷' : '市民';
        btn.innerHTML = `<span class="key-hint">${index + 1}</span><span class="card-kanji">${kanji}</span><span class="card-label">${card.type}</span>`;

        btn.addEventListener('click', () => {
          if (!canAct) return;
          if (this.selectedCardId === card.id) {
            this.callbacks.onConfirmSetCard(card.id);
          } else {
            this.callbacks.onSelectCard(card.id);
          }
        });
        this.handButtons.appendChild(btn);
      });

      this.shuffleBtn.hidden = !canAct || state.myHand.length <= 1;
      this.setCardBtn.hidden = state.phase === 'READY_TO_OPEN' || !canAct;
      this.setCardBtn.disabled = !canAct || !this.selectedCardId;
      this.openCardsBtn.hidden = state.phase !== 'READY_TO_OPEN';
    } else {
      this.currentHand = [];
    }

    const highTension =
      state.phase === 'READY_TO_OPEN' ||
      (state.phase === 'SECOND_PLACE' && state.turn >= 3) ||
      (state.phase === 'ROUND_END' && Boolean(state.lastReveal?.upset5x));
    this.setZawaActive(highTension);
    this.announce(this.turnInstruction.textContent ?? '');
  }
}
