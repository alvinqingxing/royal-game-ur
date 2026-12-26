import { describe, expect, it } from 'vitest';
import {
  applyMoveToPieces,
  checkWinner,
  createInitialGameState,
  getLegalMoves,
  rollTetrahedralDice,
  takeSnapshot,
} from '../engine';
import { BEAR_OFF_STEP, RULESET_PRESETS } from '../rulesets';

describe('game engine rules', () => {
  it('promotes 0 to 4 only when zeroCountsAsFour is enabled', () => {
    const finkelRoll = rollTetrahedralDice(RULESET_PRESETS.finkel, () => false);
    expect(finkelRoll.raw).toBe(0);
    expect(finkelRoll.effective).toBe(0);

    const bellRoll = rollTetrahedralDice(RULESET_PRESETS.bell, () => false);
    expect(bellRoll.raw).toBe(0);
    expect(bellRoll.effective).toBe(4);
  });

  it('deduplicates reserve entry moves and prevents stacking own pieces', () => {
    const pieces = {
      light: [0, 0, 0, 2, 0, 0, 0],
      dark: [0, 0, 0, 0, 0, 0, 0],
    };
    // Rolling 2: reserve cannot land on own piece at step 2; piece at step 2 can move to rosette 4
    const moves = getLegalMoves(pieces, 'light', 2, RULESET_PRESETS.finkel);
    expect(moves).toHaveLength(1);
    expect(moves[0].fromStep).toBe(2);
    expect(moves[0].toStep).toBe(4);
    expect(moves[0].isRosette).toBe(true);
    expect(moves[0].grantsExtraTurn).toBe(true);

    // Rolling 3: only one representative reserve entry move + move from 2 -> 5
    const moves3 = getLegalMoves(pieces, 'light', 3, RULESET_PRESETS.finkel);
    expect(moves3.filter((m) => m.isEntry)).toHaveLength(1);
    expect(moves3).toHaveLength(2);
  });

  it('captures opponent on shared lane and protects central rosette when safe', () => {
    const pieces = {
      light: [3, 6, 0, 0, 0, 0, 0],
      dark: [5, 8, 0, 0, 0, 0, 0],
    };

    // Roll 2: light@3 -> 5 captures dark@5; light@6 -> 8 is BLOCKED by safe rosette occupied by dark@8
    const moves = getLegalMoves(pieces, 'light', 2, RULESET_PRESETS.finkel);
    expect(moves.some((m) => m.fromStep === 6 && m.toStep === 8)).toBe(false);

    const captureMove = moves.find((m) => m.fromStep === 3 && m.toStep === 5);
    expect(captureMove).toBeDefined();
    expect(captureMove!.isCapture).toBe(true);

    const next = applyMoveToPieces(pieces, 'light', captureMove!);
    expect(next.light[0]).toBe(5);
    expect(next.dark[0]).toBe(0); // sent back to reserve

    // When rosetteSafeFromCapture is false, capturing on square 8 is allowed
    const unsafeRules = { ...RULESET_PRESETS.finkel, rosetteSafeFromCapture: false };
    const unsafeMoves = getLegalMoves(pieces, 'light', 2, unsafeRules);
    expect(unsafeMoves.some((m) => m.fromStep === 6 && m.toStep === 8 && m.isCapture)).toBe(true);
  });

  it('enforces exact vs flexible bear-off rules', () => {
    const pieces = {
      light: [14, 15, 15, 15, 15, 15, 15],
      dark: [0, 0, 0, 0, 0, 0, 0],
    };

    // Finkel requires exact 1 from step 14
    expect(getLegalMoves(pieces, 'light', 2, RULESET_PRESETS.finkel)).toHaveLength(0);
    const exactMoves = getLegalMoves(pieces, 'light', 1, RULESET_PRESETS.finkel);
    expect(exactMoves).toHaveLength(1);
    expect(exactMoves[0].isBearOff).toBe(true);
    expect(exactMoves[0].toStep).toBe(BEAR_OFF_STEP);

    // Bell allows overshoot bear-off
    const bellMoves = getLegalMoves(pieces, 'light', 2, RULESET_PRESETS.bell);
    expect(bellMoves).toHaveLength(1);
    expect(bellMoves[0].isBearOff).toBe(true);

    const wonPieces = applyMoveToPieces(pieces, 'light', exactMoves[0]);
    expect(checkWinner(wonPieces)).toBe('light');
  });

  it('captures moveLog and lastMove inside undo snapshots', () => {
    const state = createInitialGameState(RULESET_PRESETS.finkel, 'master');
    state.moveLog = [{ id: 1, turn: 1, player: 'light', roll: 2, description: 'Entered', kind: 'move' }];
    state.effectiveRoll = 2;
    state.rawRoll = 2;
    const snap = takeSnapshot(state);
    expect(snap.moveLog).toHaveLength(1);
    expect(snap.lastRollValue).toBe(2);
    // Mutating original state does not mutate snapshot
    state.moveLog.push({ id: 2, turn: 2, player: 'dark', roll: 1, description: 'Other', kind: 'move' });
    expect(snap.moveLog).toHaveLength(1);
  });
});
