import crypto from 'crypto';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  applyMoveToPieces,
  checkWinner,
  describeMove,
  getLegalMoves,
  otherPlayer,
  rollTetrahedralDice,
} from './src/game/engine';
import { RULESET_PRESETS } from './src/game/rulesets';
import { LastMoveInfo, MoveLogEntry, MoveOption, PlayerId, RulesConfig, RulesetId } from './src/game/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProduction = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000;

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_RE = /^[A-Z0-9]{4,8}$/;
const MAX_ROOM_IDLE_MS = 30 * 60 * 1000;
const DISCONNECT_GRACE_MS = 2 * 60 * 1000;
const MAX_ROOMS = 500;
const HEARTBEAT_MS = 30_000;

interface SeatInfo {
  token: string;
  name: string;
  ws: WebSocket | null;
  connected: boolean;
  disconnectedAt: number | null;
  wantsRematch: boolean;
}

interface RoomState {
  code: string;
  createdAt: number;
  updatedAt: number;
  isPublicMatch: boolean;
  rules: RulesConfig;
  seats: Record<PlayerId, SeatInfo | null>;
  phase: 'WAITING' | 'READY_TO_ROLL' | 'SELECT_MOVE' | 'GAME_OVER';
  pieces: Record<PlayerId, number[]>;
  currentPlayer: PlayerId;
  diceFaces: boolean[];
  rawRoll: number | null;
  effectiveRoll: number | null;
  legalMoves: MoveOption[];
  winner: PlayerId | null;
  statusMessage: string;
  turnCount: number;
  captures: Record<PlayerId, number>;
  rosettesHit: Record<PlayerId, number>;
  lastEvent: {
    type: 'roll' | 'move' | 'capture' | 'rosette' | 'bearOff' | 'skip' | 'win';
    player: PlayerId;
    coord?: { row: number; col: number } | null;
    timestamp: number;
  } | null;
  lastMove: LastMoveInfo | null;
  moveLog: MoveLogEntry[];
}

interface QueueEntry {
  ws: WebSocket;
  name: string;
  rules: RulesConfig;
  joinedAt: number;
}

interface SocketMeta {
  roomCode?: string;
  seat?: PlayerId;
  token?: string;
  rateWindow: number;
  rateCount: number;
  alive: boolean;
}

