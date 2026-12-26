export type PlayerId = 'light' | 'dark';

export type Difficulty = 'novice' | 'strategist' | 'master';

export type RulesetId = 'finkel' | 'quick' | 'bell' | 'masters' | 'custom';

export type TileMotif = 'rosette' | 'eyes' | 'dots4' | 'dots5' | 'cross' | 'labyrinth';

export interface Coord {
  row: number; // 0 (light side), 1 (shared central war lane), 2 (dark side)
  col: number; // 0..7
}

export interface BoardTileDef {
  row: number;
  col: number;
  isRosette: boolean;
  isShared: boolean;
  motif: TileMotif;
}

export interface RulesConfig {
  id: RulesetId;
  name: string;
  shortName: string;
  eraLabel: string;
  scholarLabel: string;
  summary: string;
  historicalNote: string;
  piecesPerPlayer: number; // 5, 6, or 7
  diceCount: number; // 3 or 4 tetrahedral dice
  zeroCountsAsFour: boolean; // If true, rolling all 0s moves 4 spaces
  exactExitRequired: boolean; // If true, must roll exact count past square 14 to bear off
  rosetteExtraTurn: boolean; // Landing on a rosette grants another roll
  rosetteSafeFromCapture: boolean; // Pieces on rosettes cannot be captured
}

export interface MoveOption {
  pieceIndex: number; // index inside player's piece array
  fromStep: number; // 0 = off-board reserve, 1..14 = on board
  toStep: number; // 2..14 = on board, 15 = borne off (scored)
  isEntry: boolean;
  isCapture: boolean;
  capturedPieceIndex?: number;
  isRosette: boolean;
  isBearOff: boolean;
  grantsExtraTurn: boolean;
  fromCoord: Coord | null;
  toCoord: Coord | null; // null when borne off
}

export interface LastMoveInfo {
  player: PlayerId;
  fromStep: number;
  toStep: number;
  fromCoord: Coord | null;
  toCoord: Coord | null;
  isCapture: boolean;
  isRosette: boolean;
  isBearOff: boolean;
  timestamp: number;
}

export type TurnPhase = 'READY_TO_ROLL' | 'ROLLING' | 'SELECT_MOVE' | 'ANIMATING' | 'GAME_OVER';

export interface GameSnapshot {
  pieces: Record<PlayerId, number[]>; // each piece step: 0 = waiting, 1..14 = board, 15 = exited
  currentPlayer: PlayerId;
  lastDiceFaces: boolean[];
  lastRawRoll: number | null;
  lastRollValue: number | null;
  turnCount: number;
  captures: Record<PlayerId, number>;
  rosettesHit: Record<PlayerId, number>;
  moveLog: MoveLogEntry[];
  lastMove: LastMoveInfo | null;
}

export interface GameState {
  rules: RulesConfig;
  difficulty: Difficulty;
  pieces: Record<PlayerId, number[]>;
  currentPlayer: PlayerId;
  phase: TurnPhase;
  diceFaces: boolean[]; // true = marked tip up
  rawRoll: number | null;
  effectiveRoll: number | null;
  legalMoves: MoveOption[];
  winner: PlayerId | null;
  statusMessage: string;
  lastEvent: {
    type: 'roll' | 'move' | 'capture' | 'rosette' | 'bearOff' | 'skip' | 'win';
    player: PlayerId;
    coord?: Coord | null;
    timestamp: number;
  } | null;
  lastMove: LastMoveInfo | null;
  turnCount: number;
  captures: Record<PlayerId, number>;
  rosettesHit: Record<PlayerId, number>;
  undoStack: GameSnapshot[];
  moveLog: MoveLogEntry[];
}

export interface MoveLogEntry {
  id: number;
  turn: number;
  player: PlayerId;
  roll: number;
  description: string;
  kind: 'move' | 'capture' | 'rosette' | 'bearOff' | 'skip';
}

export interface MatchRecord {
  id: string;
  dateISO: string;
  mode?: 'ai' | 'online';
  rulesetId: RulesetId;
  rulesetName: string;
  difficulty: Difficulty | 'online';
  opponentName?: string;
  winner: PlayerId;
  won?: boolean;
  turns: number;
  playerCaptures: number;
  aiCaptures: number;
}

export interface StoredStats {
  wins: number;
  losses: number;
  onlineWins: number;
  onlineLosses: number;
  totalCaptures: number;
  totalRosettes: number;
  currentStreak: number;
  bestStreak: number;
  byRuleset: Record<string, { wins: number; losses: number }>;
  byDifficulty: Record<Difficulty, { wins: number; losses: number }>;
  recentMatches: MatchRecord[];
}

export type FirstPlayerOption = 'human' | 'opponent' | 'random';

export type MobileBoardZoom = 'fit' | 'large';

export interface GameplayPreferences {
  humanSide: PlayerId;
  firstPlayer: FirstPlayerOption;
  autoPlaySingleMove: boolean;
  tapToConfirm: boolean;
  mobileBoardZoom: MobileBoardZoom;
}

export type AppTab = 'play' | 'learn' | 'history' | 'rules' | 'stats';

export type PlayMode = 'ai' | 'local' | 'online';
