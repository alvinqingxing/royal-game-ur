import { BEAR_OFF_STEP, isRosetteStep, isSharedStep, PATH_LENGTH, stepToCoord } from './rulesets';
import {
  Coord,
  Difficulty,
  GameSnapshot,
  GameState,
  MoveLogEntry,
  MoveOption,
  PlayerId,
  RulesConfig,
} from './types';

export function otherPlayer(player: PlayerId): PlayerId {
  return player === 'light' ? 'dark' : 'light';
}

export function createInitialGameState(
  rules: RulesConfig,
  difficulty: Difficulty,
  startingPlayer: PlayerId = 'light',
  startingLabel?: string,
): GameState {
  const count = rules.piecesPerPlayer;
  const statusMessage = startingLabel
    ? `${startingLabel} rolls first.`
    : startingPlayer === 'light'
    ? 'Roll the dice to begin.'
    : 'Opponent is ready to roll.';
  return {
    rules,
    difficulty,
    pieces: {
      light: Array(count).fill(0),
      dark: Array(count).fill(0),
    },
    currentPlayer: startingPlayer,
    phase: 'READY_TO_ROLL',
    diceFaces: Array(rules.diceCount).fill(false),
    rawRoll: null,
    effectiveRoll: null,
    legalMoves: [],
    winner: null,
    statusMessage,
    lastEvent: null,
    lastMove: null,
    turnCount: 1,
    captures: { light: 0, dark: 0 },
    rosettesHit: { light: 0, dark: 0 },
    undoStack: [],
    moveLog: [],
  };
}

export function rollTetrahedralDice(
  rules: RulesConfig,
  randomBit: () => boolean = () => Math.random() < 0.5,
): {
  faces: boolean[];
  raw: number;
  effective: number;
} {
  const faces = Array.from({ length: rules.diceCount }, () => randomBit());
  const raw = faces.filter(Boolean).length;
  const effective = raw === 0 && rules.zeroCountsAsFour ? 4 : raw;
  return { faces, raw, effective };
}

export function getLegalMoves(
  pieces: Record<PlayerId, number[]>,
  player: PlayerId,
  roll: number,
  rules: RulesConfig,
): MoveOption[] {
  if (roll <= 0) return [];

  const own = pieces[player];
  const opp = pieces[otherPlayer(player)];
  const moves: MoveOption[] = [];
  const seenFromSteps = new Set<number>();

  for (let i = 0; i < own.length; i++) {
    const fromStep = own[i];
    if (fromStep >= BEAR_OFF_STEP) continue; // Already exited

    // Only list one representative entry move from reserve (all waiting pieces are identical)
    if (fromStep === 0) {
      if (seenFromSteps.has(0)) continue;
      seenFromSteps.add(0);
    }

    const rawDest = fromStep + roll;

    // Bearing off check
    if (rawDest >= BEAR_OFF_STEP) {
      if (rules.exactExitRequired && rawDest > BEAR_OFF_STEP) {
        continue;
      }
      moves.push({
        pieceIndex: i,
        fromStep,
        toStep: BEAR_OFF_STEP,
        isEntry: false,
        isCapture: false,
        isRosette: false,
        isBearOff: true,
        grantsExtraTurn: false,
        fromCoord: stepToCoord(player, fromStep),
        toCoord: null,
      });
      continue;
    }

    // Cannot land on own piece
    if (own.some((s, idx) => idx !== i && s === rawDest)) {
      continue;
    }

    // Check shared battleground interaction
    let isCapture = false;
    let capturedPieceIndex: number | undefined;
    if (isSharedStep(rawDest)) {
      const oppIdx = opp.findIndex((s) => s === rawDest);
      if (oppIdx !== -1) {
        if (rules.rosetteSafeFromCapture && isRosetteStep(rawDest)) {
          continue; // Safe rosette blocks capture & entry
        }
        isCapture = true;
        capturedPieceIndex = oppIdx;
      }
    }

    const isRosette = isRosetteStep(rawDest);
    moves.push({
      pieceIndex: i,
      fromStep,
      toStep: rawDest,
      isEntry: fromStep === 0,
      isCapture,
      capturedPieceIndex,
      isRosette,
      isBearOff: false,
      grantsExtraTurn: isRosette && rules.rosetteExtraTurn,
      fromCoord: stepToCoord(player, fromStep),
      toCoord: stepToCoord(player, rawDest),
    });
  }

  // Sort moves nicely: exits first, captures, rosettes, further pieces
  return moves.sort((a, b) => {
    if (a.isBearOff !== b.isBearOff) return a.isBearOff ? -1 : 1;
    if (a.isCapture !== b.isCapture) return a.isCapture ? -1 : 1;
    if (a.isRosette !== b.isRosette) return a.isRosette ? -1 : 1;
    return b.fromStep - a.fromStep;
  });
}

