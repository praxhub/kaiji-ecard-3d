import type { WagerMode } from '../engine/types.js';

export interface PassPlayStartConfig {
  p1Name: string;
  p2Name: string;
  startingYen: number;
  wagerMode: WagerMode;
}

export interface LobbyCallbacks {
  onStartPassPlay: (config: PassPlayStartConfig) => void;
  onCreateLanRoom: (hostName: string, startingYen: number, wagerMode: WagerMode) => void;
  onJoinLanRoom: (roomCode: string, guestName: string) => void;
  onReplayStoryIntro: () => void;
}

export class LobbyDialog {
  private readonly dialog = document.getElementById('lobby-dialog') as HTMLDialogElement;
  private readonly closeBtn = document.getElementById('lobby-close-btn') as HTMLButtonElement;
  private readonly storyBtn = document.getElementById('lobby-story-btn') as HTMLButtonElement;

  private readonly tabPassPlay = document.getElementById('tab-passplay') as HTMLButtonElement;
  private readonly tabLanCreate = document.getElementById('tab-lan-create') as HTMLButtonElement;
  private readonly tabLanJoin = document.getElementById('tab-lan-join') as HTMLButtonElement;

  private readonly passPlayForm = document.getElementById('passplay-form') as HTMLFormElement;
  private readonly panelLanCreate = document.getElementById('panel-lan-create') as HTMLDivElement;
  private readonly lanJoinForm = document.getElementById('lan-join-form') as HTMLFormElement;

  private readonly ppP1Input = document.getElementById('pp-p1-name') as HTMLInputElement;
  private readonly ppP2Input = document.getElementById('pp-p2-name') as HTMLInputElement;
  private readonly ppStartingYen = document.getElementById('pp-starting-yen') as HTMLSelectElement;
  private readonly ppWagerMode = document.getElementById('pp-wager-mode') as HTMLSelectElement;

  private readonly lanHostName = document.getElementById('lan-host-name') as HTMLInputElement;
  private readonly lanStartingYen = document.getElementById('lan-starting-yen') as HTMLSelectElement;
  private readonly lanWagerMode = document.getElementById('lan-wager-mode') as HTMLSelectElement;
  private readonly createRoomBtn = document.getElementById('create-room-btn') as HTMLButtonElement;
  private readonly lanRoomBox = document.getElementById('lan-room-box') as HTMLDivElement;
  private readonly createdRoomCode = document.getElementById('created-room-code') as HTMLElement;
  private readonly lanShareUrl = document.getElementById('lan-share-url') as HTMLElement;
  private readonly copyLanUrlBtn = document.getElementById('copy-lan-url-btn') as HTMLButtonElement;
  private readonly lanWaitingStatus = document.getElementById('lan-waiting-status') as HTMLParagraphElement;

  private readonly lanJoinCode = document.getElementById('lan-join-code') as HTMLInputElement;
  private readonly lanGuestName = document.getElementById('lan-guest-name') as HTMLInputElement;
  private readonly lanJoinError = document.getElementById('lan-join-error') as HTMLParagraphElement;

  private canDismiss = false;

