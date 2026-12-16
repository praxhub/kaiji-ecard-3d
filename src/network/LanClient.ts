import type { ClientViewState, PlayerId, WagerMode } from '../engine/types.js';
import type { ClientMessage, ServerMessage } from '../server/protocol.js';

export interface LanSessionInfo {
  roomCode: string;
  playerId: PlayerId;
  playerToken: string;
}

export interface LanCallbacks {
  onRoomCreated: (info: LanSessionInfo) => void;
  onRoomJoined: (info: LanSessionInfo) => void;
  onState: (state: ClientViewState, connected: Record<PlayerId, boolean>) => void;
  onOpponentStatus: (connected: Record<PlayerId, boolean>) => void;
  onError: (message: string) => void;
  onConnectionChange: (online: boolean) => void;
}

const SESSION_STORAGE_KEY = 'kaiji_ecard_lan_session';

export class LanClient {
  private ws: WebSocket | null = null;
  private session: LanSessionInfo | null = null;
  private manualClose = false;
  private reconnectTimer: number | null = null;

  constructor(private readonly callbacks: LanCallbacks) {}

  public static loadSavedSession(): LanSessionInfo | null {
    try {
      const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as LanSessionInfo;
    } catch {
      return null;
    }
  }

  public static clearSavedSession(): void {
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
  }

  private saveSession(info: LanSessionInfo): void {
    this.session = info;
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(info));
    } catch {
      // Ignore storage access errors
    }
  }

  private connect(onOpenSend: () => void): void {
    this.manualClose = false;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const wsUrl = `${protocol}://${window.location.host}/ws`;
    const socket = new WebSocket(wsUrl);
    this.ws = socket;

    socket.addEventListener('open', () => {
      this.callbacks.onConnectionChange(true);
      onOpenSend();
    });

    socket.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data)) as ServerMessage;
      switch (msg.type) {
        case 'ROOM_CREATED': {
          const info: LanSessionInfo = {
            roomCode: msg.roomCode,
            playerId: msg.playerId,
            playerToken: msg.playerToken,
          };
          this.saveSession(info);
          this.callbacks.onRoomCreated(info);
          break;
        }
        case 'ROOM_JOINED': {
          const info: LanSessionInfo = {
            roomCode: msg.roomCode,
            playerId: msg.playerId,
            playerToken: msg.playerToken,
          };
          this.saveSession(info);
          this.callbacks.onRoomJoined(info);
          break;
        }
        case 'MATCH_STATE':
          this.callbacks.onState(msg.state, msg.connected);
          break;
        case 'OPPONENT_STATUS':
          this.callbacks.onOpponentStatus(msg.connected);
          break;
        case 'ERROR':
          this.callbacks.onError(msg.message);
          break;
      }
    });

    socket.addEventListener('close', () => {
      this.callbacks.onConnectionChange(false);
      if (!this.manualClose && this.session) {
        const saved = this.session;
        this.reconnectTimer = window.setTimeout(() => {
          this.connect(() => {
            this.send({
              type: 'REJOIN_ROOM',
              roomCode: saved.roomCode,
              playerToken: saved.playerToken,
            });
          });
        }, 1200);
      }
    });
  }

  public createRoom(playerName: string, startingYen: number, wagerMode: WagerMode): void {
    this.connect(() => {
      this.send({ type: 'CREATE_ROOM', playerName, startingYen, wagerMode });
    });
  }

  public joinRoom(roomCode: string, playerName: string): void {
    this.connect(() => {
      this.send({ type: 'JOIN_ROOM', roomCode: roomCode.trim().toUpperCase(), playerName });
    });
  }

  public rejoinSaved(session: LanSessionInfo): void {
    this.session = session;
    this.connect(() => {
      this.send({
        type: 'REJOIN_ROOM',
        roomCode: session.roomCode,
        playerToken: session.playerToken,
      });
    });
  }

  public submitWager(wagerYen: number): void {
    this.send({ type: 'SUBMIT_WAGER', wagerYen });
  }

  public placeCard(cardId: string): void {
    this.send({ type: 'PLACE_CARD', cardId });
  }

  public shuffleHand(): void {
    this.send({ type: 'SHUFFLE_HAND' });
  }

  public openCards(): void {
    this.send({ type: 'OPEN_CARDS' });
  }

  public advanceAfterReveal(): void {
    this.send({ type: 'ADVANCE_AFTER_REVEAL' });
  }

  public rematch(): void {
    this.send({ type: 'REMATCH' });
  }

  public disconnect(): void {
    this.manualClose = true;
    this.session = null;
    LanClient.clearSavedSession();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }

  private send(msg: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }
}
