import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Bot,
  Dices,
  Eye,
  Globe,
  Lightbulb,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { countPieces, formatStepProgress } from '../game/engine';
import {
  Difficulty,
  FirstPlayerOption,
  PlayerId,
  PlayMode,
  RulesConfig,
  StoredStats,
} from '../game/types';
import { useLocalGame } from '../hooks/useLocalGame';
import { ModalDialog } from './ModalDialog';
import { OnlinePlayView } from './OnlinePlayView';
import { TetrahedralDice } from './TetrahedralDice';
import { UrBoard } from './UrBoard';

interface PlayViewProps {
  rules: RulesConfig;
  difficulty: Difficulty;
  onChangeDifficulty: (d: Difficulty) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenRules: () => void;
  onOpenTutorial: () => void;
  onMatchRecorded: (nextStats: StoredStats) => void;
  restartSignal: number;
  initialRoomCode?: string | null;
  isActiveTab: boolean;
}

const DIFFICULTY_OPTIONS: Array<{ id: Difficulty; label: string }> = [
  { id: 'novice', label: 'Novice' },
  { id: 'strategist', label: 'Strategist' },
  { id: 'master', label: 'Master' },
];

const MODE_OPTIONS: Array<{
  id: PlayMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'ai', label: 'vs Computer', icon: Bot },
  { id: 'local', label: 'Pass & Play', icon: Smartphone },
  { id: 'online', label: 'Online', icon: Globe },
];

