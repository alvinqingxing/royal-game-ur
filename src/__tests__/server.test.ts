import { AddressInfo } from 'net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createUrServer } from '../../server';

interface TestClient {
  ws: WebSocket;
  messages: Array<Record<string, unknown>>;
  send: (payload: Record<string, unknown>) => void;
  nextMessage: (predicate?: (m: Record<string, unknown>) => boolean, timeoutMs?: number) => Promise<Record<string, unknown>>;
  close: () => Promise<void>;
}

function connectClient(url: string): Promise<TestClient> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const messages: Array<Record<string, unknown>> = [];
    const waiters: Array<{
      predicate?: (m: Record<string, unknown>) => boolean;
      resolve: (m: Record<string, unknown>) => void;
      timer: NodeJS.Timeout;
    }> = [];

    ws.on('message', (raw) => {
      const parsed = JSON.parse(raw.toString()) as Record<string, unknown>;
      const waiterIdx = waiters.findIndex((w) => !w.predicate || w.predicate(parsed));
      if (waiterIdx !== -1) {
        const [w] = waiters.splice(waiterIdx, 1);
        clearTimeout(w.timer);
        w.resolve(parsed);
      } else {
        messages.push(parsed);
      }
    });

    ws.on('open', () => {
      resolve({
        ws,
        messages,
        send: (payload) => ws.send(JSON.stringify(payload)),
        nextMessage: (predicate, timeoutMs = 3000) => {
          const existingIdx = messages.findIndex((m) => !predicate || predicate(m));
          if (existingIdx !== -1) {
            return Promise.resolve(messages.splice(existingIdx, 1)[0]);
          }
          return new Promise((res, rej) => {
            const timer = setTimeout(() => rej(new Error('Timed out waiting for WS message')), timeoutMs);
            waiters.push({ predicate, resolve: res, timer });
          });
        },
        close: () =>
          new Promise<void>((res) => {
            if (ws.readyState === WebSocket.CLOSED) return res();
            ws.once('close', () => res());
            ws.close();
          }),
      });
    });

    ws.on('error', reject);
  });
}

describe('multiplayer WebSocket server', () => {
  let wsUrl = '';
  let closeServer: () => Promise<void>;

  beforeAll(async () => {
    const instance = await createUrServer({ attachVite: false, disconnectGraceMs: 60_000 });
    closeServer = instance.close;
    await new Promise<void>((resolve) => {
      instance.server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = instance.server.address() as AddressInfo;
    wsUrl = `ws://127.0.0.1:${addr.port}/ws`;
  });

  afterAll(async () => {
    await closeServer();
  });

  it('prevents seat hijacking on transient disconnect and allows token rejoin', async () => {
    const p1 = await connectClient(wsUrl);
    const p2 = await connectClient(wsUrl);

    p1.send({ type: 'room:create', name: 'Enki', rules: 'finkel' });
    const created = await p1.nextMessage((m) => m.type === 'room:joined');
    const code = String(created.code);

    p2.send({ type: 'room:join', code, name: 'Inanna' });
    const joined2 = await p2.nextMessage((m) => m.type === 'room:joined');
    const p2Token = String(joined2.token);
    expect(joined2.seat).toBe('dark');

    // Wait for match start broadcast on p1
    await p1.nextMessage((m) => m.type === 'room:state' && (m.state as { phase: string }).phase === 'READY_TO_ROLL');

    // p2 transiently drops connection
    await p2.close();
    await p1.nextMessage((m) => m.type === 'peer:status');

    // Stranger tries to join the same room code while p2 is disconnected
    const intruder = await connectClient(wsUrl);
    intruder.send({ type: 'room:join', code, name: 'Intruder' });
    const err = await intruder.nextMessage((m) => m.type === 'error');
    expect(String(err.message)).toContain('full');

    // Original p2 reconnects using saved session token
    const p2Reconnected = await connectClient(wsUrl);
    p2Reconnected.send({ type: 'room:rejoin', code, token: p2Token });
    const rejoined = await p2Reconnected.nextMessage((m) => m.type === 'room:joined');
    expect(rejoined.seat).toBe('dark');

    await Promise.all([p1.close(), intruder.close(), p2Reconnected.close()]);
  });

  it('validates rolls, rejects illegal moves, relays emotes, and supports forfeit + rematch', async () => {
    const p1 = await connectClient(wsUrl);
    const p2 = await connectClient(wsUrl);

    p1.send({ type: 'room:create', name: 'Sargon', rules: 'bell' });
    const created = await p1.nextMessage((m) => m.type === 'room:joined');
    const code = String(created.code);

    p2.send({ type: 'room:join', code, name: 'Puabi' });
    await p2.nextMessage((m) => m.type === 'room:joined');
    await p1.nextMessage((m) => m.type === 'room:state' && (m.state as { phase: string }).phase === 'READY_TO_ROLL');

    // Emote relay via WebSocket fallback
    p1.send({ type: 'match:emote', text: 'Good luck!' });
    const emote = await p2.nextMessage((m) => m.type === 'match:emote');
    expect(emote.from).toBe('Sargon');
    expect(emote.text).toBe('Good luck!');

    // Bell rules always roll >= 1 (0 -> 4), so p1 gets legal moves
    p1.send({ type: 'match:roll' });
    const afterRoll = await p1.nextMessage(
      (m) => m.type === 'room:state' && (m.state as { phase: string }).phase === 'SELECT_MOVE',
    );
    const state = afterRoll.state as { legalMoves: Array<{ fromStep: number; toStep: number }> };
    expect(state.legalMoves.length).toBeGreaterThan(0);

    // Submitting an illegal move returns an error
    p1.send({ type: 'match:move', fromStep: 0, toStep: 14 });
    const illegal = await p1.nextMessage((m) => m.type === 'error');
    expect(String(illegal.message)).toContain('Illegal');

    // Submitting a legal move succeeds
    const valid = state.legalMoves[0];
    p1.send({ type: 'match:move', fromStep: valid.fromStep, toStep: valid.toStep });
    const afterMove = await p1.nextMessage(
      (m) => m.type === 'room:state' && (m.state as { phase: string }).phase === 'READY_TO_ROLL',
    );
    expect((afterMove.state as { lastMove: unknown }).lastMove).not.toBeNull();

    // p1 forfeits -> p2 wins
    p1.send({ type: 'match:forfeit' });
    const gameOver = await p2.nextMessage(
      (m) => m.type === 'room:state' && (m.state as { phase: string }).phase === 'GAME_OVER',
    );
    expect((gameOver.state as { winner: string }).winner).toBe('dark');

    // Both vote rematch -> resets cleanly
    p1.send({ type: 'match:rematch' });
    p2.send({ type: 'match:rematch' });
    const rematched = await p1.nextMessage(
      (m) => m.type === 'room:state' && (m.state as { phase: string }).phase === 'READY_TO_ROLL',
    );
    expect((rematched.state as { turnCount: number }).turnCount).toBe(1);

    await Promise.all([p1.close(), p2.close()]);
  });
});