function sanitizeName(input: unknown): string {
  if (typeof input !== 'string') return 'Traveler';
  const cleaned = input.replace(/[^\p{L}\p{N} _'-]/gu, '').trim().slice(0, 18);
  return cleaned.length > 0 ? cleaned : 'Traveler';
}

function sanitizeEmote(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input.replace(/[\r\n\t]/g, ' ').trim().slice(0, 40);
}

function resolveRules(input: unknown): RulesConfig {
  if (typeof input === 'string' && input in RULESET_PRESETS) {
    return { ...RULESET_PRESETS[input as Exclude<RulesetId, 'custom'>] };
  }
  if (input && typeof input === 'object') {
    const obj = input as Partial<RulesConfig>;
    const pieces =
      obj.piecesPerPlayer === 5 || obj.piecesPerPlayer === 6 || obj.piecesPerPlayer === 7
        ? obj.piecesPerPlayer
        : 7;
    const dice = obj.diceCount === 3 || obj.diceCount === 4 ? obj.diceCount : 4;
    const presetKey =
      typeof obj.id === 'string' && obj.id in RULESET_PRESETS
        ? (obj.id as Exclude<RulesetId, 'custom'>)
        : null;
    if (presetKey) {
      return { ...RULESET_PRESETS[presetKey] };
    }
    return {
      ...RULESET_PRESETS.finkel,
      id: 'custom',
      name: 'Custom Ruleset',
      shortName: 'Custom',
      piecesPerPlayer: pieces,
      diceCount: dice,
      zeroCountsAsFour: Boolean(obj.zeroCountsAsFour),
      exactExitRequired: obj.exactExitRequired !== false,
      rosetteExtraTurn: obj.rosetteExtraTurn !== false,
      rosetteSafeFromCapture: obj.rosetteSafeFromCapture !== false,
    };
  }
  return { ...RULESET_PRESETS.finkel };
}

function generateToken(): string {
  return crypto.randomBytes(16).toString('hex');
}

function secureRandomBit(): boolean {
  return crypto.randomInt(0, 2) === 1;
}

export async function createUrServer(options?: {
  attachVite?: boolean;
  disconnectGraceMs?: number;
}) {
  const attachVite = options?.attachVite ?? !isProduction;
  const disconnectGraceMs = options?.disconnectGraceMs ?? DISCONNECT_GRACE_MS;

  const rooms = new Map<string, RoomState>();
  const quickQueue: QueueEntry[] = [];
  const socketMeta = new WeakMap<WebSocket, SocketMeta>();

  function generateRoomCode(): string {
    for (let attempt = 0; attempt < 20; attempt++) {
      let code = '';
      const bytes = crypto.randomBytes(6);
      for (let i = 0; i < 6; i++) {
        code += ROOM_CODE_CHARS[bytes[i] % ROOM_CODE_CHARS.length];
      }
      if (!rooms.has(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  function createRoom(rules: RulesConfig, isPublicMatch: boolean): RoomState | null {
    if (rooms.size >= MAX_ROOMS) return null;
    const code = generateRoomCode();
    const count = rules.piecesPerPlayer;
    const room: RoomState = {
      code,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      isPublicMatch,
      rules,
      seats: { light: null, dark: null },
      phase: 'WAITING',
      pieces: {
        light: Array(count).fill(0),
        dark: Array(count).fill(0),
      },
      currentPlayer: 'light',
      diceFaces: Array(rules.diceCount).fill(false),
      rawRoll: null,
      effectiveRoll: null,
      legalMoves: [],
      winner: null,
      statusMessage: 'Waiting for opponent to join...',
      turnCount: 1,
      captures: { light: 0, dark: 0 },
      rosettesHit: { light: 0, dark: 0 },
      lastEvent: null,
      lastMove: null,
      moveLog: [],
    };
    rooms.set(code, room);
    return room;
  }

  function resetRoomMatch(room: RoomState, startingPlayer: PlayerId) {
    const count = room.rules.piecesPerPlayer;
    room.pieces = { light: Array(count).fill(0), dark: Array(count).fill(0) };
    room.currentPlayer = startingPlayer;
    room.phase = 'READY_TO_ROLL';
    room.diceFaces = Array(room.rules.diceCount).fill(false);
    room.rawRoll = null;
    room.effectiveRoll = null;
    room.legalMoves = [];
    room.winner = null;
    room.turnCount = 1;
    room.captures = { light: 0, dark: 0 };
    room.rosettesHit = { light: 0, dark: 0 };
    room.lastEvent = null;
    room.lastMove = null;
    room.moveLog = [];
    room.updatedAt = Date.now();
    if (room.seats.light) room.seats.light.wantsRematch = false;
    if (room.seats.dark) room.seats.dark.wantsRematch = false;
    const starterName = room.seats[startingPlayer]?.name ?? 'Player';
    room.statusMessage = `${starterName} rolls first.`;
  }

  function serializeRoom(room: RoomState, forSeat: PlayerId) {
    const opponentSeat = otherPlayer(forSeat);
    return {
      code: room.code,
      rules: room.rules,
      yourSeat: forSeat,
      phase: room.phase,
      pieces: room.pieces,
      currentPlayer: room.currentPlayer,
      diceFaces: room.diceFaces,
      rawRoll: room.rawRoll,
      effectiveRoll: room.effectiveRoll,
      legalMoves: room.currentPlayer === forSeat ? room.legalMoves : [],
      winner: room.winner,
      statusMessage: room.statusMessage,
      turnCount: room.turnCount,
      captures: room.captures,
      rosettesHit: room.rosettesHit,
      lastEvent: room.lastEvent,
      lastMove: room.lastMove,
      moveLog: room.moveLog,
      players: {
        light: room.seats.light
          ? {
              name: room.seats.light.name,
              connected: room.seats.light.connected,
              disconnectedAt: room.seats.light.disconnectedAt,
              wantsRematch: room.seats.light.wantsRematch,
            }
          : null,
        dark: room.seats.dark
          ? {
              name: room.seats.dark.name,
              connected: room.seats.dark.connected,
              disconnectedAt: room.seats.dark.disconnectedAt,
              wantsRematch: room.seats.dark.wantsRematch,
            }
          : null,
      },
      isInitiator: forSeat === 'light' && Boolean(room.seats[opponentSeat]),
    };
  }

  function sendJSON(ws: WebSocket | null, payload: unknown): void {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // ignore closed socket race
    }
  }

  function broadcastRoom(room: RoomState): void {
    (['light', 'dark'] as PlayerId[]).forEach((seat) => {
      const info = room.seats[seat];
      if (info?.ws && info.connected) {
        sendJSON(info.ws, {
          type: 'room:state',
          state: serializeRoom(room, seat),
        });
      }
    });
  }

  function appendLog(
    room: RoomState,
    player: PlayerId,
    roll: number,
    description: string,
    kind: MoveLogEntry['kind'],
  ) {
    room.moveLog = [
      {
        id: room.moveLog.length > 0 ? room.moveLog[0].id + 1 : 1,
        turn: room.turnCount,
        player,
        roll,
        description,
        kind,
      },
      ...room.moveLog,
    ].slice(0, 24);
  }

  function removeFromQueue(ws: WebSocket): void {
    const idx = quickQueue.findIndex((e) => e.ws === ws);
    if (idx !== -1) quickQueue.splice(idx, 1);
  }

  function leaveCurrentRoom(ws: WebSocket, explicitLeave: boolean): void {
    const meta = socketMeta.get(ws);
    if (!meta?.roomCode || !meta.seat) return;
    const room = rooms.get(meta.roomCode);
    if (room) {
      const seat = room.seats[meta.seat];
      if (seat && seat.token === meta.token) {
        seat.ws = null;
        seat.connected = false;
        seat.disconnectedAt = Date.now();
        room.updatedAt = Date.now();

        const otherSeat = otherPlayer(meta.seat);
        const other = room.seats[otherSeat];

        if (explicitLeave) {
          if (room.phase === 'WAITING') {
            rooms.delete(room.code);
          } else {
            if (room.phase !== 'GAME_OVER' && other) {
              room.winner = otherSeat;
              room.phase = 'GAME_OVER';
              room.legalMoves = [];
              room.statusMessage = `${seat.name} left the match. ${other.name} wins!`;
              room.lastEvent = { type: 'win', player: otherSeat, timestamp: Date.now() };
            }
            if (other?.ws && other.connected) {
              sendJSON(other.ws, { type: 'peer:status', connected: false, seat: meta.seat, left: true });
              broadcastRoom(room);
            } else {
              rooms.delete(room.code);
            }
          }
        } else {
          // Transient disconnect: keep room alive during grace window for room:rejoin
          if (other?.ws && other.connected) {
            sendJSON(other.ws, { type: 'peer:status', connected: false, seat: meta.seat });
            broadcastRoom(room);
          }
        }
      }
    }
    meta.roomCode = undefined;
    meta.seat = undefined;
    meta.token = undefined;
  }

  function checkRateLimit(ws: WebSocket): boolean {
    const now = Date.now();
    let meta = socketMeta.get(ws);
    if (!meta) {
      meta = { rateWindow: now, rateCount: 0, alive: true };
      socketMeta.set(ws, meta);
    }
    if (now - meta.rateWindow > 2000) {
      meta.rateWindow = now;
      meta.rateCount = 1;
      return true;
    }
    meta.rateCount += 1;
    return meta.rateCount <= 25;
  }

  const app = express();
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      activeRooms: rooms.size,
      waitingInQueue: quickQueue.length,
    });
  });

  if (attachVite) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (isProduction) {
    // Serve ONLY the built frontend bundle from dist/client (never dist/server.js!)
    const clientDir = path.resolve(__dirname, 'client');
    app.use(express.static(clientDir));
    app.get(/^\/(?!api\/|ws$).*/, (_req, res) => {
      res.sendFile(path.join(clientDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });

  // Clean up idle or abandoned rooms periodically
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      const light = room.seats.light;
      const dark = room.seats.dark;
      const noneConnected = !light?.connected && !dark?.connected;
      const bothDisconnectedLongEnough =
        noneConnected &&
        (!light?.disconnectedAt || now - light.disconnectedAt > disconnectGraceMs) &&
        (!dark?.disconnectedAt || now - dark.disconnectedAt > disconnectGraceMs);

      if (now - room.updatedAt > MAX_ROOM_IDLE_MS || bothDisconnectedLongEnough) {
        rooms.delete(code);
      }
    }
  }, 30_000);
  cleanupTimer.unref();

  // Ping/pong heartbeat to terminate dead half-open mobile connections
  const heartbeatTimer = setInterval(() => {
    wss.clients.forEach((ws) => {
      const meta = socketMeta.get(ws);
      if (meta && !meta.alive) {
        ws.terminate();
        return;
      }
      if (meta) meta.alive = false;
      try {
        ws.ping();
      } catch {
        // ignore
      }
    });
  }, HEARTBEAT_MS);
  heartbeatTimer.unref();

  wss.on('connection', (ws) => {
    socketMeta.set(ws, { rateWindow: Date.now(), rateCount: 0, alive: true });

    ws.on('pong', () => {
      const meta = socketMeta.get(ws);
      if (meta) meta.alive = true;
    });

    ws.on('message', (raw) => {
      const meta = socketMeta.get(ws);
      if (meta) meta.alive = true;

      if (!checkRateLimit(ws)) {
        sendJSON(ws, { type: 'error', message: 'Too many requests. Please slow down.' });
        return;
      }

      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        sendJSON(ws, { type: 'error', message: 'Invalid message format.' });
        return;
      }

      const type = typeof msg.type === 'string' ? msg.type : '';
      const activeMeta = socketMeta.get(ws)!;

      // 1. Create a private room
      if (type === 'room:create') {
        removeFromQueue(ws);
        leaveCurrentRoom(ws, true);
        const name = sanitizeName(msg.name);
        const rules = resolveRules(msg.rules);
        const room = createRoom(rules, false);
        if (!room) {
          sendJSON(ws, { type: 'error', message: 'Server is at capacity. Please try again shortly.' });
          return;
        }
        const token = generateToken();
        room.seats.light = {
          token,
          name,
          ws,
          connected: true,
          disconnectedAt: null,
          wantsRematch: false,
        };
        activeMeta.roomCode = room.code;
        activeMeta.seat = 'light';
        activeMeta.token = token;
        sendJSON(ws, {
          type: 'room:joined',
          code: room.code,
          seat: 'light',
          token,
          state: serializeRoom(room, 'light'),
        });
        return;
      }

      // 2. Join a private room by code (strictly rejects joining if both seats are already assigned)
      if (type === 'room:join') {
        removeFromQueue(ws);
        leaveCurrentRoom(ws, true);
        const code = typeof msg.code === 'string' ? msg.code.trim().toUpperCase() : '';
        if (!ROOM_CODE_RE.test(code)) {
          sendJSON(ws, { type: 'error', message: 'Enter a valid room code.' });
          return;
        }
        const room = rooms.get(code);
        if (!room) {
          sendJSON(ws, { type: 'error', message: 'Room not found or expired.' });
          return;
        }
        if (room.seats.light && room.seats.dark) {
          sendJSON(ws, { type: 'error', message: 'This room is already full.' });
          return;
        }
        const name = sanitizeName(msg.name);
        const seat: PlayerId = !room.seats.light ? 'light' : 'dark';
        const token = generateToken();
        room.seats[seat] = {
          token,
          name,
          ws,
          connected: true,
          disconnectedAt: null,
          wantsRematch: false,
        };
        activeMeta.roomCode = room.code;
        activeMeta.seat = seat;
        activeMeta.token = token;

        if (room.seats.light && room.seats.dark) {
          resetRoomMatch(room, 'light');
        }
        sendJSON(ws, {
          type: 'room:joined',
          code: room.code,
          seat,
          token,
          state: serializeRoom(room, seat),
        });
        broadcastRoom(room);
        return;
      }

      // 3. Rejoin existing session after brief mobile drop
      if (type === 'room:rejoin') {
        const code = typeof msg.code === 'string' ? msg.code.trim().toUpperCase() : '';
        const token = typeof msg.token === 'string' ? msg.token : '';
        if (!ROOM_CODE_RE.test(code) || token.length < 16) {
          sendJSON(ws, { type: 'error', message: 'Session could not be restored.' });
          return;
        }
        const room = rooms.get(code);
        if (!room) {
          sendJSON(ws, { type: 'error', message: 'Match ended or expired.' });
          return;
        }
        const matchedSeat: PlayerId | null =
          room.seats.light?.token === token ? 'light' : room.seats.dark?.token === token ? 'dark' : null;
        if (!matchedSeat || !room.seats[matchedSeat]) {
          sendJSON(ws, { type: 'error', message: 'Invalid reconnect token.' });
          return;
        }
        const seatInfo = room.seats[matchedSeat]!;
        seatInfo.ws = ws;
        seatInfo.connected = true;
        seatInfo.disconnectedAt = null;
        room.updatedAt = Date.now();
        activeMeta.roomCode = room.code;
        activeMeta.seat = matchedSeat;
        activeMeta.token = token;
        sendJSON(ws, {
          type: 'room:joined',
          code: room.code,
          seat: matchedSeat,
          token,
          state: serializeRoom(room, matchedSeat),
        });
        broadcastRoom(room);
        return;
      }

      // 4. Quick-Match matchmaking queue
      if (type === 'queue:join') {
        removeFromQueue(ws);
        leaveCurrentRoom(ws, true);
        const name = sanitizeName(msg.name);
        const rules = resolveRules(msg.rules);

        const now = Date.now();
        let partnerIdx = quickQueue.findIndex(
          (entry) => entry.ws.readyState === WebSocket.OPEN && entry.rules.id === rules.id && entry.ws !== ws,
        );
        if (partnerIdx === -1) {
          partnerIdx = quickQueue.findIndex(
            (entry) => entry.ws.readyState === WebSocket.OPEN && now - entry.joinedAt > 5000 && entry.ws !== ws,
          );
        }

        if (partnerIdx !== -1) {
          const [partner] = quickQueue.splice(partnerIdx, 1);
          const room = createRoom(partner.rules, true);
          if (!room) {
            sendJSON(ws, { type: 'error', message: 'Server is at capacity. Please try again shortly.' });
            return;
          }
          const tokenA = generateToken();
          const tokenB = generateToken();
          room.seats.light = {
            token: tokenA,
            name: partner.name,
            ws: partner.ws,
            connected: true,
            disconnectedAt: null,
            wantsRematch: false,
          };
          room.seats.dark = {
            token: tokenB,
            name,
            ws,
            connected: true,
            disconnectedAt: null,
            wantsRematch: false,
          };
          resetRoomMatch(room, 'light');

          const metaA = socketMeta.get(partner.ws);
          if (metaA) {
            metaA.roomCode = room.code;
            metaA.seat = 'light';
            metaA.token = tokenA;
          }
          activeMeta.roomCode = room.code;
          activeMeta.seat = 'dark';
          activeMeta.token = tokenB;

          sendJSON(partner.ws, {
            type: 'room:joined',
            code: room.code,
            seat: 'light',
            token: tokenA,
            state: serializeRoom(room, 'light'),
          });
          sendJSON(ws, {
            type: 'room:joined',
            code: room.code,
            seat: 'dark',
            token: tokenB,
            state: serializeRoom(room, 'dark'),
          });
          broadcastRoom(room);
        } else {
          quickQueue.push({ ws, name, rules, joinedAt: now });
          sendJSON(ws, { type: 'queue:waiting', count: quickQueue.length });
        }
        return;
      }

      if (type === 'queue:leave') {
        removeFromQueue(ws);
        sendJSON(ws, { type: 'queue:left' });
        return;
      }

      if (type === 'room:leave') {
        leaveCurrentRoom(ws, true);
        return;
      }

      // Authenticated room actions below require active room membership
      if (!activeMeta.roomCode || !activeMeta.seat || !activeMeta.token) {
        sendJSON(ws, { type: 'error', message: 'Not in an active match.' });
        return;
      }
      const room = rooms.get(activeMeta.roomCode);
      if (!room) {
        sendJSON(ws, { type: 'error', message: 'Match room expired.' });
        return;
      }
      const seatInfo = room.seats[activeMeta.seat];
      if (!seatInfo || seatInfo.token !== activeMeta.token) {
        sendJSON(ws, { type: 'error', message: 'Unauthorized seat action.' });
        return;
      }
      room.updatedAt = Date.now();

      // 5. WebRTC P2P Signaling relay (offer / answer / ice)
      if (type === 'rtc:offer' || type === 'rtc:answer' || type === 'rtc:ice') {
        const peerSeat = otherPlayer(activeMeta.seat);
        const peer = room.seats[peerSeat];
        if (peer?.ws && peer.connected) {
          sendJSON(peer.ws, {
            type,
            payload: msg.payload,
          });
        }
        return;
      }

      // 5b. Reliable WebSocket fallback for reaction emotes
      if (type === 'match:emote') {
        const text = sanitizeEmote(msg.text);
        if (!text) return;
        const peerSeat = otherPlayer(activeMeta.seat);
        const peer = room.seats[peerSeat];
        if (peer?.ws && peer.connected) {
          sendJSON(peer.ws, {
            type: 'match:emote',
            from: seatInfo.name,
            text,
          });
        }
        return;
      }

      // 6. Server-authoritative Cryptographic Dice Roll
      if (type === 'match:roll') {
        if (room.phase !== 'READY_TO_ROLL' || room.currentPlayer !== activeMeta.seat) {
          return;
        }
        const roll = rollTetrahedralDice(room.rules, secureRandomBit);
        const moves = getLegalMoves(room.pieces, activeMeta.seat, roll.effective, room.rules);
        room.diceFaces = roll.faces;
        room.rawRoll = roll.raw;
        room.effectiveRoll = roll.effective;

        if (moves.length === 0) {
          const nextPlayer = otherPlayer(activeMeta.seat);
          const skipText = `${seatInfo.name} rolled ${roll.effective} — no legal moves. Turn passes.`;
          room.legalMoves = [];
          room.statusMessage = skipText;
          room.lastEvent = { type: 'skip', player: activeMeta.seat, timestamp: Date.now() };
          appendLog(room, activeMeta.seat, roll.effective, skipText, 'skip');
          room.currentPlayer = nextPlayer;
          room.turnCount += 1;
          room.phase = 'READY_TO_ROLL';
          broadcastRoom(room);
          return;
        }

        const promo = roll.raw === 0 && room.rules.zeroCountsAsFour ? ' (0→4)' : '';
        room.legalMoves = moves;
        room.phase = 'SELECT_MOVE';
        room.statusMessage = `${seatInfo.name} rolled ${roll.effective}${promo}. Choose a move.`;
        room.lastEvent = { type: 'roll', player: activeMeta.seat, timestamp: Date.now() };
        broadcastRoom(room);
        return;
      }

      // 7. Server-authoritative Move
      if (type === 'match:move') {
        if (room.phase !== 'SELECT_MOVE' || room.currentPlayer !== activeMeta.seat) {
          return;
        }
        const fromStep = Number(msg.fromStep);
        const toStep = Number(msg.toStep);
        const chosen = room.legalMoves.find((m) => m.fromStep === fromStep && m.toStep === toStep);
        if (!chosen) {
          sendJSON(ws, { type: 'error', message: 'Illegal move.' });
          return;
        }

        room.pieces = applyMoveToPieces(room.pieces, activeMeta.seat, chosen);
        if (chosen.isCapture) room.captures[activeMeta.seat] += 1;
        if (chosen.isRosette) room.rosettesHit[activeMeta.seat] += 1;

        const now = Date.now();
        room.lastMove = {
          player: activeMeta.seat,
          fromStep: chosen.fromStep,
          toStep: chosen.toStep,
          fromCoord: chosen.fromCoord,
          toCoord: chosen.toCoord,
          isCapture: chosen.isCapture,
          isRosette: chosen.isRosette,
          isBearOff: chosen.isBearOff,
          timestamp: now,
        };

        const desc = describeMove(activeMeta.seat, room.effectiveRoll ?? 0, chosen, seatInfo.name);
        const kind: MoveLogEntry['kind'] = chosen.isBearOff
          ? 'bearOff'
          : chosen.isCapture
          ? 'capture'
          : chosen.isRosette
          ? 'rosette'
          : 'move';
        appendLog(room, activeMeta.seat, room.effectiveRoll ?? 0, desc, kind);

        const winner = checkWinner(room.pieces);
        if (winner) {
          room.winner = winner;
          room.phase = 'GAME_OVER';
          room.legalMoves = [];
          const winnerName = room.seats[winner]?.name ?? 'Player';
          room.statusMessage = `${winnerName} wins the match!`;
          room.lastEvent = { type: 'win', player: winner, coord: chosen.toCoord, timestamp: now };
          broadcastRoom(room);
          return;
        }

        const keepTurn = chosen.grantsExtraTurn;
        room.currentPlayer = keepTurn ? activeMeta.seat : otherPlayer(activeMeta.seat);
        room.turnCount = keepTurn ? room.turnCount : room.turnCount + 1;
        room.legalMoves = [];
        room.phase = 'READY_TO_ROLL';
        room.statusMessage = keepTurn
          ? `${seatInfo.name} landed on a rosette and rolls again!`
          : `${room.seats[room.currentPlayer]?.name ?? 'Opponent'}’s turn to roll.`;
        room.lastEvent = {
          type: chosen.isCapture
            ? 'capture'
            : chosen.isRosette
            ? 'rosette'
            : chosen.isBearOff
            ? 'bearOff'
            : 'move',
          player: activeMeta.seat,
          coord: chosen.toCoord,
          timestamp: now,
        };
        broadcastRoom(room);
        return;
      }

      // 8. Forfeit / Resign
      if (type === 'match:forfeit') {
        if (room.phase === 'WAITING' || room.phase === 'GAME_OVER') return;
        const winnerSeat = otherPlayer(activeMeta.seat);
        const winnerName = room.seats[winnerSeat]?.name ?? 'Opponent';
        room.winner = winnerSeat;
        room.phase = 'GAME_OVER';
        room.legalMoves = [];
        room.statusMessage = `${seatInfo.name} resigned. ${winnerName} wins!`;
        room.lastEvent = { type: 'win', player: winnerSeat, timestamp: Date.now() };
        broadcastRoom(room);
        return;
      }

      // 9. Rematch vote
      if (type === 'match:rematch') {
        if (room.phase !== 'GAME_OVER') return;
        seatInfo.wantsRematch = true;
        if (room.seats.light?.wantsRematch && room.seats.dark?.wantsRematch) {
          const nextStarter: PlayerId = room.winner ? otherPlayer(room.winner) : 'light';
          resetRoomMatch(room, nextStarter);
        } else {
          room.statusMessage = `${seatInfo.name} requested a rematch.`;
        }
        broadcastRoom(room);
        return;
      }
    });

    ws.on('close', () => {
      removeFromQueue(ws);
      leaveCurrentRoom(ws, false);
    });
  });

  const close = async () => {
    clearInterval(cleanupTimer);
    clearInterval(heartbeatTimer);
    wss.clients.forEach((client) => client.terminate());
    await new Promise<void>((resolve) => wss.close(() => resolve()));
    await new Promise<void>((resolve) => server.close(() => resolve()));
  };

  return { app, server, wss, rooms, close };
}

const isDirectEntry =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectEntry) {
  createUrServer()
    .then(({ server, close }) => {
      server.listen(PORT, '0.0.0.0', () => {
        console.log(`Royal Game of Ur server listening on http://0.0.0.0:${PORT}`);
      });

      const shutdown = () => {
        void close().finally(() => process.exit(0));
      };
      process.on('SIGTERM', shutdown);
      process.on('SIGINT', shutdown);
    })
    .catch((err) => {
      console.error('Failed to start server:', err);
      process.exit(1);
    });
}