export const PlayView: React.FC<PlayViewProps> = ({
  rules,
  difficulty,
  onChangeDifficulty,
  soundEnabled,
  onToggleSound,
  onOpenRules,
  onOpenTutorial,
  onMatchRecorded,
  restartSignal,
  initialRoomCode = null,
  isActiveTab,
}) => {
  const [playMode, setPlayMode] = useState<PlayMode>(() => (initialRoomCode ? 'online' : 'ai'));
  const [autoFlipLocal, setAutoFlipLocal] = useState(false);
  const [showPath, setShowPath] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [orientation, setOrientation] = useState<'auto' | 'horizontal' | 'vertical'>('auto');
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [dismissedModal, setDismissedModal] = useState(false);
  const [isMobileNarrow, setIsMobileNarrow] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobileNarrow(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const {
    game,
    prefs,
    updatePrefs,
    p1Name,
    setP1Name,
    p2Name,
    setP2Name,
    humanSide,
    activeLabels,
    hintMove,
    requestHint,
    clearAllTimers,
    startNewGame,
    triggerRoll,
    handleBoardMove,
    handleUndo,
  } = useLocalGame({
    rules,
    difficulty,
    playMode,
    onMatchRecorded,
    restartSignal,
  });

  const isLocal = playMode === 'local';
  const humanTurn = isLocal || game.currentPlayer === humanSide;
  const canRoll = humanTurn && game.phase === 'READY_TO_ROLL';
  const canMove = humanTurn && game.phase === 'SELECT_MOVE' && game.legalMoves.length > 0;
  const canUndo =
    (isLocal ? game.undoStack.length > 0 : game.undoStack.some((s) => s.currentPlayer === humanSide)) &&
    game.phase !== 'ROLLING' &&
    game.phase !== 'ANIMATING';

  // Reset modal dismiss flag when a new game ends
  useEffect(() => {
    if (game.phase !== 'GAME_OVER') {
      setDismissedModal(false);
    }
  }, [game.phase]);

  // Keyboard shortcuts when Play tab is visible in AI / Local mode
  useEffect(() => {
    if (!isActiveTab || playMode === 'online') return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space' && canRoll) {
        e.preventDefault();
        triggerRoll(game.currentPlayer);
        return;
      }

      if ((e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey || !e.altKey) && canUndo) {
        if (!e.ctrlKey && !e.metaKey && e.shiftKey) return;
        e.preventDefault();
        handleUndo();
        return;
      }

      if (canMove && e.key >= '1' && e.key <= '7') {
        const idx = Number(e.key) - 1;
        const move = game.legalMoves[idx];
        if (move) {
          e.preventDefault();
          handleBoardMove(move);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActiveTab, playMode, canRoll, canMove, canUndo, game.currentPlayer, game.legalMoves, triggerRoll, handleUndo, handleBoardMove]);

  const switchMode = (nextMode: PlayMode) => {
    if (nextMode === playMode) return;
    clearAllTimers();
    setConfirmRestart(false);
    setPlayMode(nextMode);
    if (nextMode !== 'online') {
      startNewGame(rules, difficulty, nextMode);
    }
  };

  const lightCounts = countPieces(game.pieces.light);
  const darkCounts = countPieces(game.pieces.dark);
  const lightProgress = formatStepProgress(game.pieces.light);
  const darkProgress = formatStepProgress(game.pieces.dark);

  const boardFlipped = isLocal
    ? autoFlipLocal && game.currentPlayer === 'dark'
    : humanSide === 'dark';

  const victoryModalOpen = playMode !== 'online' && game.phase === 'GAME_OVER' && Boolean(game.winner) && !dismissedModal;
  const isMobileFit = isMobileNarrow && prefs.mobileBoardZoom === 'fit';
  const toggleMobileZoom = () =>
    updatePrefs({ mobileBoardZoom: prefs.mobileBoardZoom === 'fit' ? 'large' : 'fit' });

  return (
    <div
      className={`w-full max-w-6xl mx-auto ${
        isMobileFit ? 'px-2.5 sm:px-6 py-1.5 sm:py-5 space-y-1.5 sm:space-y-4' : 'px-3 sm:px-6 py-3 sm:py-5 space-y-4'
      }`}
    >
      <h1 className="visually-hidden">Play Royal Game of Ur</h1>

      {/* Unified Play Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div
          className={`grid grid-cols-3 gap-1 rounded-xl bg-[#1A1613] border border-[#312A24] w-full sm:w-auto ${
            isMobileFit ? 'p-0.5 sm:p-1' : 'p-1'
          }`}
        >
          {MODE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = playMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => switchMode(opt.id)}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isMobileFit ? 'min-h-[32px] py-1 sm:min-h-[38px] sm:py-1.5' : 'min-h-[38px] py-1.5'
                } ${
                  active
                    ? 'bg-[#D4A446] text-[#14110F] font-semibold'
                    : 'text-[#B4A796] hover:text-[#F1EAE0]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        {playMode !== 'online' && (
          <div className={`${isMobileFit ? 'hidden sm:flex' : 'flex'} items-center gap-2 text-xs text-[#B4A796]`}>
            <button
              type="button"
              onClick={onOpenRules}
              className="font-medium text-[#ECC36B] hover:underline whitespace-nowrap cursor-pointer"
            >
              {rules.shortName} rules
            </button>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums font-mono whitespace-nowrap">Turn {game.turnCount}</span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="hidden sm:inline whitespace-nowrap">
              {rules.piecesPerPlayer} pieces · {rules.diceCount} dice{rules.zeroCountsAsFour ? ' (0=4)' : ''}
            </span>
          </div>
        )}
      </div>

      {playMode === 'online' ? (
        <OnlinePlayView
          rules={rules}
          onOpenRules={onOpenRules}
          initialRoomCode={initialRoomCode}
          onOnlineMatchRecorded={onMatchRecorded}
          mobileZoom={prefs.mobileBoardZoom}
          onToggleMobileZoom={toggleMobileZoom}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-start">
          {/* Main board stage */}
          <div className={`lg:col-span-8 flex flex-col ${isMobileFit ? 'gap-1.5 sm:gap-3' : 'gap-3'}`}>
            {/* Compact board toolbar */}
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="font-medium text-[#EDE4D3] truncate flex items-center gap-1.5 min-w-0">
                <span className="truncate">
                  {activeLabels[game.currentPlayer] === 'You'
                    ? 'Your Turn'
                    : `${activeLabels[game.currentPlayer]}’s Turn`}
                  {!isMobileFit && ` (${game.currentPlayer === 'light' ? 'Shell Ivory' : 'Lapis'})`}
                </span>
                {isMobileFit && (
                  <button
                    type="button"
                    onClick={onOpenRules}
                    className="text-[11px] font-mono text-[#ECC36B] shrink-0 cursor-pointer"
                  >
                    · {rules.shortName} T{game.turnCount}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {canMove && (
                  <button
                    type="button"
                    onClick={requestHint}
                    aria-label="Highlight suggested best move"
                    className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      isMobileFit ? 'min-h-[30px]' : 'min-h-[34px]'
                    } ${
                      hintMove
                        ? 'bg-[#D4A446]/20 text-[#ECC36B] border border-[#D4A446]'
                        : 'bg-[#1E1916] text-[#C9BEAB] hover:text-[#F1EAE0] border border-[#312A24]'
                    }`}
                  >
                    <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Hint</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowPath((s) => !s)}
                  aria-pressed={showPath}
                  aria-label="Toggle path numbers"
                  className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isMobileFit ? 'min-h-[30px]' : 'min-h-[34px]'
                  } ${
                    showPath
                      ? 'bg-[#1E4D8C] text-white'
                      : 'bg-[#1E1916] text-[#C9BEAB] hover:text-[#F1EAE0] border border-[#312A24]'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Path</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleSound}
                  aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                  className={`inline-flex items-center justify-center rounded-lg bg-[#1E1916] text-[#C9BEAB] hover:text-[#F1EAE0] border border-[#312A24] transition-colors cursor-pointer ${
                    isMobileFit ? 'w-8 h-8' : 'w-9 h-9'
                  }`}
                >
                  {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>

                <button
                  type="button"
                  disabled={!canUndo}
                  onClick={handleUndo}
                  aria-label="Undo last move"
                  className={`inline-flex items-center justify-center rounded-lg bg-[#1E1916] text-[#C9BEAB] border border-[#312A24] transition-colors hover:text-[#F1EAE0] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer ${
                    isMobileFit ? 'w-8 h-8' : 'w-9 h-9'
                  }`}
                >
                  <Undo2 className="w-4 h-4" />
                </button>

                {confirmRestart ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmRestart(false);
                        startNewGame();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#B83B2C] text-white text-xs font-semibold hover:bg-[#D45544] cursor-pointer whitespace-nowrap min-h-[32px]"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRestart(false)}
                      className="px-2 py-1 rounded-lg bg-[#2A231E] text-[#C9BEAB] text-xs hover:text-white cursor-pointer whitespace-nowrap min-h-[32px]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      game.turnCount > 1 && !game.winner ? setConfirmRestart(true) : startNewGame()
                    }
                    aria-label="Restart match"
                    className={`inline-flex items-center justify-center rounded-lg bg-[#1E1916] text-[#C9BEAB] hover:text-[#F1EAE0] border border-[#312A24] transition-colors cursor-pointer ${
                      isMobileFit ? 'w-8 h-8' : 'w-9 h-9'
                    }`}
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <UrBoard
              pieces={game.pieces}
              piecesPerPlayer={rules.piecesPerPlayer}
              currentPlayer={game.currentPlayer}
              activeControlPlayer={isLocal ? game.currentPlayer : humanSide}
              playerLabels={activeLabels}
              flipped={boardFlipped}
              legalMoves={game.legalMoves}
              interactive={game.phase === 'SELECT_MOVE' && humanTurn}
              onSelectMove={handleBoardMove}
              showPathFor={showPath ? game.currentPlayer : null}
              hintMove={hintMove}
              tapToConfirm={prefs.tapToConfirm}
              lastMove={game.lastMove}
              lastEvent={game.lastEvent}
              orientationOverride={orientation}
              onToggleOrientation={() =>
                setOrientation((cur) => (cur === 'horizontal' ? 'vertical' : 'horizontal'))
              }
              mobileZoom={prefs.mobileBoardZoom}
              onToggleMobileZoom={toggleMobileZoom}
            />

            {/* Dice roller & thumb-zone CTA */}
            {isMobileFit ? (
              <div className="rounded-xl bg-[#1E1916] border border-[#362E27] px-2.5 py-2 flex flex-col gap-1.5">
                <p
                  role="status"
                  aria-live="polite"
                  className="text-[11px] text-[#D6CBB9] text-center leading-tight truncate"
                >
                  {game.statusMessage}
                </p>
                <div className="flex items-center justify-between gap-2">
                  <TetrahedralDice
                    faces={game.diceFaces}
                    rolling={game.phase === 'ROLLING'}
                    zeroCountsAsFour={rules.zeroCountsAsFour}
                    rawRoll={game.rawRoll}
                    effectiveRoll={game.effectiveRoll}
                    compact
                  />
                  {game.phase === 'GAME_OVER' ? (
                    <button
                      type="button"
                      onClick={() => startNewGame()}
                      className="min-h-[42px] px-4 py-1.5 rounded-xl bg-[#D4A446] text-[#14110F] font-semibold text-xs hover:bg-[#ECC36B] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Play Again
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!canRoll}
                      onClick={() => triggerRoll(game.currentPlayer)}
                      className={`min-h-[42px] px-4 py-1.5 rounded-xl inline-flex items-center justify-center gap-1.5 font-semibold text-xs transition-all whitespace-nowrap shrink-0 ${
                        canRoll
                          ? 'bg-[#D4A446] text-[#14110F] hover:bg-[#ECC36B] active:scale-[0.98] cursor-pointer shadow-md'
                          : 'bg-[#2A231E] text-[#8E8274] border border-[#3B322A] cursor-not-allowed'
                      }`}
                    >
                      <Dices className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {!humanTurn
                          ? 'CPU Turn'
                          : game.phase === 'SELECT_MOVE'
                          ? 'Move'
                          : game.phase === 'ROLLING'
                          ? 'Rolling...'
                          : isLocal
                          ? `${activeLabels[game.currentPlayer]} Roll`
                          : 'Roll Dice'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-[#1E1916] border border-[#362E27] p-3.5 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-3.5">
                <div className="flex flex-col items-center sm:items-start gap-2 w-full sm:w-auto">
                  <TetrahedralDice
                    faces={game.diceFaces}
                    rolling={game.phase === 'ROLLING'}
                    zeroCountsAsFour={rules.zeroCountsAsFour}
                    rawRoll={game.rawRoll}
                    effectiveRoll={game.effectiveRoll}
                  />
                  <p
                    role="status"
                    aria-live="polite"
                    className="text-xs sm:text-sm text-[#D6CBB9] text-center sm:text-left leading-snug"
                  >
                    {game.statusMessage}
                  </p>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                  {game.phase === 'GAME_OVER' ? (
                    <button
                      type="button"
                      onClick={() => startNewGame()}
                      className="w-full sm:w-auto min-h-[48px] px-6 py-2.5 rounded-xl bg-[#D4A446] text-[#14110F] font-semibold text-sm hover:bg-[#ECC36B] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
                    >
                      Play Again
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!canRoll}
                      onClick={() => triggerRoll(game.currentPlayer)}
                      className={`w-full sm:w-auto min-h-[48px] px-6 py-2.5 rounded-xl inline-flex items-center justify-center gap-2 font-semibold text-sm transition-all whitespace-nowrap ${
                        canRoll
                          ? 'bg-[#D4A446] text-[#14110F] hover:bg-[#ECC36B] active:scale-[0.98] cursor-pointer shadow-md'
                          : 'bg-[#2A231E] text-[#8E8274] border border-[#3B322A] cursor-not-allowed'
                      }`}
                    >
                      <Dices className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {!humanTurn
                          ? 'Computer Turn'
                          : game.phase === 'SELECT_MOVE'
                          ? 'Choose a Move'
                          : game.phase === 'ROLLING'
                          ? 'Rolling...'
                          : isLocal
                          ? `${activeLabels[game.currentPlayer]} Roll`
                          : 'Roll Dice'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}

            <p className="hidden md:block text-[11px] text-[#7D7265] px-1">
              Keyboard shortcuts: <kbd className="font-mono text-[#B4A796]">Space</kbd> to roll ·{' '}
              <kbd className="font-mono text-[#B4A796]">1–4</kbd> to play a legal move ·{' '}
              <kbd className="font-mono text-[#B4A796]">Z</kbd> to undo
            </p>
          </div>

          {/* Side panel */}
          <aside className="lg:col-span-4 flex flex-col gap-5">
            <div className="rounded-2xl bg-[#1A1613] border border-[#312A24] p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold tracking-wide text-[#F1EAE0]">
                  Race Progress
                </h2>
                <span className="text-[11px] text-[#9C9080]">First to {rules.piecesPerPlayer} out</span>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-[#F1EAE0] truncate">
                      {activeLabels.light} (Ivory)
                    </span>
                    <span className="font-mono tabular-nums text-[#D6CBB9] shrink-0 ml-2">
                      {lightCounts.scored}/{rules.piecesPerPlayer} · {lightProgress}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#2A231E] overflow-hidden">
                    <div
                      className="h-full bg-[#EDE4D3] transition-transform duration-300 origin-left"
                      style={{ transform: `scaleX(${Math.max(0.02, lightProgress / 100)})` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-[#C9BEAB] truncate">
                      {activeLabels.dark} (Lapis)
                    </span>
                    <span className="font-mono tabular-nums text-[#B4A796] shrink-0 ml-2">
                      {darkCounts.scored}/{rules.piecesPerPlayer} · {darkProgress}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#2A231E] overflow-hidden">
                    <div
                      className="h-full bg-[#2B6CB0] transition-transform duration-300 origin-left"
                      style={{ transform: `scaleX(${Math.max(0.02, darkProgress / 100)})` }}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[#2E2721] text-center">
                <div>
                  <div className="font-mono tabular-nums text-lg font-semibold text-[#F1EAE0]">
                    {game.captures[humanSide]}
                  </div>
                  <div className="text-[11px] text-[#9C9080]">{isLocal ? 'P1 takes' : 'Your takes'}</div>
                </div>
                <div>
                  <div className="font-mono tabular-nums text-lg font-semibold text-[#F1EAE0]">
                    {game.rosettesHit.light + game.rosettesHit.dark}
                  </div>
                  <div className="text-[11px] text-[#9C9080]">Rosettes</div>
                </div>
                <div>
                  <div className="font-mono tabular-nums text-lg font-semibold text-[#F1EAE0]">
                    {game.captures[humanSide === 'light' ? 'dark' : 'light']}
                  </div>
                  <div className="text-[11px] text-[#9C9080]">{isLocal ? 'P2 takes' : 'Lost'}</div>
                </div>
              </div>
            </div>

            {isLocal ? (
              <div className="rounded-2xl bg-[#1A1613] border border-[#312A24] p-4 space-y-3">
                <h2 className="font-display text-sm font-semibold text-[#F1EAE0]">Pass &amp; Play Setup</h2>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label htmlFor="p1-name-input" className="text-[11px] text-[#9C9080]">
                      Ivory Player
                    </label>
                    <input
                      id="p1-name-input"
                      type="text"
                      maxLength={14}
                      value={p1Name}
                      onChange={(e) => setP1Name(e.target.value)}
                      className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#14110F] border border-[#3B322A] text-xs text-[#F1EAE0] focus-visible:outline-2 focus-visible:outline-[#D4A446]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="p2-name-input" className="text-[11px] text-[#9C9080]">
                      Lapis Player
                    </label>
                    <input
                      id="p2-name-input"
                      type="text"
                      maxLength={14}
                      value={p2Name}
                      onChange={(e) => setP2Name(e.target.value)}
                      className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#14110F] border border-[#3B322A] text-xs text-[#F1EAE0] focus-visible:outline-2 focus-visible:outline-[#D4A446]"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-[#C9BEAB]">Flip board side on turn change</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoFlipLocal}
                    aria-label="Flip board side on turn change"
                    onClick={() => setAutoFlipLocal((v) => !v)}
                    className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer ${
                      autoFlipLocal ? 'bg-[#D4A446]' : 'bg-[#362E27]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-[#14110F] transition-transform ${
                        autoFlipLocal ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#B4A796]">Opponent Strength</span>
                    <span className="text-[11px] text-[#7D7265]">Applies immediately</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#1A1613] border border-[#312A24]">
                    {DIFFICULTY_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeDifficulty(opt.id)}
                        className={`min-h-[38px] px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          difficulty === opt.id
                            ? 'bg-[#D4A446] text-[#14110F] font-semibold'
                            : 'text-[#B4A796] hover:text-[#F1EAE0]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Collapsible Match Options */}
                <div className="rounded-2xl bg-[#1A1613] border border-[#312A24] p-3.5">
                  <button
                    type="button"
                    aria-expanded={showOptions}
                    onClick={() => setShowOptions((v) => !v)}
                    className="w-full flex items-center justify-between text-xs font-medium text-[#C9BEAB] hover:text-[#F1EAE0] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-[#D4A446]" aria-hidden="true" />
                      <span>Match &amp; Touch Options</span>
                    </span>
                    <span className="text-[11px] text-[#9C9080]">{showOptions ? 'Hide' : 'Show'}</span>
                  </button>

                  {showOptions && (
                    <div className="mt-3 pt-3 border-t border-[#2B241E] space-y-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#C9BEAB]">Your pieces</span>
                        <div className="flex gap-1 p-0.5 rounded-lg bg-[#14110F] border border-[#312A24]">
                          {(['light', 'dark'] as PlayerId[]).map((side) => (
                            <button
                              key={side}
                              type="button"
                              onClick={() => {
                                const next = { ...prefs, humanSide: side };
                                updatePrefs({ humanSide: side });
                                startNewGame(rules, difficulty, playMode, next);
                              }}
                              className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                                prefs.humanSide === side
                                  ? 'bg-[#D4A446] text-[#14110F] font-semibold'
                                  : 'text-[#B4A796] hover:text-[#F1EAE0]'
                              }`}
                            >
                              {side === 'light' ? 'Ivory' : 'Lapis'}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#C9BEAB]">First turn</span>
                        <div className="flex gap-1 p-0.5 rounded-lg bg-[#14110F] border border-[#312A24]">
                          {(
                            [
                              { id: 'human', label: 'You' },
                              { id: 'opponent', label: 'CPU' },
                              { id: 'random', label: 'Coin' },
                            ] as Array<{ id: FirstPlayerOption; label: string }>
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                const next = { ...prefs, firstPlayer: opt.id };
                                updatePrefs({ firstPlayer: opt.id });
                                startNewGame(rules, difficulty, playMode, next);
                              }}
                              className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer ${
                                prefs.firstPlayer === opt.id
                                  ? 'bg-[#D4A446] text-[#14110F] font-semibold'
                                  : 'text-[#B4A796] hover:text-[#F1EAE0]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#C9BEAB]">Auto-play forced single move</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={prefs.autoPlaySingleMove}
                          aria-label="Auto-play forced single move"
                          onClick={() => updatePrefs({ autoPlaySingleMove: !prefs.autoPlaySingleMove })}
                          className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer ${
                            prefs.autoPlaySingleMove ? 'bg-[#D4A446]' : 'bg-[#362E27]'
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-[#14110F] transition-transform ${
                              prefs.autoPlaySingleMove ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#C9BEAB]">Tap-to-preview before moving</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={prefs.tapToConfirm}
                          aria-label="Tap-to-preview before moving"
                          onClick={() => updatePrefs({ tapToConfirm: !prefs.tapToConfirm })}
                          className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer ${
                            prefs.tapToConfirm ? 'bg-[#D4A446]' : 'bg-[#362E27]'
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-[#14110F] transition-transform ${
                              prefs.tapToConfirm ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-[#1A1613] border border-[#312A24] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-[#F1EAE0]">Match Log</h2>
                <button
                  type="button"
                  onClick={onOpenTutorial}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#ECC36B] hover:underline cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Tutorial</span>
                </button>
              </div>
              {game.moveLog.length === 0 ? (
                <p className="text-xs text-[#8E8274] py-2">
                  No moves yet. Roll the pyramidal dice to enter your first piece.
                </p>
              ) : (
                <ul className="space-y-1.5 max-h-[200px] overflow-y-auto pr-1 text-xs">
                  {game.moveLog.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex items-start justify-between gap-2 py-1.5 border-b border-[#29221D] last:border-b-0"
                    >
                      <span
                        className={`leading-snug ${
                          entry.kind === 'capture'
                            ? 'text-[#E38578]'
                            : entry.kind === 'rosette'
                            ? 'text-[#ECC36B]'
                            : entry.player === 'light'
                            ? 'text-[#EDE4D3]'
                            : 'text-[#A6B8CE]'
                        }`}
                      >
                        {entry.description}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-[#7D7265] shrink-0">
                        T{entry.turn}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Native top-layer Victory modal for AI / Local modes */}
      <ModalDialog
        open={victoryModalOpen}
        onClose={() => setDismissedModal(true)}
        labelledBy="match-result-title"
        className="border-[#D4A446]/50 text-center"
      >
        {game.winner && (
          <>
            <p className="text-xs font-medium text-[#ECC36B]">
              {rules.name} · {isLocal ? 'Pass & Play' : difficulty}
            </p>
            <h1 id="match-result-title" className="font-display text-2xl font-bold text-[#F1EAE0] mt-2">
              {isLocal
                ? `${activeLabels[game.winner]} Wins`
                : game.winner === humanSide
                ? 'You Won the Race'
                : 'Computer Wins'}
            </h1>
            <p className="text-sm text-[#C9BEAB] mt-2 leading-relaxed">
              {isLocal
                ? `${activeLabels[game.winner]} guided all ${rules.piecesPerPlayer} pieces off the board first.`
                : game.winner === humanSide
                ? 'All of your pieces escaped the board ahead of the opponent.'
                : 'The computer navigated all pieces off the board first. Ready for a rematch?'}
            </p>

            <div className="grid grid-cols-3 gap-3 my-6 py-4 border-y border-[#312A24]">
              <div>
                <div className="font-mono tabular-nums text-xl font-semibold text-[#F1EAE0]">
                  {game.turnCount}
                </div>
                <div className="text-[11px] text-[#9C9080]">Turns</div>
              </div>
              <div>
                <div className="font-mono tabular-nums text-xl font-semibold text-[#F1EAE0]">
                  {game.captures[game.winner]}
                </div>
                <div className="text-[11px] text-[#9C9080]">Captures</div>
              </div>
              <div>
                <div className="font-mono tabular-nums text-xl font-semibold text-[#F1EAE0]">
                  {game.rosettesHit[game.winner]}
                </div>
                <div className="text-[11px] text-[#9C9080]">Rosettes</div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                autoFocus
                onClick={() => startNewGame()}
                className="w-full min-h-[46px] rounded-xl bg-[#D4A446] text-[#14110F] font-semibold text-sm hover:bg-[#ECC36B] transition-colors cursor-pointer"
              >
                Play Again
              </button>
              <button
                type="button"
                onClick={() => {
                  setDismissedModal(true);
                  onOpenRules();
                }}
                className="w-full min-h-[42px] rounded-xl bg-[#2A231E] text-[#EDE4D3] font-medium text-xs hover:bg-[#362D26] transition-colors cursor-pointer"
              >
                Try Another Ruleset
              </button>
            </div>
          </>
        )}
      </ModalDialog>
    </div>
  );
};
