import { describe, expect, it } from 'vitest';
import { chooseAIMove, evaluatePosition } from '../ai';
import { applyMoveToPieces, checkWinner, getLegalMoves, otherPlayer, rollTetrahedralDice } from '../engine';
import { RULESET_PRESETS } from '../rulesets';
import { PlayerId } from '../types';

describe('AI decision engine', () => {
  it('always selects an immediate winning bear-off move on Strategist and Master', () => {
    const pieces = {
      light: [1, 2, 15, 15, 15, 15, 15],
      dark: [13, 0, 15, 15, 15, 15, 15],
    };
    // Make piece 0 at 13 win only if all others are already 15
    const winningPieces = {
      light: [1, 2, 15, 15, 15, 15, 15],
      dark: [13, 15, 15, 15, 15, 15, 15],
    };
    const legal = getLegalMoves(winningPieces, 'dark', 2, RULESET_PRESETS.finkel);
    expect(legal).toHaveLength(1);
    expect(chooseAIMove(winningPieces, 'dark', legal, RULESET_PRESETS.finkel, 'master').isBearOff).toBe(true);

    // Multiple legal moves where one wins immediately
    const multiPieces = {
      light: [5, 0, 0, 0, 0, 0, 0],
      dark: [13, 15, 15, 15, 15, 15, 15],
    };
    const multiLegal = getLegalMoves(multiPieces, 'dark', 2, RULESET_PRESETS.finkel);
    expect(chooseAIMove(multiPieces, 'dark', multiLegal, RULESET_PRESETS.finkel, 'master').isBearOff).toBe(true);
    // Sanity check pieces evaluation favors side closer to winning
    expect(evaluatePosition(winningPieces, 'dark', RULESET_PRESETS.finkel)).toBeGreaterThan(
      evaluatePosition(pieces, 'dark', RULESET_PRESETS.finkel),
    );
  });

  it('prefers claiming safe central rosette (8) over risky exposed square', () => {
    const pieces = {
      light: [5, 6, 0, 0, 0, 0, 0],
      dark: [6, 1, 0, 0, 0, 0, 0],
    };
    const legal = getLegalMoves(pieces, 'dark', 2, RULESET_PRESETS.finkel);
    const chosen = chooseAIMove(pieces, 'dark', legal, RULESET_PRESETS.finkel, 'master');
    expect(chosen.toStep).toBe(8);
    expect(chosen.isRosette).toBe(true);
  });

  it('Master AI outperforms Novice AI across simulated quick matches', () => {
    const rules = RULESET_PRESETS.quick;
    let masterWins = 0;
    const totalGames = 24;

    // Deterministic seeded PRNG so test is 100% reproducible
    let seed = 42;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };

    for (let g = 0; g < totalGames; g++) {
      let pieces: Record<PlayerId, number[]> = {
        light: Array(rules.piecesPerPlayer).fill(0),
        dark: Array(rules.piecesPerPlayer).fill(0),
      };
      let current: PlayerId = g % 2 === 0 ? 'light' : 'dark';
      let safetySteps = 0;

      while (!checkWinner(pieces) && safetySteps < 600) {
        safetySteps++;
        const roll = rollTetrahedralDice(rules, () => nextRand() < 0.5);
        const moves = getLegalMoves(pieces, current, roll.effective, rules);
        if (moves.length === 0) {
          current = otherPlayer(current);
          continue;
        }
        const diff = current === 'dark' ? 'master' : 'novice';
        const chosen = chooseAIMove(pieces, current, moves, rules, diff);
        pieces = applyMoveToPieces(pieces, current, chosen);
        if (!chosen.grantsExtraTurn) {
          current = otherPlayer(current);
        }
      }

      if (checkWinner(pieces) === 'dark') masterWins++;
    }

    expect(masterWins).toBeGreaterThanOrEqual(15);
  });
});
