import { applyMoveToPieces, checkWinner, getLegalMoves, otherPlayer } from './engine';
import { BEAR_OFF_STEP, getRollProbabilities, isRosetteStep, isSharedStep } from './rulesets';
import { Difficulty, MoveOption, PlayerId, RulesConfig } from './types';

const WIN_SCORE = 10_000;

// Evaluate board position from the perspective of `perspective` player
export function evaluatePosition(
  pieces: Record<PlayerId, number[]>,
  perspective: PlayerId,
  rules: RulesConfig,
): number {
  const winner = checkWinner(pieces);
  if (winner === perspective) return WIN_SCORE;
  if (winner !== null) return -WIN_SCORE;

  const own = pieces[perspective];
  const opp = pieces[otherPlayer(perspective)];
  const rollProbs = getRollProbabilities(rules);
  const probMap = new Map<number, number>();
  for (const r of rollProbs) probMap.set(r.value, r.probability);

  const scoreSide = (side: number[], enemy: number[]) => {
    let score = 0;
    const enemyBehindMax = enemy.reduce((acc, e) => (e > 0 && e < 12 ? Math.max(acc, e) : acc), 0);

    for (const s of side) {
      if (s === 0) {
        score -= 4;
      } else if (s >= BEAR_OFF_STEP) {
        score += 40;
      } else {
        // Progression reward (advancing further feels safer past bridge)
        score += s * 1.55;
        if (s > 12) {
          score += 8; // Safe home exit stretch
          // Exact-exit jam awareness: square 14 requires a 1 to exit under exactExitRequired
          if (rules.exactExitRequired && s === 14) {
            const p1 = probMap.get(1) ?? 0.25;
            score -= (1 - p1) * 3.5;
          }
        }

        // Rosette bonuses
        if (isRosetteStep(s)) {
          if (s === 8) {
            const hasEnemyBehind = enemy.some((e) => e >= 4 && e <= 7);
            score += rules.rosetteSafeFromCapture ? (hasEnemyBehind ? 15 : 11) : 4;
          } else if (s === 4) {
            score += 5;
          } else if (s === 14) {
            score += rules.exactExitRequired ? 3 : 5;
          }
        }

        // Danger evaluation: likelihood enemy captures this piece on next turn
        if (isSharedStep(s) && !(rules.rosetteSafeFromCapture && isRosetteStep(s))) {
          if (enemyBehindMax > 0) {
            let captureRisk = 0;
            for (const e of enemy) {
              if (e > 0 && e < s) {
                const dist = s - e;
                captureRisk += probMap.get(dist) ?? 0;
              }
            }
            score -= Math.min(captureRisk, 1) * (13 + s * 0.9);
          } else {
            // Pure race: no enemy can ever catch this piece
            score += 3;
          }
        }
      }
    }
    return score;
  };

  return scoreSide(own, opp) - scoreSide(opp, own);
}

function positionKey(
  pieces: Record<PlayerId, number[]>,
  toMove: PlayerId,
  depth: number,
): string {
  // Sort piece positions for canonical permutation-invariant key
  const l = [...pieces.light].sort((a, b) => a - b).join(',');
  const d = [...pieces.dark].sort((a, b) => a - b).join(',');
  return `${toMove}|${depth}|${l}|${d}`;
}

