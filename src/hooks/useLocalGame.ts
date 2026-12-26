import { useCallback, useEffect, useRef, useState } from 'react';
import { chooseAIMove, getBestMoveHint } from '../game/ai';
import {
  playBearOffSound,
  playCaptureSound,
  playDiceRollSound,
  playMoveSound,
  playRosetteSound,
  playVictorySound,
} from '../game/audio';
import {
  applyMoveToPieces,
  buildMoveLogEntry,
  checkWinner,
  createInitialGameState,
  describeMove,
  getLegalMoves,
  otherPlayer,
  rollTetrahedralDice,
  takeSnapshot,
} from '../game/engine';
import {
  clearActiveMatch,
  loadActiveMatch,
  loadPreferences,
  saveActiveMatch,
  saveMatchResult,
  savePreferences,
} from '../game/storage';
import {
  Difficulty,
  GameplayPreferences,
  GameState,
  MoveOption,
  PlayerId,
  PlayMode,
  RulesConfig,
  StoredStats,
} from '../game/types';

interface UseLocalGameOptions {
  rules: RulesConfig;
  difficulty: Difficulty;
  playMode: PlayMode;
  onMatchRecorded: (stats: StoredStats) => void;
  restartSignal: number;
}

function resolveStartingPlayer(
  mode: Exclude<PlayMode, 'online'>,
  prefs: GameplayPreferences,
): PlayerId {
  if (mode === 'local') return 'light';
  const aiSide = otherPlayer(prefs.humanSide);
  if (prefs.firstPlayer === 'human') return prefs.humanSide;
  if (prefs.firstPlayer === 'opponent') return aiSide;
  return Math.random() < 0.5 ? prefs.humanSide : aiSide;
}

