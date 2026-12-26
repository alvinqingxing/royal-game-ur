import { describe, expect, it } from 'vitest';
import {
  BOARD_TILES,
  getRollProbabilities,
  isRosetteCoord,
  isRosetteStep,
  isSharedStep,
  isValidBoardCell,
  PATH_LENGTH,
  PLAYER_PATHS,
  RULESET_PRESETS,
  stepToCoord,
} from '../rulesets';

describe('rulesets & board geometry', () => {
  it('defines the canonical 20-square BM 120834 board with 5 rosettes', () => {
    expect(BOARD_TILES).toHaveLength(20);
    expect(BOARD_TILES.filter((t) => t.isRosette)).toHaveLength(5);
    // Cutout cells must be excluded
    expect(isValidBoardCell(0, 4)).toBe(false);
    expect(isValidBoardCell(0, 5)).toBe(false);
    expect(isValidBoardCell(2, 4)).toBe(false);
    expect(isValidBoardCell(2, 5)).toBe(false);
    // Bridge cells must be valid
    expect(isValidBoardCell(1, 4)).toBe(true);
    expect(isValidBoardCell(1, 5)).toBe(true);
  });

  it('has valid 14-step paths sharing steps 5..12 and rosette steps 4, 8, 14', () => {
    for (const player of ['light', 'dark'] as const) {
      expect(PLAYER_PATHS[player]).toHaveLength(PATH_LENGTH);
      for (let step = 1; step <= PATH_LENGTH; step++) {
        const c = stepToCoord(player, step);
        expect(c).not.toBeNull();
        expect(isValidBoardCell(c!.row, c!.col)).toBe(true);
        expect(isRosetteCoord(c!.row, c!.col)).toBe(isRosetteStep(step));
        expect(c!.row === 1).toBe(isSharedStep(step));
      }
      expect(stepToCoord(player, 0)).toBeNull();
      expect(stepToCoord(player, 15)).toBeNull();
    }

    // Shared lane coords must match between players
    for (let step = 5; step <= 12; step++) {
      expect(stepToCoord('light', step)).toEqual(stepToCoord('dark', step));
    }
    // Private lanes must not overlap
    for (const step of [1, 2, 3, 4, 13, 14]) {
      expect(stepToCoord('light', step)).not.toEqual(stepToCoord('dark', step));
    }
  });

  it('computes exact binomial roll probabilities summing to 1 for every preset', () => {
    for (const preset of Object.values(RULESET_PRESETS)) {
      const probs = getRollProbabilities(preset);
      const sum = probs.reduce((acc, p) => acc + p.probability, 0);
      expect(sum).toBeCloseTo(1, 10);
    }

    // Finkel: 4 binary dice -> 1/16, 4/16, 6/16, 4/16, 1/16
    const finkel = getRollProbabilities(RULESET_PRESETS.finkel);
    expect(finkel.map((p) => p.ways)).toEqual([1, 4, 6, 4, 1]);

    // Bell: 3 dice with 0->4 -> 1(3/8), 2(3/8), 3(1/8), 4(1/8)
    const bell = getRollProbabilities(RULESET_PRESETS.bell);
    expect(bell.map((p) => [p.value, p.ways])).toEqual([
      [1, 3],
      [2, 3],
      [3, 1],
      [4, 1],
    ]);
  });
});
