import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import { ECardEngine } from '../engine/ECardEngine.js';
import type { PlayerId, WagerMode } from '../engine/types.js';
import type { ClientMessage, ServerMessage } from './protocol.js';

interface RoomSeat {
  name: string;
  token: string;
  socket: WebSocket | null;
}

interface Room {
  code: string;
  startingYen: number;
  wagerMode: WagerMode;
  startingEmperor: PlayerId;
  seats: {
    p1: RoomSeat;
    p2: RoomSeat | null;
  };
  engine: ECardEngine | null;
  lastActivity: number;
}

interface SocketMeta {
  roomCode?: string;
  playerId?: PlayerId;
}

export interface LanServerOptions {
  port?: number;
  host?: string;
  staticDir?: string;
  clientPort?: number;
}

export interface LanServerInstance {
  server: http.Server;
  wss: WebSocketServer;
  port: number;
  close: () => Promise<void>;
}

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_IDLE_TTL_MS = 1000 * 60 * 60 * 3; // 3 hours

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

export function getLanAddresses(): string[] {
  const interfaces = os.networkInterfaces();
  const addresses: string[] = [];
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal) {
        addresses.push(entry.address);
      }
    }
  }
  return addresses;
}

function generateRoomCode(existing: Map<string, Room>): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
    }
    if (!existing.has(code)) return code;
  }
  return randomUUID().slice(0, 6).toUpperCase();
}

function sendJson(socket: WebSocket | null, payload: ServerMessage): void {
  if (!socket || socket.readyState !== WebSocket.OPEN) return;
  socket.send(JSON.stringify(payload));
}