export function getIntermediatePathCoords(player: PlayerId, fromStep: number, toStep: number): Coord[] {
  const start = fromStep === 0 ? 1 : fromStep + 1;
  const end = Math.min(toStep, PATH_LENGTH);
  const coords: Coord[] = [];
  for (let s = start; s <= end; s++) {
    const c = stepToCoord(player, s);
    if (c) coords.push(c);
  }
  return coords;
}

export function takeSnapshot(state: GameState): GameSnapshot {
  return {
    pieces: {
      light: [...state.pieces.light],
      dark: [...state.pieces.dark],
    },
    currentPlayer: state.currentPlayer,
    lastDiceFaces: [...state.diceFaces],
    lastRawRoll: state.rawRoll,
    lastRollValue: state.effectiveRoll,
    turnCount: state.turnCount,
    captures: { ...state.captures },
    rosettesHit: { ...state.rosettesHit },
    moveLog: [...state.moveLog],
    lastMove: state.lastMove ? { ...state.lastMove } : null,
  };
}

export function describeMove(
  player: PlayerId,
  roll: number,
  move: MoveOption,
  actorLabel?: string,
): string {
  const actor = actorLabel ?? (player === 'light' ? 'You' : 'Computer');
  if (move.isBearOff) return `${actor} bore off a piece with a ${roll}.`;
  if (move.isCapture && move.isRosette) return `${actor} captured a piece on a rosette!`;
  if (move.isCapture) return `${actor} captured on square ${move.toStep} and sent it back.`;
  if (move.isEntry && move.grantsExtraTurn) return `${actor} entered onto a rosette — extra roll!`;
  if (move.isEntry) return `${actor} entered a piece to square ${move.toStep}.`;
  if (move.grantsExtraTurn) return `${actor} landed on a rosette — roll again!`;
  if (move.isRosette) return `${actor} reached a safe rosette on square ${move.toStep}.`;
  return `${actor} moved square ${move.fromStep} → ${move.toStep}.`;
}

export function applyMoveToPieces(
  pieces: Record<PlayerId, number[]>,
  player: PlayerId,
  move: MoveOption,
): Record<PlayerId, number[]> {
  const opp = otherPlayer(player);
  const nextOwn = [...pieces[player]];
  const nextOpp = [...pieces[opp]];
  nextOwn[move.pieceIndex] = move.toStep;
  if (move.isCapture && move.capturedPieceIndex !== undefined) {
    nextOpp[move.capturedPieceIndex] = 0;
  }
  return player === 'light'
    ? { light: nextOwn, dark: nextOpp }
    : { light: nextOpp, dark: nextOwn };
}

export function checkWinner(pieces: Record<PlayerId, number[]>): PlayerId | null {
  if (pieces.light.every((s) => s >= BEAR_OFF_STEP)) return 'light';
  if (pieces.dark.every((s) => s >= BEAR_OFF_STEP)) return 'dark';
  return null;
}

export function countPieces(pieces: number[]): { reserve: number; board: number; scored: number } {
  let reserve = 0;
  let board = 0;
  let scored = 0;
  for (const s of pieces) {
    if (s === 0) reserve++;
    else if (s >= BEAR_OFF_STEP) scored++;
    else board++;
  }
  return { reserve, board, scored };
}

export function buildMoveLogEntry(
  prevLog: MoveLogEntry[],
  turn: number,
  player: PlayerId,
  roll: number,
  description: string,
  kind: MoveLogEntry['kind'],
): MoveLogEntry[] {
  const next: MoveLogEntry = {
    id: prevLog.length > 0 ? prevLog[0].id + 1 : 1,
    turn,
    player,
    roll,
    description,
    kind,
  };
  return [next, ...prevLog].slice(0, 24);
}

export function formatStepProgress(pieces: number[]): number {
  const maxTotal = pieces.length * BEAR_OFF_STEP;
  if (maxTotal === 0) return 0;
  const sum = pieces.reduce((acc, s) => acc + Math.min(s, BEAR_OFF_STEP), 0);
  return Math.round((sum / maxTotal) * 100);
}
