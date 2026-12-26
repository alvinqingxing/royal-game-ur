import { BoardTileDef, Coord, PlayerId, RulesConfig, RulesetId, TileMotif } from './types';

const BOARD_ROWS = 3;
const BOARD_COLS = 8;
export const PATH_LENGTH = 14;
export const BEAR_OFF_STEP = 15;

// Exact British Museum BM 120834 / Royal Game of Ur 20-square layout
// Missing cutout squares: (0,4), (0,5), (2,4), (2,5)
export function isValidBoardCell(row: number, col: number): boolean {
  if (row < 0 || row >= BOARD_ROWS || col < 0 || col >= BOARD_COLS) return false;
  if ((row === 0 || row === 2) && (col === 4 || col === 5)) return false;
  return true;
}

// 5 iconic rosettes on BM 120834
export function isRosetteCoord(row: number, col: number): boolean {
  return (
    (row === 0 && col === 0) ||
    (row === 2 && col === 0) ||
    (row === 1 && col === 3) ||
    (row === 0 && col === 6) ||
    (row === 2 && col === 6)
  );
}

// Authentic geometric inlay motifs echoing the shell/lapis/red-limestone squares
function motifForCell(row: number, col: number): TileMotif {
  if (isRosetteCoord(row, col)) return 'rosette';
  if (row === 1 && col === 1) return 'dots5';
  if (row === 1 && col === 4) return 'eyes';
  if (row === 1 && col === 6) return 'dots5';
  if (row === 1 && col === 7) return 'cross';
  if ((row === 0 || row === 2) && col === 1) return 'eyes';
  if ((row === 0 || row === 2) && col === 2) return 'dots4';
  if ((row === 0 || row === 2) && col === 3) return 'dots5';
  if ((row === 0 || row === 2) && col === 7) return 'dots4';
  if (row === 1 && col === 0) return 'dots4';
  if (row === 1 && col === 2) return 'labyrinth';
  if (row === 1 && col === 5) return 'dots4';
  return 'dots4';
}

export const BOARD_TILES: BoardTileDef[] = [];
for (let row = 0; row < BOARD_ROWS; row++) {
  for (let col = 0; col < BOARD_COLS; col++) {
    if (isValidBoardCell(row, col)) {
      BOARD_TILES.push({
        row,
        col,
        isRosette: isRosetteCoord(row, col),
        isShared: row === 1,
        motif: motifForCell(row, col),
      });
    }
  }
}

// Canonical 14-square path (steps 1..14; step 0 is waiting off-board; step 15 is borne off)
// Player enters at their private lane next to the cutout (col 3), marches left to the rosette (col 0),
// enters the shared central war lane (row 1, col 0 -> col 7), crosses the narrow bridge (cols 4-5),
// loops onto their private end lane (col 7), finishes on the final rosette (col 6), and exits past col 6!
export const PLAYER_PATHS: Record<PlayerId, Coord[]> = {
  light: [
    { row: 0, col: 3 }, // 1
    { row: 0, col: 2 }, // 2
    { row: 0, col: 1 }, // 3
    { row: 0, col: 0 }, // 4 (Rosette)
    { row: 1, col: 0 }, // 5 (Shared war lane starts)
    { row: 1, col: 1 }, // 6
    { row: 1, col: 2 }, // 7
    { row: 1, col: 3 }, // 8 (Central Rosette)
    { row: 1, col: 4 }, // 9 (Bridge)
    { row: 1, col: 5 }, // 10 (Bridge)
    { row: 1, col: 6 }, // 11
    { row: 1, col: 7 }, // 12 (Shared war lane ends)
    { row: 0, col: 7 }, // 13
    { row: 0, col: 6 }, // 14 (Final Rosette)
  ],
  dark: [
    { row: 2, col: 3 }, // 1
    { row: 2, col: 2 }, // 2
    { row: 2, col: 1 }, // 3
    { row: 2, col: 0 }, // 4 (Rosette)
    { row: 1, col: 0 }, // 5 (Shared war lane starts)
    { row: 1, col: 1 }, // 6
    { row: 1, col: 2 }, // 7
    { row: 1, col: 3 }, // 8 (Central Rosette)
    { row: 1, col: 4 }, // 9 (Bridge)
    { row: 1, col: 5 }, // 10 (Bridge)
    { row: 1, col: 6 }, // 11
    { row: 1, col: 7 }, // 12 (Shared war lane ends)
    { row: 2, col: 7 }, // 13
    { row: 2, col: 6 }, // 14 (Final Rosette)
  ],
};

