import { describe, expect, it } from 'vitest';
import {
  applyRoomForfeit,
  applyRoomMove,
  applyRoomRematchVote,
  applyRoomRoll,
  createRoomState,
  generateRoomCode,
  generateToken,
  resetRoomMatch,
  resolveRules,
  ROOM_CODE_RE,
  sanitizeEmote,
  sanitizeName,
  serializeRoom,
} from '../roomLogic';

describe('Cloudflare Worker GameRoom state machine', () => {
  it('generates valid room codes, tokens, and sanitizes user inputs', () => {
    const code = generateRoomCode();
    expect(ROOM_CODE_RE.test(code)).toBe(true);
    expect(generateToken()).toHaveLength(32);
    expect(sanitizeName('  <b>Gilgamesh!</b>  ')).toBe('bGilgameshb');
    expect(sanitizeName('   ')).toBe('Traveler');
    expect(sanitizeEmote('Nice\nmove!\t')).toBe('Nice move!');
  });

  it('runs a full authoritative roll, illegal move rejection, legal move, forfeit, and rematch', () => {
    const rules = resolveRules('bell'); // 3 dice with 0->4 so rolls are always >= 1
    const room = createRoomState('UR7K4M', rules, false);
    room.seats.light = {
      token: generateToken(),
      name: 'Sargon',
      connected: true,
      disconnectedAt: null,
      wantsRematch: false,
    };
    room.seats.dark = {
      token: generateToken(),
      name: 'Puabi',
      connected: true,
      disconnectedAt: null,
      wantsRematch: false,
    };
    resetRoomMatch(room, 'light');

    // Dark cannot roll on Light's turn
    expect(applyRoomRoll(room, 'dark')).toBe(false);

    // Light rolls deterministically (all false -> 0 promoted to 4 under Bell)
    expect(applyRoomRoll(room, 'light', () => false)).toBe(true);
    expect(room.phase).toBe('SELECT_MOVE');
    expect(room.effectiveRoll).toBe(4);
    expect(room.legalMoves.length).toBe(1);

    // Serialized room only exposes legalMoves to active player
    expect(serializeRoom(room, 'light').legalMoves).toHaveLength(1);
    expect(serializeRoom(room, 'dark').legalMoves).toHaveLength(0);

    // Reject illegal move
    const bad = applyRoomMove(room, 'light', 0, 14);
    expect(bad.ok).toBe(false);

    // Apply legal entry onto rosette square 4 -> grants extra turn under Bell
    const good = applyRoomMove(room, 'light', 0, 4);
    expect(good.ok).toBe(true);
    expect(room.phase).toBe('READY_TO_ROLL');
    expect(room.currentPlayer).toBe('light');
    expect(room.rosettesHit.light).toBe(1);
    expect(room.lastMove?.toStep).toBe(4);

    // Light forfeits -> Dark wins
    expect(applyRoomForfeit(room, 'light')).toBe(true);
    expect(room.phase).toBe('GAME_OVER');
    expect(room.winner).toBe('dark');

    // First rematch vote waits; second resets match with loser (light) starting
    expect(applyRoomRematchVote(room, 'light')).toBe(true);
    expect(room.phase).toBe('GAME_OVER');
    expect(applyRoomRematchVote(room, 'dark')).toBe(true);
    expect(room.phase).toBe('READY_TO_ROLL');
    expect(room.currentPlayer).toBe('light');
    expect(room.turnCount).toBe(1);
    expect(room.pieces.light.every((s) => s === 0)).toBe(true);
  });
});
