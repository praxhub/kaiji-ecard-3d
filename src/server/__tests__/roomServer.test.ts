import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { ServerMessage } from '../protocol.js';
import { createLanServer, type LanServerInstance } from '../roomServer.js';

class TestSocketClient {
  public readonly ws: WebSocket;
  private readonly queue: ServerMessage[] = [];
  private readonly waiters: Array<(msg: ServerMessage) => void> = [];

  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ws.on('message', (data) => {
      const msg = JSON.parse(data.toString()) as ServerMessage;
      const waiter = this.waiters.shift();
      if (waiter) {
        waiter(msg);
      } else {
        this.queue.push(msg);
      }
    });
  }

  public async open(): Promise<void> {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise<void>((resolve, reject) => {
      this.ws.once('open', () => resolve());
      this.ws.once('error', reject);
    });
  }

  public send(payload: unknown): void {
    this.ws.send(JSON.stringify(payload));
  }

  public async nextMessage(): Promise<ServerMessage> {
    if (this.queue.length > 0) {
      return this.queue.shift()!;
    }
    return await new Promise<ServerMessage>((resolve) => {
      this.waiters.push(resolve);
    });
  }

  public async nextMatching<T extends ServerMessage['type']>(
    type: T,
  ): Promise<Extract<ServerMessage, { type: T }>> {
    while (true) {
      const msg = await this.nextMessage();
      if (msg.type === type) {
        return msg as Extract<ServerMessage, { type: T }>;
      }
    }
  }
}

describe('LAN Room Server', () => {
  let serverInstance: LanServerInstance | null = null;

  afterEach(async () => {
    if (serverInstance) {
      await serverInstance.close();
      serverInstance = null;
    }
  });

  it('connects two clients, redacts opponent cards until OPEN, and supports rejoin', async () => {
    serverInstance = await createLanServer({ port: 0, host: '127.0.0.1' });
    const url = `ws://127.0.0.1:${serverInstance.port}/ws`;

    const c1 = new TestSocketClient(url);
    const c2 = new TestSocketClient(url);
    await Promise.all([c1.open(), c2.open()]);

    c1.send({
      type: 'CREATE_ROOM',
      playerName: 'Kaiji',
      startingYen: 3_000_000,
      wagerMode: 'SLAVE_CHOICE',
    });
    const created = await c1.nextMatching('ROOM_CREATED');
    expect(created.roomCode).toHaveLength(4);
    expect(created.playerId).toBe('p1');

    c2.send({
      type: 'JOIN_ROOM',
      roomCode: created.roomCode,
      playerName: 'Tonegawa',
    });
    const joined = await c2.nextMatching('ROOM_JOINED');
    expect(joined.playerId).toBe('p2');

    const p1Start = await c1.nextMatching('MATCH_STATE');
    const p2Start = await c2.nextMatching('MATCH_STATE');

    expect(p1Start.state.myPlayerId).toBe('p1');
    expect(p2Start.state.myPlayerId).toBe('p2');
    expect(p1Start.state.myHand).toHaveLength(5);
    expect(p2Start.state.myHand).toHaveLength(5);
    expect(p1Start.state.lastReveal).toBeNull();

    // P2 is Slave in Round 1 and sets wager
    c2.send({ type: 'SUBMIT_WAGER', wagerYen: 500_000 });
    const p1AfterWager = await c1.nextMatching('MATCH_STATE');
    await c2.nextMatching('MATCH_STATE');
    expect(p1AfterWager.state.phase).toBe('FIRST_PLACE');

    // P1 places Emperor first
    const empCard = p1AfterWager.state.myHand.find((c) => c.type === 'EMPEROR')!;
    c1.send({ type: 'PLACE_CARD', cardId: empCard.id });

    const p1AfterSet1 = await c1.nextMatching('MATCH_STATE');
    const p2AfterSet1 = await c2.nextMatching('MATCH_STATE');
    expect(p1AfterSet1.state.lastReveal).toBeNull();
    expect(p2AfterSet1.state.placedSet.p1).toBe(true);
    expect(p2AfterSet1.state.lastReveal).toBeNull();

    // P2 reconnect test mid-turn
    c2.ws.close();
    const p1DisconnectNotice = await c1.nextMatching('MATCH_STATE');
    expect(p1DisconnectNotice.connected.p2).toBe(false);

    const c2Rejoin = new TestSocketClient(url);
    await c2Rejoin.open();
    c2Rejoin.send({
      type: 'REJOIN_ROOM',
      roomCode: created.roomCode,
      playerToken: joined.playerToken,
    });
    const rejoined = await c2Rejoin.nextMatching('ROOM_JOINED');
    expect(rejoined.playerId).toBe('p2');

    await c1.nextMatching('MATCH_STATE');
    const p2RejoinedState = await c2Rejoin.nextMatching('MATCH_STATE');
    expect(p2RejoinedState.connected.p2).toBe(true);

    // P2 places Slave and opens
    const slaveCard = p2RejoinedState.state.myHand.find((c) => c.type === 'SLAVE')!;
    c2Rejoin.send({ type: 'PLACE_CARD', cardId: slaveCard.id });

    await c1.nextMatching('MATCH_STATE');
    const p2Ready = await c2Rejoin.nextMatching('MATCH_STATE');
    expect(p2Ready.state.phase).toBe('READY_TO_OPEN');
    expect(p2Ready.state.lastReveal).toBeNull();

    c1.send({ type: 'OPEN_CARDS' });
    const p1Open = await c1.nextMatching('MATCH_STATE');
    const p2Open = await c2Rejoin.nextMatching('MATCH_STATE');

    expect(p1Open.state.lastReveal?.winner).toBe('p2');
    expect(p1Open.state.lastReveal?.payoutYen).toBe(2_500_000);
    expect(p2Open.state.scores.p2).toBe(5_500_000);

    c1.ws.close();
    c2Rejoin.ws.close();
  });
});