  constructor(private readonly callbacks: LobbyCallbacks) {
    const tabs = [this.tabPassPlay, this.tabLanCreate, this.tabLanJoin];
    tabs.forEach((tab, idx) => {
      tab.addEventListener('click', () => this.selectTab(idx));
      tab.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') {
          const next = (idx + 1) % tabs.length;
          this.selectTab(next);
          tabs[next].focus();
        } else if (e.key === 'ArrowLeft') {
          const prev = (idx - 1 + tabs.length) % tabs.length;
          this.selectTab(prev);
          tabs[prev].focus();
        }
      });
    });

    this.passPlayForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this.callbacks.onStartPassPlay({
        p1Name: this.ppP1Input.value.trim() || 'Kaiji',
        p2Name: this.ppP2Input.value.trim() || 'Tonegawa',
        startingYen: Number(this.ppStartingYen.value),
        wagerMode: this.ppWagerMode.value as WagerMode,
      });
      this.close();
    });

    this.createRoomBtn.addEventListener('click', () => {
      this.createRoomBtn.disabled = true;
      this.createRoomBtn.textContent = 'CREATING ROOM…';
      this.callbacks.onCreateLanRoom(
        this.lanHostName.value.trim() || 'Kaiji',
        Number(this.lanStartingYen.value),
        this.lanWagerMode.value as WagerMode,
      );
    });

    this.copyLanUrlBtn.addEventListener('click', async () => {
      const url = this.lanShareUrl.textContent ?? '';
      if (!url) return;
      try {
        await navigator.clipboard.writeText(url);
        this.copyLanUrlBtn.textContent = 'Copied!';
        window.setTimeout(() => {
          this.copyLanUrlBtn.textContent = 'Copy Link';
        }, 1500);
      } catch {
        this.copyLanUrlBtn.textContent = 'Select & Copy';
      }
    });

    this.lanJoinForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this.lanJoinError.hidden = true;
      const code = this.lanJoinCode.value.trim().toUpperCase();
      if (!code) return;
      this.callbacks.onJoinLanRoom(code, this.lanGuestName.value.trim() || 'Tonegawa');
    });

    this.closeBtn.addEventListener('click', () => {
      if (this.canDismiss) this.close();
    });

    this.storyBtn.addEventListener('click', () => {
      this.close();
      this.callbacks.onReplayStoryIntro();
    });

    this.dialog.addEventListener('cancel', (e) => {
      if (!this.canDismiss) {
        e.preventDefault();
      }
    });

    this.dialog.addEventListener('close', () => {
      this.dialog.returnValue = '';
    });
  }

  private selectTab(index: number): void {
    const tabs = [this.tabPassPlay, this.tabLanCreate, this.tabLanJoin];
    const panels = [this.passPlayForm, this.panelLanCreate, this.lanJoinForm];
    tabs.forEach((tab, i) => {
      const active = i === index;
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
      panels[i].hidden = !active;
    });
  }

  public prefillJoinCode(roomCode: string): void {
    this.selectTab(2);
    this.lanJoinCode.value = roomCode.toUpperCase();
  }

  public showRoomCreated(roomCode: string): void {
    this.createRoomBtn.disabled = false;
    this.createRoomBtn.textContent = 'RE-CREATE ROOM';
    this.lanRoomBox.hidden = false;
    this.createdRoomCode.textContent = roomCode;
    this.lanWaitingStatus.textContent = 'Waiting for Player 2 to join…';

    const fallbackUrl = `${window.location.origin}/?room=${roomCode}`;
    this.lanShareUrl.textContent = fallbackUrl;

    void fetch('/api/network-info')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { addresses?: string[]; clientPort?: number } | null) => {
        if (!data?.addresses?.length) return;
        const port = data.clientPort ?? window.location.port;
        const portSuffix = port ? `:${port}` : '';
        const lanUrl = `${window.location.protocol}//${data.addresses[0]}${portSuffix}/?room=${roomCode}`;
        this.lanShareUrl.textContent = lanUrl;
      })
      .catch(() => {
        // Keep origin fallback URL
      });
  }

  public showJoinError(message: string): void {
    this.createRoomBtn.disabled = false;
    this.createRoomBtn.textContent = 'CREATE LAN ROOM';
    this.lanJoinError.textContent = message;
    this.lanJoinError.hidden = false;
  }

  public open(allowDismiss: boolean): void {
    this.canDismiss = allowDismiss;
    this.closeBtn.hidden = !allowDismiss;
    this.dialog.setAttribute('closedby', allowDismiss ? 'any' : 'none');
    if (!this.dialog.open) {
      this.dialog.showModal();
    }
  }

  public close(): void {
    if (this.dialog.open) {
      this.dialog.close();
    }
  }
}
