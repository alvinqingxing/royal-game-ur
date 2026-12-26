import { DurableObject } from 'cloudflare:workers';
import { otherPlayer } from '../src/game/engine';
import { PlayerId, RulesConfig } from '../src/game/types';
import {
  applyRoomForfeit,
  applyRoomMove,
  applyRoomRematchVote,
  applyRoomRoll,
  createRoomState,
  DISCONNECT_GRACE_MS,
  generateRoomCode,
  generateToken,
  MAX_ROOM_IDLE_MS,
  PersistedRoom,
  resetRoomMatch,
  resolveRules,
  ROOM_CODE_RE,
  sanitizeEmote,
  sanitizeName,
  serializeRoom,
} from './roomLogic';

interface RoomSocketAttachment {
  roomCode: string;
  seat?: PlayerId;
  token?: string;
  rateWindow: number;
  rateCount: number;
}

interface QueueSocketAttachment {
  waiting: boolean;
  name: string;
  rules?: RulesConfig;
  joinedAt: number;
}

function sendJSON(ws: WebSocket, payload: unknown): void {
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // ignore closed socket race
  }
}

export class GameRoom extends DurableObject<Env> {
  private roomCache: PersistedRoom | null | undefined = undefined;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          json TEXT NOT NULL
        )
      `);
    });
  }

  private loadRoom(): PersistedRoom | null {
    if (this.roomCache !== undefined) return this.roomCache;
    const rows = this.ctx.storage.sql
      .exec<{ json: string }>('SELECT json FROM room_state WHERE id = 1')
      .toArray();
    if (rows.length === 0) {
      this.roomCache = null;
      return null;
    }
    this.roomCache = JSON.parse(rows[0].json) as PersistedRoom;
    return this.roomCache;
  }

  private saveRoom(room: PersistedRoom): void {
    this.roomCache = room;
    this.ctx.storage.sql.exec(
      'INSERT OR REPLACE INTO room_state (id, json) VALUES (1, ?)',
      JSON.stringify(room),
    );
  }

  private deleteRoom(): void {
    this.roomCache = null;
    this.ctx.storage.sql.exec('DELETE FROM room_state WHERE id = 1');
  }

  private getAttachment(ws: WebSocket): RoomSocketAttachment {
    const existing = ws.deserializeAttachment() as RoomSocketAttachment | null;
    return (
      existing ?? {
        roomCode: '',
        rateWindow: Date.now(),
        rateCount: 0,
      }
    );
  }

  private setAttachment(ws: WebSocket, next: RoomSocketAttachment): void {
    ws.serializeAttachment(next);
  }

  private checkRateLimit(ws: WebSocket): boolean {
    const now = Date.now();
    const att = this.getAttachment(ws);
    if (now - att.rateWindow > 2000) {
      att.rateWindow = now;
      att.rateCount = 1;
      this.setAttachment(ws, att);
      return true;
    }
    att.rateCount += 1;
    this.setAttachment(ws, att);
    return att.rateCount <= 25;
  }

  private findSeatSocket(seat: PlayerId, token: string): WebSocket | null {
    for (const ws of this.ctx.getWebSockets()) {
      const att = this.getAttachment(ws);
      if (att.seat === seat && att.token === token) {
        return ws;
      }
    }
    return null;
  }

  private broadcastRoom(room: PersistedRoom): void {
    for (const seat of ['light', 'dark'] as PlayerId[]) {
      const info = room.seats[seat];
      if (!info || !info.connected) continue;
      const sock = this.findSeatSocket(seat, info.token);
      if (sock) {
        sendJSON(sock, {
          type: 'room:state',
          state: serializeRoom(room, seat),
        });
      }
    }
  }

  private async scheduleCleanup(delayMs: number): Promise<void> {
    await this.ctx.storage.setAlarm(Date.now() + delayMs);
  }

  // Called via RPC from Matchmaker DO when two Quick Match players are paired
  async initMatchedRoom(
    code: string,
    rules: RulesConfig,
    lightName: string,
    darkName: string,
  ): Promise<{ lightToken: string; darkToken: string }> {
    const room = createRoomState(code, rules, true);
    const lightToken = generateToken();
    const darkToken = generateToken();
    const now = Date.now();
    room.seats.light = {
      token: lightToken,
      name: lightName,
      connected: false,
      disconnectedAt: now,
      wantsRematch: false,
    };
    room.seats.dark = {
      token: darkToken,
      name: darkName,
      connected: false,
      disconnectedAt: now,
      wantsRematch: false,
    };
    resetRoomMatch(room, 'light');
    this.saveRoom(room);
    await this.scheduleCleanup(DISCONNECT_GRACE_MS);
    return { lightToken, darkToken };
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const roomCode = request.headers.get('x-room-code') ?? '';
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server);
    this.setAttachment(server, {
      roomCode,
      rateWindow: Date.now(),
      rateCount: 0,
    });

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (!this.checkRateLimit(ws)) {
      sendJSON(ws, { type: 'error', message: 'Too many requests. Please slow down.' });
      return;
    }

    const rawText = typeof message === 'string' ? message : new TextDecoder().decode(message);
    if (rawText.length > 16 * 1024) {
      sendJSON(ws, { type: 'error', message: 'Message too large.' });
      return;
    }

    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      sendJSON(ws, { type: 'error', message: 'Invalid message format.' });
      return;
    }

    const type = typeof msg.type === 'string' ? msg.type : '';
    const att = this.getAttachment(ws);

    // 1. Create a private room inside this room DO
    if (type === 'room:create') {
      const existing = this.loadRoom();
      if (existing) {
        sendJSON(ws, { type: 'error', message: 'Room code collision. Please try again.' });
        return;
      }
      const code = ROOM_CODE_RE.test(att.roomCode) ? att.roomCode : generateRoomCode();
      const name = sanitizeName(msg.name);
      const rules = resolveRules(msg.rules);
      const room = createRoomState(code, rules, false);
      const token = generateToken();
      room.seats.light = {
        token,
        name,
        connected: true,
        disconnectedAt: null,
        wantsRematch: false,
      };
      this.saveRoom(room);
      this.setAttachment(ws, { ...att, roomCode: code, seat: 'light', token });
      await this.scheduleCleanup(MAX_ROOM_IDLE_MS);

      sendJSON(ws, {
        type: 'room:joined',
        code,
        seat: 'light',
        token,
        state: serializeRoom(room, 'light'),
      });
      return;
    }

    // 2. Join a private room by code (strictly locks both seats once assigned)
    if (type === 'room:join') {
      const room = this.loadRoom();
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
        connected: true,
        disconnectedAt: null,
        wantsRematch: false,
      };
      if (room.seats.light && room.seats.dark) {
        resetRoomMatch(room, 'light');
      }
      this.saveRoom(room);
      this.setAttachment(ws, { ...att, roomCode: room.code, seat, token });
      await this.scheduleCleanup(MAX_ROOM_IDLE_MS);

      sendJSON(ws, {
        type: 'room:joined',
        code: room.code,
        seat,
        token,
        state: serializeRoom(room, seat),
      });
      this.broadcastRoom(room);
      return;
    }

    // 3. Rejoin existing session (also used after Quick Match pairs two players)
    if (type === 'room:rejoin') {
      const token = typeof msg.token === 'string' ? msg.token : '';
      if (token.length < 16) {
        sendJSON(ws, { type: 'error', message: 'Session could not be restored.' });
        return;
      }
      const room = this.loadRoom();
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
      seatInfo.connected = true;
      seatInfo.disconnectedAt = null;
      room.updatedAt = Date.now();
      this.saveRoom(room);
      this.setAttachment(ws, { ...att, roomCode: room.code, seat: matchedSeat, token });
      await this.scheduleCleanup(MAX_ROOM_IDLE_MS);

      sendJSON(ws, {
        type: 'room:joined',
        code: room.code,
        seat: matchedSeat,
        token,
        state: serializeRoom(room, matchedSeat),
      });
      this.broadcastRoom(room);
      return;
    }

    // 4. Explicit leave
    if (type === 'room:leave') {
      await this.handleDisconnect(ws, true);
      try {
        ws.close(1000, 'Left room');
      } catch {
        // ignore
      }
      return;
    }

    // Authenticated room actions below require active seat membership
    if (!att.seat || !att.token) {
      sendJSON(ws, { type: 'error', message: 'Not in an active match.' });
      return;
    }
    const room = this.loadRoom();
    if (!room) {
      sendJSON(ws, { type: 'error', message: 'Match room expired.' });
      return;
    }
    const seatInfo = room.seats[att.seat];
    if (!seatInfo || seatInfo.token !== att.token) {
      sendJSON(ws, { type: 'error', message: 'Unauthorized seat action.' });
      return;
    }

    // 5. WebRTC P2P signaling relay
    if (type === 'rtc:offer' || type === 'rtc:answer' || type === 'rtc:ice') {
      const peerSeat = otherPlayer(att.seat);
      const peer = room.seats[peerSeat];
      if (peer?.connected) {
        const peerSock = this.findSeatSocket(peerSeat, peer.token);
        if (peerSock) sendJSON(peerSock, { type, payload: msg.payload });
      }
      return;
    }

    // 6. Reaction emote relay
    if (type === 'match:emote') {
      const text = sanitizeEmote(msg.text);
      if (!text) return;
      const peerSeat = otherPlayer(att.seat);
      const peer = room.seats[peerSeat];
      if (peer?.connected) {
        const peerSock = this.findSeatSocket(peerSeat, peer.token);
        if (peerSock) sendJSON(peerSock, { type: 'match:emote', from: seatInfo.name, text });
      }
      return;
    }

    // 7. Server-authoritative roll
    if (type === 'match:roll') {
      if (applyRoomRoll(room, att.seat)) {
        this.saveRoom(room);
        await this.scheduleCleanup(MAX_ROOM_IDLE_MS);
        this.broadcastRoom(room);
      }
      return;
    }

    // 8. Server-authoritative move
    if (type === 'match:move') {
      const res = applyRoomMove(room, att.seat, Number(msg.fromStep), Number(msg.toStep));
      if (!res.ok) {
        sendJSON(ws, { type: 'error', message: res.error });
        return;
      }
      this.saveRoom(room);
      await this.scheduleCleanup(MAX_ROOM_IDLE_MS);
      this.broadcastRoom(room);
      return;
    }

    // 9. Forfeit
    if (type === 'match:forfeit') {
      if (applyRoomForfeit(room, att.seat)) {
        this.saveRoom(room);
        this.broadcastRoom(room);
      }
      return;
    }

    // 10. Rematch vote
    if (type === 'match:rematch') {
      if (applyRoomRematchVote(room, att.seat)) {
        this.saveRoom(room);
        this.broadcastRoom(room);
      }
      return;
    }
  }

  private async handleDisconnect(ws: WebSocket, explicitLeave: boolean): Promise<void> {
    const att = this.getAttachment(ws);
    if (!att.seat || !att.token) return;
    const room = this.loadRoom();
    if (!room) return;
    const seat = room.seats[att.seat];
    if (!seat || seat.token !== att.token) return;

    // Ignore close events from a superseded socket if the player already reconnected on a new one
    const activeOtherSock = this.ctx
      .getWebSockets()
      .find((s) => s !== ws && this.getAttachment(s).seat === att.seat && this.getAttachment(s).token === att.token);
    if (activeOtherSock) return;

    seat.connected = false;
    seat.disconnectedAt = Date.now();
    room.updatedAt = Date.now();

    const otherSeat = otherPlayer(att.seat);
    const other = room.seats[otherSeat];

    if (explicitLeave) {
      if (room.phase === 'WAITING') {
        this.deleteRoom();
        return;
      }
      if (room.phase !== 'GAME_OVER' && other) {
        room.winner = otherSeat;
        room.phase = 'GAME_OVER';
        room.legalMoves = [];
        room.statusMessage = `${seat.name} left the match. ${other.name} wins!`;
        room.lastEvent = { type: 'win', player: otherSeat, timestamp: Date.now() };
      }
      this.saveRoom(room);
      if (other?.connected) {
        const otherSock = this.findSeatSocket(otherSeat, other.token);
        if (otherSock) {
          sendJSON(otherSock, { type: 'peer:status', connected: false, seat: att.seat, left: true });
        }
        this.broadcastRoom(room);
      } else {
        this.deleteRoom();
      }
    } else {
      this.saveRoom(room);
      if (other?.connected) {
        const otherSock = this.findSeatSocket(otherSeat, other.token);
        if (otherSock) {
          sendJSON(otherSock, { type: 'peer:status', connected: false, seat: att.seat });
        }
        this.broadcastRoom(room);
      }
      await this.scheduleCleanup(DISCONNECT_GRACE_MS);
    }
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    await this.handleDisconnect(ws, false);
    try {
      ws.close(code, 'Closed');
    } catch {
      // ignore
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.handleDisconnect(ws, false);
    try {
      ws.close(1011, 'WebSocket error');
    } catch {
      // ignore
    }
  }

  async alarm(): Promise<void> {
    const room = this.loadRoom();
    if (!room) return;
    const now = Date.now();
    const light = room.seats.light;
    const dark = room.seats.dark;
    const noneConnected = !light?.connected && !dark?.connected;
    const bothDisconnectedLongEnough =
      noneConnected &&
      (!light?.disconnectedAt || now - light.disconnectedAt >= DISCONNECT_GRACE_MS) &&
      (!dark?.disconnectedAt || now - dark.disconnectedAt >= DISCONNECT_GRACE_MS);

    if (now - room.updatedAt >= MAX_ROOM_IDLE_MS || bothDisconnectedLongEnough) {
      this.deleteRoom();
      for (const sock of this.ctx.getWebSockets()) {
        try {
          sock.close(1000, 'Room expired');
        } catch {
          // ignore
        }
      }
      return;
    }

    // Reschedule check while room remains active
    await this.scheduleCleanup(MAX_ROOM_IDLE_MS);
  }
}

export class Matchmaker extends DurableObject<Env> {
  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({
      waiting: false,
      name: 'Traveler',
      joinedAt: Date.now(),
    } satisfies QueueSocketAttachment);

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const rawText = typeof message === 'string' ? message : new TextDecoder().decode(message);
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      sendJSON(ws, { type: 'error', message: 'Invalid message format.' });
      return;
    }

    const type = typeof msg.type === 'string' ? msg.type : '';

    if (type === 'queue:leave') {
      ws.serializeAttachment({ waiting: false, name: 'Traveler', joinedAt: 0 } satisfies QueueSocketAttachment);
      sendJSON(ws, { type: 'queue:left' });
      try {
        ws.close(1000, 'Left queue');
      } catch {
        // ignore
      }
      return;
    }

    if (type === 'queue:join') {
      const name = sanitizeName(msg.name);
      const rules = resolveRules(msg.rules);
      const now = Date.now();

      const waiters = this.ctx
        .getWebSockets()
        .filter((s) => s !== ws)
        .map((s) => ({ ws: s, att: s.deserializeAttachment() as QueueSocketAttachment | null }))
        .filter((item): item is { ws: WebSocket; att: QueueSocketAttachment } =>
          Boolean(item.att?.waiting && item.att.rules),
        );

      let partner = waiters.find((w) => w.att.rules?.id === rules.id);
      if (!partner) {
        partner = waiters.find((w) => now - w.att.joinedAt > 5000);
      }

      if (partner && partner.att.rules) {
        // Claim partner atomically before awaiting RPC
        partner.ws.serializeAttachment({ ...partner.att, waiting: false });
        ws.serializeAttachment({ waiting: false, name, rules, joinedAt: now });

        const code = generateRoomCode();
        const stub = this.env.GAME_ROOM.getByName(code);
        const { lightToken, darkToken } = await stub.initMatchedRoom(
          code,
          partner.att.rules,
          partner.att.name,
          name,
        );

        sendJSON(partner.ws, { type: 'queue:matched', code, seat: 'light', token: lightToken });
        sendJSON(ws, { type: 'queue:matched', code, seat: 'dark', token: darkToken });

        try {
          partner.ws.close(1000, 'Matched');
        } catch {
          // ignore
        }
        try {
          ws.close(1000, 'Matched');
        } catch {
          // ignore
        }
      } else {
        ws.serializeAttachment({
          waiting: true,
          name,
          rules,
          joinedAt: now,
        } satisfies QueueSocketAttachment);
        sendJSON(ws, { type: 'queue:waiting', count: waiters.length + 1 });
      }
    }
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code, 'Closed');
    } catch {
      // ignore
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    try {
      ws.close(1011, 'WebSocket error');
    } catch {
      // ignore
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      return Response.json({
        ok: true,
        runtime: 'cloudflare-workers',
      });
    }

    if (url.pathname === '/ws/queue') {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return new Response('Expected WebSocket upgrade', { status: 426 });
      }
      const stub = env.MATCHMAKER.getByName('global-queue');
      return stub.fetch(request);
    }

    const roomMatch = url.pathname.match(/^\/ws\/room\/([A-Za-z0-9]{3,8})$/);
    if (roomMatch) {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return new Response('Expected WebSocket upgrade', { status: 426 });
      }
      const rawParam = roomMatch[1].toUpperCase();
      const roomCode = rawParam === 'NEW' ? generateRoomCode() : rawParam;
      if (!ROOM_CODE_RE.test(roomCode)) {
        return new Response('Invalid room code', { status: 400 });
      }

      const headers = new Headers(request.headers);
      headers.set('x-room-code', roomCode);
      const stub = env.GAME_ROOM.getByName(roomCode);
      return stub.fetch(new Request(request, { headers }));
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