export function stepToCoord(player: PlayerId, step: number): Coord | null {
  if (step < 1 || step > PATH_LENGTH) return null;
  return PLAYER_PATHS[player][step - 1];
}

export function isRosetteStep(step: number): boolean {
  return step === 4 || step === 8 || step === 14;
}

export function isSharedStep(step: number): boolean {
  return step >= 5 && step <= 12;
}

export function coordKey(row: number, col: number): string {
  return `${row},${col}`;
}

export const RULESET_PRESETS: Record<Exclude<RulesetId, 'custom'>, RulesConfig> = {
  finkel: {
    id: 'finkel',
    name: 'Irving Finkel (Standard)',
    shortName: 'Finkel',
    eraLabel: '177 BCE Babylonian Tablet',
    scholarLabel: 'British Museum Standard',
    summary: '7 pieces, 4 tetrahedral dice (0 skips), exact exit, and rosettes grant both safety and an extra roll.',
    historicalNote:
      'Popularized by British Museum curator Dr. Irving Finkel after deciphering a 2nd-century BCE cuneiform tablet written by Itti-Marduk-balāṭu. It balances tense captures along the central lane with thrilling rosette chains.',
    piecesPerPlayer: 7,
    diceCount: 4,
    zeroCountsAsFour: false,
    exactExitRequired: true,
    rosetteExtraTurn: true,
    rosetteSafeFromCapture: true,
  },
  quick: {
    id: 'quick',
    name: 'Quick Match (5-Piece)',
    shortName: 'Quick 5',
    eraLabel: 'Modern Fast Variant',
    scholarLabel: 'Streamlined Finkel',
    summary: 'All standard Finkel rules with 5 pieces per side for brisk 5-minute matches on mobile.',
    historicalNote:
      'Recommended by museum educators for shorter sessions and learning the core tactics of racing, safe squares, and blocking without the longer opening queue.',
    piecesPerPlayer: 5,
    diceCount: 4,
    zeroCountsAsFour: false,
    exactExitRequired: true,
    rosetteExtraTurn: true,
    rosetteSafeFromCapture: true,
  },
  bell: {
    id: 'bell',
    name: 'R. C. Bell (Classic)',
    shortName: 'Bell',
    eraLabel: '1960 Reconstruction',
    scholarLabel: 'Board & Table Games',
    summary: '6 pieces, 3 dice where 0 counts as 4, and pieces may bear off with any roll past the final square.',
    historicalNote:
      'Before the Babylonian tablet was translated, historian R. C. Bell proposed this lively reconstruction using 3 binary dice with zero promoted to four so no turn is ever wasted waiting to move.',
    piecesPerPlayer: 6,
    diceCount: 3,
    zeroCountsAsFour: true,
    exactExitRequired: false,
    rosetteExtraTurn: true,
    rosetteSafeFromCapture: true,
  },
  masters: {
    id: 'masters',
    name: 'James Masters (Tactical)',
    shortName: 'Masters',
    eraLabel: 'Comparative Variant',
    scholarLabel: 'No-Streak Rosettes',
    summary: '7 pieces, 3 dice where 0 counts as 4, exact exit required, and rosettes grant safety without extra rolls.',
    historicalNote:
      'Inspired by James Masters’ research noting how many ancient sets survive with 3 dice rather than 4. Removing extra turns puts greater weight on positioning, tempo, and forcing captures.',
    piecesPerPlayer: 7,
    diceCount: 3,
    zeroCountsAsFour: true,
    exactExitRequired: true,
    rosetteExtraTurn: false,
    rosetteSafeFromCapture: true,
  },
};

export const PRESET_LIST: RulesConfig[] = [
  RULESET_PRESETS.finkel,
  RULESET_PRESETS.quick,
  RULESET_PRESETS.bell,
  RULESET_PRESETS.masters,
];

// Exact mathematical roll probabilities for current ruleset
export function getRollProbabilities(rules: RulesConfig): Array<{ value: number; probability: number; ways: number; total: number }> {
  const n = rules.diceCount;
  const total = Math.pow(2, n);
  const binom = (k: number): number => {
    let res = 1;
    for (let i = 1; i <= k; i++) {
      res = (res * (n - i + 1)) / i;
    }
    return res;
  };

  const buckets = new Map<number, number>();
  for (let raw = 0; raw <= n; raw++) {
    const val = raw === 0 && rules.zeroCountsAsFour ? 4 : raw;
    buckets.set(val, (buckets.get(val) ?? 0) + binom(raw));
  }

  return Array.from(buckets.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([value, ways]) => ({
      value,
      ways,
      total,
      probability: ways / total,
    }));
}