function expectiminimax(
  pieces: Record<PlayerId, number[]>,
  toMove: PlayerId,
  perspective: PlayerId,
  rules: RulesConfig,
  probs: Array<{ value: number; probability: number }>,
  depth: number,
  cache: Map<string, number>,
): number {
  const winner = checkWinner(pieces);
  if (winner === perspective) return WIN_SCORE + depth * 10;
  if (winner !== null) return -WIN_SCORE - depth * 10;
  if (depth <= 0) {
    return evaluatePosition(pieces, perspective, rules);
  }

  const key = positionKey(pieces, toMove, depth);
  const cached = cache.get(key);
  if (cached !== undefined) return cached;

  const isMax = toMove === perspective;
  let expectedVal = 0;

  for (const p of probs) {
    if (p.value === 0) {
      // Turn passes without changing board
      const nextVal =
        depth > 1
          ? expectiminimax(pieces, otherPlayer(toMove), perspective, rules, probs, depth - 1, cache)
          : evaluatePosition(pieces, perspective, rules);
      expectedVal += p.probability * nextVal;
      continue;
    }

    const moves = getLegalMoves(pieces, toMove, p.value, rules);
    if (moves.length === 0) {
      const nextVal =
        depth > 1
          ? expectiminimax(pieces, otherPlayer(toMove), perspective, rules, probs, depth - 1, cache)
          : evaluatePosition(pieces, perspective, rules);
      expectedVal += p.probability * nextVal;
      continue;
    }

    let bestBranch = isMax ? -Infinity : Infinity;
    for (const move of moves) {
      const nextPieces = applyMoveToPieces(pieces, toMove, move);
      let val: number;
      const moveWinner = checkWinner(nextPieces);
      if (moveWinner === perspective) {
        val = WIN_SCORE + depth * 10;
      } else if (moveWinner !== null) {
        val = -WIN_SCORE - depth * 10;
      } else if (depth > 1) {
        const nextPlayer = move.grantsExtraTurn ? toMove : otherPlayer(toMove);
        val = expectiminimax(nextPieces, nextPlayer, perspective, rules, probs, depth - 1, cache);
      } else {
        val = evaluatePosition(nextPieces, perspective, rules);
        // Leaf bonus for immediate extra turn when depth exhausted
        if (move.grantsExtraTurn) {
          val += isMax ? 6.5 : -6.5;
        }
      }

      if (isMax) {
        if (val > bestBranch) bestBranch = val;
      } else {
        if (val < bestBranch) bestBranch = val;
      }
    }

    expectedVal += p.probability * bestBranch;
  }

  cache.set(key, expectedVal);
  return expectedVal;
}

export function chooseAIMove(
  pieces: Record<PlayerId, number[]>,
  player: PlayerId,
  legalMoves: MoveOption[],
  rules: RulesConfig,
  difficulty: Difficulty,
): MoveOption {
  if (legalMoves.length === 1) return legalMoves[0];

  // Always take an immediate winning move at every difficulty except novice half the time
  for (const move of legalMoves) {
    const nextPieces = applyMoveToPieces(pieces, player, move);
    if (checkWinner(nextPieces) === player) {
      if (difficulty !== 'novice' || Math.random() < 0.85) return move;
    }
  }

  // Novice: playful, makes occasional suboptimal choices
  if (difficulty === 'novice') {
    const captureMove = legalMoves.find((m) => m.isCapture);
    if (captureMove && Math.random() < 0.55) return captureMove;
    const rosetteMove = legalMoves.find((m) => m.isRosette);
    if (rosetteMove && Math.random() < 0.55) return rosetteMove;
    return legalMoves[Math.floor(Math.random() * legalMoves.length)];
  }

  // Strategist: 1-ply rich heuristic evaluation with subtle variety
  if (difficulty === 'strategist') {
    let bestScore = -Infinity;
    let bestMove = legalMoves[0];
    for (const move of legalMoves) {
      const nextPieces = applyMoveToPieces(pieces, player, move);
      let score = evaluatePosition(nextPieces, player, rules);
      if (move.grantsExtraTurn) score += 8.5;
      if (move.isCapture) score += 7;
      if (move.isBearOff) score += 10;
      score += (Math.random() - 0.5) * 1.2;

      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
    }
    return bestMove;
  }

  // Master: genuine 2-ply expectiminimax with transposition cache & exact extra-turn recursion
  const probs = getRollProbabilities(rules);
  const cache = new Map<string, number>();
  let bestScore = -Infinity;
  let bestMove = legalMoves[0];

  for (const move of legalMoves) {
    const nextPieces = applyMoveToPieces(pieces, player, move);
    const nextPlayer = move.grantsExtraTurn ? player : otherPlayer(player);
    // Search 2 chance-plies ahead (covering extra turns or opponent reply + our follow-up)
    const searchDepth = move.grantsExtraTurn ? 2 : 1;
    let score = expectiminimax(nextPieces, nextPlayer, player, rules, probs, searchDepth, cache);

    if (move.isBearOff) score += 2.5;
    if (move.isCapture) score += 1.5;

    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }

  return bestMove;
}

export function getBestMoveHint(
  pieces: Record<PlayerId, number[]>,
  player: PlayerId,
  legalMoves: MoveOption[],
  rules: RulesConfig,
): MoveOption | null {
  if (legalMoves.length === 0) return null;
  return chooseAIMove(pieces, player, legalMoves, rules, 'master');
}