export function useLocalGame({
  rules,
  difficulty,
  playMode,
  onMatchRecorded,
  restartSignal,
}: UseLocalGameOptions) {
  const [prefs, setPrefs] = useState<GameplayPreferences>(() => loadPreferences());
  const [p1Name, setP1Name] = useState(() => loadActiveMatch(rules)?.p1Name ?? 'Player 1');
  const [p2Name, setP2Name] = useState(() => loadActiveMatch(rules)?.p2Name ?? 'Player 2');
  const [hintMove, setHintMove] = useState<MoveOption | null>(null);

  const isLocal = playMode === 'local';
  const humanSide: PlayerId = isLocal ? 'light' : prefs.humanSide;
  const aiSide: PlayerId = otherPlayer(humanSide);

  const activeLabels: Record<PlayerId, string> = isLocal
    ? { light: p1Name.trim() || 'Player 1', dark: p2Name.trim() || 'Player 2' }
    : humanSide === 'light'
    ? { light: 'You', dark: 'Computer' }
    : { light: 'Computer', dark: 'You' };

  const labelsRef = useRef(activeLabels);
  labelsRef.current = activeLabels;
  const isLocalRef = useRef(isLocal);
  isLocalRef.current = isLocal;
  const humanSideRef = useRef(humanSide);
  humanSideRef.current = humanSide;
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const [game, setGame] = useState<GameState>(() => {
    const saved = loadActiveMatch(rules);
    if (saved && saved.mode === (playMode === 'local' ? 'local' : 'ai')) {
      return { ...saved.game, difficulty };
    }
    const starter = resolveStartingPlayer('ai', prefs);
    const starterLabel = starter === prefs.humanSide ? 'You' : 'Computer';
    return createInitialGameState(
      rules,
      difficulty,
      starter,
      starter === prefs.humanSide ? undefined : `${starterLabel} (going first)`,
    );
  });

  const timersRef = useRef<Set<number>>(new Set());
  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current.clear();
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
    return id;
  }, []);

  useEffect(() => () => clearAllTimers(), [clearAllTimers]);

  // Persist preferences
  const updatePrefs = useCallback((patch: Partial<GameplayPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePreferences(next);
      return next;
    });
  }, []);

  // Auto-save active match so refresh or tab switches never lose progress
  useEffect(() => {
    if (playMode === 'online') return;
    if (game.phase === 'GAME_OVER') {
      clearActiveMatch();
      return;
    }
    if (game.turnCount > 1 || game.moveLog.length > 0 || game.phase === 'SELECT_MOVE') {
      saveActiveMatch({
        mode: playMode,
        game,
        p1Name,
        p2Name,
        savedAt: Date.now(),
      });
    }
  }, [playMode, game, p1Name, p2Name]);

  const startNewGame = useCallback(
    (
      nextRules: RulesConfig = rules,
      nextDifficulty: Difficulty = difficulty,
      mode: PlayMode = playMode,
      nextPrefs: GameplayPreferences = prefsRef.current,
    ) => {
      clearAllTimers();
      clearActiveMatch();
      setHintMove(null);
      if (mode === 'online') return;
      const starter = resolveStartingPlayer(mode, nextPrefs);
      const startLabel =
        mode === 'local'
          ? `${p1Name.trim() || 'Player 1'} (Shell Ivory)`
          : starter === nextPrefs.humanSide
          ? undefined
          : 'Computer';
      const next = createInitialGameState(nextRules, nextDifficulty, starter, startLabel);
      if (mode === 'ai' && starter === nextPrefs.humanSide) {
        next.statusMessage = `Your turn (${nextPrefs.humanSide === 'light' ? 'Shell Ivory' : 'Lapis'}) — roll the dice.`;
      }
      setGame(next);
    },
    [clearAllTimers, rules, difficulty, playMode, p1Name],
  );

  // Sync difficulty into state immediately without resetting board
  useEffect(() => {
    setGame((prev) => (prev.difficulty === difficulty ? prev : { ...prev, difficulty }));
  }, [difficulty]);

  const prevRulesSig = useRef<string>(JSON.stringify(rules));
  useEffect(() => {
    const sig = JSON.stringify(rules);
    if (sig !== prevRulesSig.current) {
      prevRulesSig.current = sig;
      startNewGame(rules, difficulty, playMode);
    }
  }, [rules, difficulty, playMode, startNewGame]);

  const prevRestartSig = useRef(restartSignal);
  useEffect(() => {
    if (restartSignal !== prevRestartSig.current) {
      prevRestartSig.current = restartSignal;
      if (playMode !== 'online') startNewGame(rules, difficulty, playMode);
    }
  }, [restartSignal, rules, difficulty, playMode, startNewGame]);

  const executeMove = useCallback(
    (current: GameState, move: MoveOption, snapshotForUndo?: ReturnType<typeof takeSnapshot>) => {
      setHintMove(null);
      const player = current.currentPlayer;
      const roll = current.effectiveRoll ?? 0;
      const labels = labelsRef.current;
      const localMode = isLocalRef.current;
      const mySeat = humanSideRef.current;
      const actor = labels[player];

      const nextPieces = applyMoveToPieces(current.pieces, player, move);
      const winner = checkWinner(nextPieces);
      const desc = describeMove(player, roll, move, actor);
      const kind = move.isBearOff
        ? 'bearOff'
        : move.isCapture
        ? 'capture'
        : move.isRosette
        ? 'rosette'
        : 'move';

      if (winner) playVictorySound();
      else if (move.isCapture) playCaptureSound();
      else if (move.isRosette) playRosetteSound();
      else if (move.isBearOff) playBearOffSound();
      else playMoveSound();

      const nextCaptures = { ...current.captures };
      if (move.isCapture) nextCaptures[player] += 1;

      const nextRosettes = { ...current.rosettesHit };
      if (move.isRosette) nextRosettes[player] += 1;

      const nextLog = buildMoveLogEntry(current.moveLog, current.turnCount, player, roll, desc, kind);
      const now = Date.now();
      const lastMove = {
        player,
        fromStep: move.fromStep,
        toStep: move.toStep,
        fromCoord: move.fromCoord,
        toCoord: move.toCoord,
        isCapture: move.isCapture,
        isRosette: move.isRosette,
        isBearOff: move.isBearOff,
        timestamp: now,
      };

      if (winner) {
        clearActiveMatch();
        if (!localMode) {
          const stats = saveMatchResult({
            mode: 'ai',
            rules: current.rules,
            difficulty: current.difficulty,
            winner,
            humanSeat: mySeat,
            turns: current.turnCount,
            playerCaptures: nextCaptures[mySeat],
            aiCaptures: nextCaptures[otherPlayer(mySeat)],
            playerRosettes: nextRosettes[mySeat],
          });
          onMatchRecorded(stats);
        }

        const winName = labels[winner];
        setGame({
          ...current,
          pieces: nextPieces,
          phase: 'GAME_OVER',
          legalMoves: [],
          winner,
          statusMessage: localMode
            ? `${winName} wins the match!`
            : winner === mySeat
            ? 'Victory! All your pieces crossed home.'
            : 'The computer exited all its pieces first.',
          lastEvent: { type: 'win', player, coord: move.toCoord, timestamp: now },
          lastMove,
          captures: nextCaptures,
          rosettesHit: nextRosettes,
          moveLog: nextLog,
        });
        return;
      }

      const keepTurn = move.grantsExtraTurn;
      const nextPlayer: PlayerId = keepTurn ? player : otherPlayer(player);
      const nextTurnCount = keepTurn ? current.turnCount : current.turnCount + 1;

      setGame({
        ...current,
        pieces: nextPieces,
        currentPlayer: nextPlayer,
        phase: 'READY_TO_ROLL',
        legalMoves: [],
        statusMessage: keepTurn
          ? localMode
            ? `Rosette! ${labels[player]} rolls again.`
            : player === mySeat
            ? 'Rosette! Roll again for your bonus turn.'
            : 'Computer landed on a rosette and rolls again.'
          : localMode
          ? `${desc} Pass to ${labels[nextPlayer]}.`
          : nextPlayer === mySeat
          ? `${desc} Your turn to roll.`
          : `${desc} Computer’s turn.`,
        lastEvent: {
          type: move.isCapture
            ? 'capture'
            : move.isRosette
            ? 'rosette'
            : move.isBearOff
            ? 'bearOff'
            : 'move',
          player,
          coord: move.toCoord,
          timestamp: now,
        },
        lastMove,
        turnCount: nextTurnCount,
        captures: nextCaptures,
        rosettesHit: nextRosettes,
        undoStack: snapshotForUndo ? [...current.undoStack.slice(-14), snapshotForUndo] : current.undoStack,
        moveLog: nextLog,
      });
    },
    [onMatchRecorded],
  );

  const triggerRoll = useCallback(
    (player: PlayerId) => {
      setHintMove(null);
      const labels = labelsRef.current;
      const localMode = isLocalRef.current;
      const mySeat = humanSideRef.current;

      setGame((prev) => {
        if (prev.phase !== 'READY_TO_ROLL' || prev.currentPlayer !== player) return prev;
        playDiceRollSound();
        return {
          ...prev,
          phase: 'ROLLING',
          statusMessage: localMode
            ? `${labels[player]} is casting the dice...`
            : player === mySeat
            ? `Casting the ${prev.rules.diceCount} dice...`
            : 'Computer is casting the dice...',
          legalMoves: [],
        };
      });

      schedule(() => {
        setGame((prev) => {
          if (prev.phase !== 'ROLLING') return prev;
          const result = rollTetrahedralDice(prev.rules);
          const moves = getLegalMoves(prev.pieces, prev.currentPlayer, result.effective, prev.rules);
          const actor = labelsRef.current[prev.currentPlayer];

          if (moves.length === 0) {
            const skipMsg =
              result.effective === 0
                ? `${actor} rolled 0 — turn passes.`
                : `${actor} rolled ${result.effective} with no moves — turn passes.`;

            const nextLog = buildMoveLogEntry(
              prev.moveLog,
              prev.turnCount,
              prev.currentPlayer,
              result.effective,
              skipMsg,
              'skip',
            );

            schedule(() => {
              setGame((after) => {
                if (after.phase !== 'ANIMATING') return after;
                const np = otherPlayer(after.currentPlayer);
                return {
                  ...after,
                  currentPlayer: np,
                  phase: 'READY_TO_ROLL',
                  turnCount: after.turnCount + 1,
                  statusMessage: isLocalRef.current
                    ? `Pass to ${labelsRef.current[np]} — cast the dice.`
                    : np === humanSideRef.current
                    ? 'Your turn — cast the dice.'
                    : 'Computer’s turn.',
                };
              });
            }, 900);

            return {
              ...prev,
              diceFaces: result.faces,
              rawRoll: result.raw,
              effectiveRoll: result.effective,
              phase: 'ANIMATING',
              legalMoves: [],
              statusMessage: skipMsg,
              lastEvent: { type: 'skip', player: prev.currentPlayer, timestamp: Date.now() },
              moveLog: nextLog,
            };
          }

          const promotedNote = result.raw === 0 && prev.rules.zeroCountsAsFour ? ' (0 counts as 4!)' : '';
          return {
            ...prev,
            diceFaces: result.faces,
            rawRoll: result.raw,
            effectiveRoll: result.effective,
            phase: 'SELECT_MOVE',
            legalMoves: moves,
            statusMessage: isLocalRef.current
              ? `${actor} rolled ${result.effective}${promotedNote}. Choose a move.`
              : prev.currentPlayer === humanSideRef.current
              ? `Rolled ${result.effective}${promotedNote}. Tap a highlighted piece or square.`
              : `Computer rolled ${result.effective}${promotedNote}.`,
            lastEvent: { type: 'roll', player: prev.currentPlayer, timestamp: Date.now() },
          };
        });
      }, 440);
    },
    [schedule],
  );

  // Automatic computer opponent only in AI mode
  useEffect(() => {
    if (playMode !== 'ai' || game.winner || game.currentPlayer !== aiSide) return;

    if (game.phase === 'READY_TO_ROLL') {
      const id = schedule(() => triggerRoll(aiSide), 580);
      return () => {
        window.clearTimeout(id);
        timersRef.current.delete(id);
      };
    }

    if (game.phase === 'SELECT_MOVE' && game.legalMoves.length > 0) {
      const id = schedule(() => {
        const chosen = chooseAIMove(game.pieces, aiSide, game.legalMoves, game.rules, difficulty);
        executeMove(game, chosen);
      }, 680);
      return () => {
        window.clearTimeout(id);
        timersRef.current.delete(id);
      };
    }
  }, [playMode, game, aiSide, difficulty, schedule, triggerRoll, executeMove]);

  // Optional auto-play when human has only 1 forced legal move
  useEffect(() => {
    if (playMode === 'online' || game.winner || game.phase !== 'SELECT_MOVE') return;
    const isHumanTurn = playMode === 'local' || game.currentPlayer === humanSide;
    if (!isHumanTurn || !prefs.autoPlaySingleMove || game.legalMoves.length !== 1) return;

    const id = schedule(() => {
      const snap = takeSnapshot(game);
      executeMove(game, game.legalMoves[0], snap);
    }, 340);
    return () => {
      window.clearTimeout(id);
      timersRef.current.delete(id);
    };
  }, [playMode, game, humanSide, prefs.autoPlaySingleMove, schedule, executeMove]);

  const handleBoardMove = useCallback(
    (move: MoveOption) => {
      if (game.phase !== 'SELECT_MOVE') return;
      if (playMode === 'ai' && game.currentPlayer !== humanSide) return;
      const snap = takeSnapshot(game);
      executeMove(game, move, snap);
    },
    [game, playMode, humanSide, executeMove],
  );

  // Undo restores exact board, moveLog, and keeps the original roll (preventing dice save-scumming)
  const handleUndo = useCallback(() => {
    if (game.undoStack.length === 0 || game.phase === 'ROLLING' || game.phase === 'ANIMATING') return;
    const idx = isLocal
      ? game.undoStack.length - 1
      : game.undoStack.map((s) => s.currentPlayer).lastIndexOf(humanSide);
    if (idx === -1) return;
    const snap = game.undoStack[idx];
    clearAllTimers();
    setHintMove(null);

    const restoredMoves =
      snap.lastRollValue !== null
        ? getLegalMoves(snap.pieces, snap.currentPlayer, snap.lastRollValue, game.rules)
        : [];
    const restoreToSelect = restoredMoves.length > 0 && snap.lastRollValue !== null;

    setGame((prev) => ({
      ...prev,
      pieces: snap.pieces,
      currentPlayer: snap.currentPlayer,
      phase: restoreToSelect ? 'SELECT_MOVE' : 'READY_TO_ROLL',
      diceFaces: snap.lastDiceFaces,
      rawRoll: snap.lastRawRoll,
      effectiveRoll: snap.lastRollValue,
      legalMoves: restoreToSelect ? restoredMoves : [],
      winner: null,
      turnCount: snap.turnCount,
      captures: snap.captures,
      rosettesHit: snap.rosettesHit,
      moveLog: snap.moveLog,
      lastMove: snap.lastMove,
      undoStack: prev.undoStack.slice(0, idx),
      statusMessage: restoreToSelect
        ? `Move undone — choose a different move for your roll of ${snap.lastRollValue}.`
        : isLocal
        ? `Undid move. ${labelsRef.current[snap.currentPlayer]}’s turn.`
        : 'Move undone. Your turn to roll.',
    }));
  }, [game, isLocal, humanSide, clearAllTimers]);

  const requestHint = useCallback(() => {
    if (game.phase !== 'SELECT_MOVE' || game.legalMoves.length === 0) return;
    const best = getBestMoveHint(game.pieces, game.currentPlayer, game.legalMoves, game.rules);
    setHintMove(best);
  }, [game]);

  return {
    game,
    prefs,
    updatePrefs,
    p1Name,
    setP1Name,
    p2Name,
    setP2Name,
    humanSide,
    aiSide,
    activeLabels,
    hintMove,
    requestHint,
    clearAllTimers,
    startNewGame,
    triggerRoll,
    handleBoardMove,
    handleUndo,
  };
}