export async function createLanServer(options: LanServerOptions = {}): Promise<LanServerInstance> {
  const port = options.port ?? 3001;
  const host = options.host ?? '0.0.0.0';
  const staticDir = options.staticDir ? path.resolve(options.staticDir) : undefined;
  const clientPort = options.clientPort ?? port;

  const rooms = new Map<string, Room>();
  const socketMeta = new WeakMap<WebSocket, SocketMeta>();

  const broadcastState = (room: Room) => {
    const connected: Record<PlayerId, boolean> = {
      p1: room.seats.p1.socket?.readyState === WebSocket.OPEN,
      p2: room.seats.p2?.socket?.readyState === WebSocket.OPEN,
    };

    if (!room.engine) {
      sendJson(room.seats.p1.socket, { type: 'OPPONENT_STATUS', connected });
      return;
    }

    sendJson(room.seats.p1.socket, {
      type: 'MATCH_STATE',
      state: room.engine.getClientView('p1'),
      connected,
    });

    if (room.seats.p2) {
      sendJson(room.seats.p2.socket, {
        type: 'MATCH_STATE',
        state: room.engine.getClientView('p2'),
        connected,
      });
    }
  };

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

    if (req.method === 'GET' && reqUrl.pathname === '/api/network-info') {
      const addresses = getLanAddresses();
      const addrInfo = server.address();
      const actualPort = typeof addrInfo === 'object' && addrInfo ? addrInfo.port : port;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          addresses,
          serverPort: actualPort,
          clientPort: options.clientPort ?? actualPort,
        }),
      );
      return;
    }

    if (staticDir && req.method === 'GET') {
      const cleanPath = reqUrl.pathname === '/' ? '/index.html' : reqUrl.pathname;
      const targetPath = path.resolve(staticDir, `.${cleanPath}`);
      if (!targetPath.startsWith(staticDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      const filePath = fs.existsSync(targetPath) && fs.statSync(targetPath).isFile()
        ? targetPath
        : path.join(staticDir, 'index.html');

      if (fs.existsSync(filePath)) {
        const ext = path.extname(filePath);
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
    }

    res.writeHead(404);
    res.end('Not found');
  });

  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);
    if (reqUrl.pathname !== '/ws' && reqUrl.pathname !== '/') {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  const detachSocket = (ws: WebSocket) => {
    const meta = socketMeta.get(ws);
    if (!meta?.roomCode || !meta.playerId) return;
    const room = rooms.get(meta.roomCode);
    if (!room) return;
    const seat = meta.playerId === 'p1' ? room.seats.p1 : room.seats.p2;
    if (seat && seat.socket === ws) {
      seat.socket = null;
      broadcastState(room);
    }
  };

  wss.on('connection', (ws) => {
    socketMeta.set(ws, {});

    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientMessage;
      } catch {
        sendJson(ws, { type: 'ERROR', message: 'Invalid message format.' });
        return;
      }

      try {
        switch (msg.type) {
          case 'CREATE_ROOM': {
            detachSocket(ws);
            const code = generateRoomCode(rooms);
            const token = randomUUID();
            const safeStartingYen =
              typeof msg.startingYen === 'number' && msg.startingYen > 0 ? msg.startingYen : 3_000_000;
            const wagerMode: WagerMode =
              msg.wagerMode === 'FIXED_200K' ? 'FIXED_200K' : 'SLAVE_CHOICE';

            const room: Room = {
              code,
              startingYen: safeStartingYen,
              wagerMode,
              startingEmperor: 'p1',
              seats: {
                p1: {
                  name: msg.playerName?.trim().slice(0, 20) || 'Player 1',
                  token,
                  socket: ws,
                },
                p2: null,
              },
              engine: null,
              lastActivity: Date.now(),
            };

            rooms.set(code, room);
            socketMeta.set(ws, { roomCode: code, playerId: 'p1' });
            sendJson(ws, {
              type: 'ROOM_CREATED',
              roomCode: code,
              playerId: 'p1',
              playerToken: token,
            });
            break;
          }

          case 'JOIN_ROOM': {
            const code = msg.roomCode?.trim().toUpperCase();
            const room = code ? rooms.get(code) : undefined;
            if (!room) {
              sendJson(ws, { type: 'ERROR', message: `Room "${code || ''}" was not found.` });
              return;
            }
            if (room.seats.p2) {
              sendJson(ws, { type: 'ERROR', message: `Room ${code} already has 2 players.` });
              return;
            }

            detachSocket(ws);
            const token = randomUUID();
            const p2Name = msg.playerName?.trim().slice(0, 20) || 'Player 2';
            room.seats.p2 = {
              name: p2Name,
              token,
              socket: ws,
            };
            room.engine = new ECardEngine({
              playerNames: { p1: room.seats.p1.name, p2: p2Name },
              startingYen: room.startingYen,
              wagerMode: room.wagerMode,
              startingEmperor: room.startingEmperor,
            });
            room.lastActivity = Date.now();
            socketMeta.set(ws, { roomCode: code, playerId: 'p2' });

            sendJson(ws, {
              type: 'ROOM_JOINED',
              roomCode: code,
              playerId: 'p2',
              playerToken: token,
            });
            broadcastState(room);
            break;
          }

          case 'REJOIN_ROOM': {
            const code = msg.roomCode?.trim().toUpperCase();
            const room = code ? rooms.get(code) : undefined;
            if (!room) {
              sendJson(ws, { type: 'ERROR', message: 'Saved room has expired.' });
              return;
            }

            let matchedSeat: PlayerId | null = null;
            if (room.seats.p1.token === msg.playerToken) {
              matchedSeat = 'p1';
            } else if (room.seats.p2?.token === msg.playerToken) {
              matchedSeat = 'p2';
            }

            if (!matchedSeat) {
              sendJson(ws, { type: 'ERROR', message: 'Invalid session token for room.' });
              return;
            }

            detachSocket(ws);
            const seat = matchedSeat === 'p1' ? room.seats.p1 : room.seats.p2!;
            seat.socket = ws;
            room.lastActivity = Date.now();
            socketMeta.set(ws, { roomCode: code, playerId: matchedSeat });

            sendJson(ws, {
              type: 'ROOM_JOINED',
              roomCode: code,
              playerId: matchedSeat,
              playerToken: seat.token,
            });
            broadcastState(room);
            break;
          }

          default: {
            const meta = socketMeta.get(ws);
            if (!meta?.roomCode || !meta.playerId) {
              sendJson(ws, { type: 'ERROR', message: 'Not joined to an active room.' });
              return;
            }
            const room = rooms.get(meta.roomCode);
            if (!room?.engine) {
              sendJson(ws, { type: 'ERROR', message: 'Match has not started yet.' });
              return;
            }
            room.lastActivity = Date.now();

            if (msg.type === 'SUBMIT_WAGER') {
              room.engine.submitWager(meta.playerId, msg.wagerYen);
            } else if (msg.type === 'PLACE_CARD') {
              room.engine.placeCard(meta.playerId, msg.cardId);
            } else if (msg.type === 'SHUFFLE_HAND') {
              room.engine.shuffleHand(meta.playerId);
            } else if (msg.type === 'OPEN_CARDS') {
              room.engine.openCards();
            } else if (msg.type === 'ADVANCE_AFTER_REVEAL') {
              room.engine.advanceAfterReveal();
            } else if (msg.type === 'REMATCH') {
              const currentView = room.engine.getClientView(meta.playerId);
              if (currentView.phase !== 'MATCH_END') {
                throw new Error('Rematch is only allowed after all 12 rounds finish.');
              }
              room.startingEmperor = room.startingEmperor === 'p1' ? 'p2' : 'p1';
              room.engine = new ECardEngine({
                playerNames: {
                  p1: room.seats.p1.name,
                  p2: room.seats.p2?.name ?? 'Player 2',
                },
                startingYen: room.startingYen,
                wagerMode: room.wagerMode,
                startingEmperor: room.startingEmperor,
              });
            }

            broadcastState(room);
          }
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unexpected server error';
        sendJson(ws, { type: 'ERROR', message });
      }
    });

    ws.on('close', () => {
      detachSocket(ws);
    });
  });

  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms) {
      if (now - room.lastActivity > ROOM_IDLE_TTL_MS) {
        rooms.delete(code);
      }
    }
  }, 60_000);
  cleanupTimer.unref();

  await new Promise<void>((resolve) => {
    server.listen(port, host, () => resolve());
  });

  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : port;
  void clientPort;

  return {
    server,
    wss,
    port: actualPort,
    close: () =>
      new Promise<void>((resolve, reject) => {
        clearInterval(cleanupTimer);
        for (const client of wss.clients) {
          client.terminate();
        }
        wss.close(() => {
          server.close((err) => {
            if (err) reject(err);
            else resolve();
          });
        });
      }),
  };
}
