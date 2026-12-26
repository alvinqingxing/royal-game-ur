import {
  applyMoveToPieces,
  checkWinner,
  describeMove,
  getLegalMoves,
  otherPlayer,
  rollTetrahedralDice,
} from '../src/game/engine';
import { RULESET_PRESETS } from '../src/game/rulesets';
import { LastMoveInfo, MoveLogEntry, MoveOption, PlayerId, RulesConfig, RulesetId } from '../src/game/types';

export const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_RE = /^[A-Z0-9]{4,8}$/;
export const MAX_ROOM_IDLE_MS = 30 * 60 * 1000;
export const DISCONNECT_GRACE_MS = 2 * 60 * 1000;

export interface PersistedSeat {
  token: string;
  name: string;
  connected: boolean;
  disconnectedAt: number | null;
  wantsRematch: boolean;
}

export interface PersistedRoom {
  code: string;
  createdAt: number;
  updatedAt: number;
  isPublicMatch: boolean;
  rules: RulesConfig;
  seats: Record<PlayerId, PersistedSeat | null>;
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

export function sanitizeName(input: unknown): string {
  if (typeof input !== 'string') return 'Traveler';
  const cleaned = input.replace(/[^\p{L}\p{N} _'-]/gu, '').trim().slice(0, 18);
  return cleaned.length > 0 ? cleaned : 'Traveler';
}

export function sanitizeEmote(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input.replace(/[\r\n\t]/g, ' ').trim().slice(0, 40);
}

export function resolveRules(input: unknown): RulesConfig {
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

export function generateRoomCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_CHARS[bytes[i] % ROOM_CODE_CHARS.length];
  }
  return code;
}

export function generateToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function secureRandomBit(): boolean {
  const byte = new Uint8Array(1);
  crypto.getRandomValues(byte);
  return (byte[0] & 1) === 1;
}

export function createRoomState(code: string, rules: RulesConfig, isPublicMatch: boolean): PersistedRoom {
  const count = rules.piecesPerPlayer;
  const now = Date.now();
  return {
    code,
    createdAt: now,
    updatedAt: now,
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
}

export function resetRoomMatch(room: PersistedRoom, startingPlayer: PlayerId): void {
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

export function serializeRoom(room: PersistedRoom, forSeat: PlayerId) {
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

function appendLog(
  room: PersistedRoom,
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

export function applyRoomRoll(
  room: PersistedRoom,
  seat: PlayerId,
  randomBit: () => boolean = secureRandomBit,
): boolean {
  if (room.phase !== 'READY_TO_ROLL' || room.currentPlayer !== seat) return false;
  const seatInfo = room.seats[seat];
  if (!seatInfo) return false;

  const roll = rollTetrahedralDice(room.rules, randomBit);
  const moves = getLegalMoves(room.pieces, seat, roll.effective, room.rules);
  const now = Date.now();
  room.diceFaces = roll.faces;
  room.rawRoll = roll.raw;
  room.effectiveRoll = roll.effective;
  room.updatedAt = now;

  if (moves.length === 0) {
    const nextPlayer = otherPlayer(seat);
    const skipText = `${seatInfo.name} rolled ${roll.effective} — no legal moves. Turn passes.`;
    room.legalMoves = [];
    room.statusMessage = skipText;
    room.lastEvent = { type: 'skip', player: seat, timestamp: now };
    appendLog(room, seat, roll.effective, skipText, 'skip');
    room.currentPlayer = nextPlayer;
    room.turnCount += 1;
    room.phase = 'READY_TO_ROLL';
    return true;
  }

  const promo = roll.raw === 0 && room.rules.zeroCountsAsFour ? ' (0→4)' : '';
  room.legalMoves = moves;
  room.phase = 'SELECT_MOVE';
  room.statusMessage = `${seatInfo.name} rolled ${roll.effective}${promo}. Choose a move.`;
  room.lastEvent = { type: 'roll', player: seat, timestamp: now };
  return true;
}

export function applyRoomMove(
  room: PersistedRoom,
  seat: PlayerId,
  fromStep: number,
  toStep: number,
): { ok: true } | { ok: false; error: string } {
  if (room.phase !== 'SELECT_MOVE' || room.currentPlayer !== seat) {
    return { ok: false, error: 'Not your move.' };
  }
  const seatInfo = room.seats[seat];
  if (!seatInfo) return { ok: false, error: 'Unauthorized seat.' };

  const chosen = room.legalMoves.find((m) => m.fromStep === fromStep && m.toStep === toStep);
  if (!chosen) return { ok: false, error: 'Illegal move.' };

  const now = Date.now();
  room.pieces = applyMoveToPieces(room.pieces, seat, chosen);
  if (chosen.isCapture) room.captures[seat] += 1;
  if (chosen.isRosette) room.rosettesHit[seat] += 1;
  room.updatedAt = now;

  room.lastMove = {
    player: seat,
    fromStep: chosen.fromStep,
    toStep: chosen.toStep,
    fromCoord: chosen.fromCoord,
    toCoord: chosen.toCoord,
    isCapture: chosen.isCapture,
    isRosette: chosen.isRosette,
    isBearOff: chosen.isBearOff,
    timestamp: now,
  };

  const desc = describeMove(seat, room.effectiveRoll ?? 0, chosen, seatInfo.name);
  const kind: MoveLogEntry['kind'] = chosen.isBearOff
    ? 'bearOff'
    : chosen.isCapture
    ? 'capture'
    : chosen.isRosette
    ? 'rosette'
    : 'move';
  appendLog(room, seat, room.effectiveRoll ?? 0, desc, kind);

  const winner = checkWinner(room.pieces);
  if (winner) {
    room.winner = winner;
    room.phase = 'GAME_OVER';
    room.legalMoves = [];
    const winnerName = room.seats[winner]?.name ?? 'Player';
    room.statusMessage = `${winnerName} wins the match!`;
    room.lastEvent = { type: 'win', player: winner, coord: chosen.toCoord, timestamp: now };
    return { ok: true };
  }

  const keepTurn = chosen.grantsExtraTurn;
  room.currentPlayer = keepTurn ? seat : otherPlayer(seat);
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
    player: seat,
    coord: chosen.toCoord,
    timestamp: now,
  };
  return { ok: true };
}

export function applyRoomForfeit(room: PersistedRoom, seat: PlayerId): boolean {
  if (room.phase === 'WAITING' || room.phase === 'GAME_OVER') return false;
  const seatInfo = room.seats[seat];
  if (!seatInfo) return false;
  const winnerSeat = otherPlayer(seat);
  const winnerName = room.seats[winnerSeat]?.name ?? 'Opponent';
  const now = Date.now();
  room.winner = winnerSeat;
  room.phase = 'GAME_OVER';
  room.legalMoves = [];
  room.updatedAt = now;
  room.statusMessage = `${seatInfo.name} resigned. ${winnerName} wins!`;
  room.lastEvent = { type: 'win', player: winnerSeat, timestamp: now };
  return true;
}

export function applyRoomRematchVote(room: PersistedRoom, seat: PlayerId): boolean {
  if (room.phase !== 'GAME_OVER') return false;
  const seatInfo = room.seats[seat];
  if (!seatInfo) return false;
  seatInfo.wantsRematch = true;
  room.updatedAt = Date.now();
  if (room.seats.light?.wantsRematch && room.seats.dark?.wantsRematch) {
    const nextStarter: PlayerId = room.winner ? otherPlayer(room.winner) : 'light';
    resetRoomMatch(room, nextStarter);
  } else {
    room.statusMessage = `${seatInfo.name} requested a rematch.`;
  }
  return true;
}
