import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
import { getIntermediatePathCoords } from '../game/engine';
import {
  BOARD_TILES,
  coordKey,
  isValidBoardCell,
  PLAYER_PATHS,
  stepToCoord,
} from '../game/rulesets';
import { Coord, LastMoveInfo, MobileBoardZoom, MoveOption, PlayerId } from '../game/types';
import { GameTokenSVG, TileInlaySVG } from './UrIcons';

interface UrBoardProps {
  pieces: Record<PlayerId, number[]>;
  piecesPerPlayer: number;
  currentPlayer: PlayerId;
  activeControlPlayer?: PlayerId; // Which human seat can click pieces right now (defaults to 'light')
  playerLabels?: Record<PlayerId, string>; // Optional custom labels (e.g. player names)
  flipped?: boolean; // Rotates visual perspective so dark sits at the bottom (horizontal) or right (vertical)
  legalMoves: MoveOption[];
  interactive: boolean;
  onSelectMove: (move: MoveOption) => void;
  showPathFor?: PlayerId | null;
  highlightTargetStep?: number | null;
  hintMove?: MoveOption | null;
  tapToConfirm?: boolean;
  lastMove?: LastMoveInfo | null;
  lastEvent?: {
    type: 'roll' | 'move' | 'capture' | 'rosette' | 'bearOff' | 'skip' | 'win';
    player: PlayerId;
    coord?: Coord | null;
    timestamp: number;
  } | null;
  orientationOverride?: 'auto' | 'horizontal' | 'vertical';
  onToggleOrientation?: () => void;
  mobileZoom?: MobileBoardZoom;
  onToggleMobileZoom?: () => void;
  mobileFitAction?: React.ReactNode;
}

function getOccupant(
  pieces: Record<PlayerId, number[]>,
  row: number,
  col: number,
): { player: PlayerId; step: number; pieceIndex: number } | null {
  for (const player of ['light', 'dark'] as PlayerId[]) {
    const arr = pieces[player];
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i];
      if (s >= 1 && s <= 14) {
        const c = stepToCoord(player, s);
        if (c && c.row === row && c.col === col) {
          return { player, step: s, pieceIndex: i };
        }
      }
    }
  }
  return null;
}

function moveKey(m: MoveOption): string {
  return `${m.pieceIndex}:${m.fromStep}->${m.toStep}`;
}

export const UrBoard: React.FC<UrBoardProps> = ({
  pieces,
  piecesPerPlayer,
  currentPlayer,
  activeControlPlayer = 'light',
  playerLabels = { light: 'You', dark: 'Computer' },
  flipped = false,
  legalMoves,
  interactive,
  onSelectMove,
  showPathFor = null,
  highlightTargetStep = null,
  hintMove = null,
  tapToConfirm = false,
  lastMove = null,
  lastEvent = null,
  orientationOverride = 'auto',
  onToggleOrientation,
  mobileZoom = 'fit',
  onToggleMobileZoom,
  mobileFitAction,
}) => {
  const [hoveredMove, setHoveredMove] = useState<MoveOption | null>(null);
  const [pendingMove, setPendingMove] = useState<MoveOption | null>(null);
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

  // Reset pending move whenever turn/legal moves change
  useEffect(() => {
    setPendingMove(null);
    setHoveredMove(null);
  }, [legalMoves, currentPlayer, interactive]);

  const isVertical =
    orientationOverride === 'vertical'
      ? true
      : orientationOverride === 'horizontal'
      ? false
      : isMobileNarrow;

  const isMobileFit = isMobileNarrow && mobileZoom === 'fit';
  const isCompactVerticalFit = isMobileFit && isVertical;

  const canInteractNow = interactive && currentPlayer === activeControlPlayer;

  const movesByFromKey = new Map<string, MoveOption>();
  const movesByToKey = new Map<string, MoveOption>();
  let entryMove: MoveOption | null = null;
  const bearOffMoves: MoveOption[] = [];

  for (const m of legalMoves) {
    if (m.fromCoord) movesByFromKey.set(coordKey(m.fromCoord.row, m.fromCoord.col), m);
    if (m.toCoord) movesByToKey.set(coordKey(m.toCoord.row, m.toCoord.col), m);
    if (m.isEntry) entryMove = m;
    if (m.isBearOff) bearOffMoves.push(m);
  }

  const handleMoveActivate = (move: MoveOption) => {
    if (!canInteractNow) return;
    if (!tapToConfirm) {
      setPendingMove(null);
      onSelectMove(move);
      return;
    }
    if (pendingMove && moveKey(pendingMove) === moveKey(move)) {
      setPendingMove(null);
      onSelectMove(move);
    } else {
      setPendingMove(move);
    }
  };

  const activePreviewMove = pendingMove ?? hoveredMove;
  const previewStepCoords = new Set<string>();
  if (activePreviewMove) {
    for (const c of getIntermediatePathCoords(
      currentPlayer,
      activePreviewMove.fromStep,
      activePreviewMove.toStep,
    )) {
      previewStepCoords.add(coordKey(c.row, c.col));
    }
  }

  const pathIndexMap = new Map<string, number>();
  if (showPathFor) {
    PLAYER_PATHS[showPathFor].forEach((c, idx) => {
      pathIndexMap.set(coordKey(c.row, c.col), idx + 1);
    });
  }

  const waitingCount: Record<PlayerId, number> = {
    light: pieces.light.filter((s) => s === 0).length,
    dark: pieces.dark.filter((s) => s === 0).length,
  };
  const scoredCount: Record<PlayerId, number> = {
    light: pieces.light.filter((s) => s >= 15).length,
    dark: pieces.dark.filter((s) => s >= 15).length,
  };

  // Horizontal: top tray aligns with top board row (gridRow 1), bottom tray with bottom row (gridRow 3).
  // Vertical: topPlayer aligns with LEFT column (col 1), bottomPlayer aligns with RIGHT column (col 3).
  const topPlayer: PlayerId = flipped ? 'light' : 'dark';
  const bottomPlayer: PlayerId = flipped ? 'dark' : 'light';

  const lastFromKey = lastMove?.fromCoord ? coordKey(lastMove.fromCoord.row, lastMove.fromCoord.col) : null;
  const lastToKey = lastMove?.toCoord ? coordKey(lastMove.toCoord.row, lastMove.toCoord.col) : null;
  const hintFromKey = hintMove?.fromCoord ? coordKey(hintMove.fromCoord.row, hintMove.fromCoord.col) : null;
  const hintToKey = hintMove?.toCoord ? coordKey(hintMove.toCoord.row, hintMove.toCoord.col) : null;

  const gridTemplateStyle: React.CSSProperties = isVertical
    ? isCompactVerticalFit
      ? {
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gridTemplateRows: 'repeat(8, minmax(0, 1fr))',
          aspectRatio: '3 / 8',
          width: 'clamp(108px, calc((100dvh - 196px) * 3 / 8), min(calc(100cqi - 100px), 240px))',
        }
      : {
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gridTemplateRows: 'repeat(8, minmax(0, 1fr))',
          aspectRatio: '3 / 8',
          maxWidth: '286px',
        }
    : {
        gridTemplateColumns: 'repeat(8, minmax(0, 1fr))',
        gridTemplateRows: 'repeat(3, minmax(0, 1fr))',
        aspectRatio: '8 / 3',
        maxWidth: isMobileFit ? '100%' : '780px',
      };

  const renderSideTokenRail = (player: PlayerId, side: 'left' | 'right') => {
    const waiting = Math.min(waitingCount[player], piecesPerPlayer);
    const scored = Math.min(scoredCount[player], piecesPerPlayer);
    const isControlledSeat = player === activeControlPlayer;
    const isEntryActive = canInteractNow && isControlledSeat && entryMove !== null;
    const isEntryHinted = Boolean(hintMove?.isEntry && isEntryActive);
    const isEntryPending = Boolean(pendingMove?.isEntry && isEntryActive);
    const singleBearOffMove =
      canInteractNow && isControlledSeat && bearOffMoves.length === 1 ? bearOffMoves[0] : null;
    const isExitPending = Boolean(pendingMove?.isBearOff && singleBearOffMove);

    const tokenSizeStyle: React.CSSProperties = {
      width: 'min(100%, clamp(22px, 5.8cqh, 30px))',
    };

    const exitSpacingClass =
      scored <= 4 ? 'gap-0.5' : scored === 5 ? '-space-y-1' : '-space-y-2';

    return (
      <div
        className="relative h-full w-full grid gap-1"
        style={{
          gridTemplateRows: 'repeat(8, minmax(0, 1fr))',
          containerType: 'size',
        }}
        data-side-rail={side}
      >
        {/* Entrance tokens: aligned beside Rows 1-4 right above "↑ In" */}
        <div
          style={{ gridRow: '1 / 5' }}
          className="flex flex-col justify-end items-center min-h-0"
        >
          <button
            type="button"
            disabled={!isEntryActive}
            onClick={() => isEntryActive && entryMove && handleMoveActivate(entryMove)}
            onMouseEnter={() => isEntryActive && entryMove && setHoveredMove(entryMove)}
            onMouseLeave={() => setHoveredMove(null)}
            onFocus={() => isEntryActive && entryMove && setHoveredMove(entryMove)}
            onBlur={() => setHoveredMove(null)}
            aria-label={
              isEntryActive
                ? `Enter a ${playerLabels[player]} piece onto square ${entryMove?.toStep}`
                : `${playerLabels[player]} entrance reserve: ${waiting} of ${piecesPerPlayer} tokens waiting`
            }
            className={`w-full min-h-[36px] flex flex-col justify-end items-center gap-0.5 py-1 px-0.5 rounded-xl transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ECC36B] ${
              isEntryActive
                ? isEntryPending || isEntryHinted
                  ? 'bg-[#D4A446]/20 ring-2 ring-[#ECC36B] cursor-pointer'
                  : 'bg-[#D4A446]/12 ring-1 ring-[#D4A446]/80 hover:bg-[#D4A446]/20 cursor-pointer'
                : 'cursor-default'
            }`}
          >
            {Array.from({ length: waiting }).map((_, idx) => {
              const isLeadToken = idx === waiting - 1;
              return (
                <div
                  key={`${player}-wait-${idx}`}
                  style={tokenSizeStyle}
                  className={`aspect-square shrink-0 ${
                    isEntryActive && isLeadToken ? 'animate-target-breathe' : ''
                  }`}
                >
                  <GameTokenSVG
                    player={player}
                    highlighted={isEntryActive && isLeadToken}
                  />
                </div>
              );
            })}
          </button>
        </div>

        {/* Exit tokens: aligned beside Rows 6-8 right next to "↑ Exit" */}
        <div
          style={{ gridRow: '6 / 9' }}
          className="flex flex-col justify-start items-center min-h-0 pt-1"
        >
          <button
            type="button"
            disabled={!singleBearOffMove}
            onClick={() => singleBearOffMove && handleMoveActivate(singleBearOffMove)}
            onMouseEnter={() => singleBearOffMove && setHoveredMove(singleBearOffMove)}
            onMouseLeave={() => setHoveredMove(null)}
            onFocus={() => singleBearOffMove && setHoveredMove(singleBearOffMove)}
            onBlur={() => setHoveredMove(null)}
            aria-label={
              singleBearOffMove
                ? `Exit ${playerLabels[player]} piece from square ${singleBearOffMove.fromStep}`
                : `${playerLabels[player]} exited tokens: ${scored} of ${piecesPerPlayer}`
            }
            className={`w-full min-h-[36px] flex flex-col justify-start items-center py-1 px-0.5 rounded-xl transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ECC36B] ${
              singleBearOffMove
                ? isExitPending
                  ? 'bg-[#D4A446]/25 ring-2 ring-[#ECC36B] cursor-pointer'
                  : 'bg-[#D4A446]/15 ring-1 ring-[#D4A446] hover:bg-[#D4A446]/25 cursor-pointer'
                : 'cursor-default'
            }`}
          >
            {singleBearOffMove && (
              <span className="mb-1 px-1.5 py-0.5 rounded bg-[#D4A446] text-[#14110F] text-[9px] font-bold leading-none animate-target-breathe whitespace-nowrap">
                {isExitPending ? 'OK' : 'Exit'}
              </span>
            )}
            {scored > 0 && (
              <div className={`w-full flex flex-col items-center ${exitSpacingClass}`}>
                {Array.from({ length: scored }).map((_, idx) => (
                  <div
                    key={`${player}-exit-${idx}`}
                    style={tokenSizeStyle}
                    className="aspect-square shrink-0 animate-token-arrive"
                  >
                    <GameTokenSVG player={player} />
                  </div>
                ))}
              </div>
            )}
          </button>
        </div>
      </div>
    );
  };

  const renderDualVerticalTray = () => {
    const renderHalf = (player: PlayerId, side: 'left' | 'right') => {
      const waiting = waitingCount[player];
      const scored = scoredCount[player];
      const isActivePlayer = currentPlayer === player;
      const isControlledSeat = player === activeControlPlayer;
      const isEntryActive = canInteractNow && isControlledSeat && entryMove !== null;
      const isEntryHinted = Boolean(hintMove?.isEntry && isEntryActive);
      const singleBearOffMove =
        canInteractNow && isControlledSeat && bearOffMoves.length === 1 ? bearOffMoves[0] : null;

      return (
        <div
          className={`flex items-center justify-between gap-1.5 px-2 py-0.5 rounded-xl border transition-colors min-h-[36px] ${
            isActivePlayer
              ? 'bg-[#26201C] border-[#D4A446]/70'
              : 'bg-[#1A1613] border-[#312A24]'
          } ${side === 'right' ? 'flex-row' : 'flex-row'}`}
        >
          <button
            type="button"
            disabled={!isEntryActive}
            onClick={() => isEntryActive && entryMove && handleMoveActivate(entryMove)}
            className={`flex items-center gap-1.5 min-h-[32px] min-w-0 rounded-lg px-1 py-0.5 text-left transition-all ${
              isEntryActive
                ? isEntryHinted
                  ? 'bg-[#D4A446]/25 ring-2 ring-[#ECC36B] cursor-pointer'
                  : 'bg-[#D4A446]/15 ring-1 ring-[#D4A446] cursor-pointer'
                : 'cursor-default'
            }`}
            aria-label={
              isEntryActive
                ? `Enter a piece onto square ${entryMove?.toStep}`
                : `${playerLabels[player]} reserve: ${waiting} pieces waiting`
            }
          >
            <div className={`w-5 h-5 shrink-0 ${isEntryActive ? 'animate-target-breathe' : ''}`}>
              <GameTokenSVG player={player} highlighted={isEntryActive} />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-[#EDE4D3] truncate leading-tight">
                {playerLabels[player]}
              </div>
              <div className="text-[10px] font-mono tabular-nums text-[#B4A796] leading-tight">
                {isEntryActive ? (
                  <span className="text-[#ECC36B] font-semibold">
                    {pendingMove?.isEntry ? 'Confirm →' : `Enter (${waiting})`}
                  </span>
                ) : (
                  <span>In: {waiting}</span>
                )}
              </div>
            </div>
          </button>

          {singleBearOffMove ? (
            <button
              type="button"
              onClick={() => handleMoveActivate(singleBearOffMove)}
              className="inline-flex items-center gap-0.5 min-h-[30px] px-2 py-0.5 rounded-lg bg-[#D4A446] text-[#14110F] text-[11px] font-semibold animate-target-breathe cursor-pointer shrink-0"
            >
              <span>Exit</span>
              <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </button>
          ) : (
            <div className="font-mono tabular-nums text-[11px] text-[#B4A796] shrink-0">
              <span className="text-[#EDE4D3] font-semibold">{scored}</span>
              <span className="text-[#7D7265]">/{piecesPerPlayer}</span>
            </div>
          )}
        </div>
      );
    };

    return (
      <div className="grid grid-cols-2 gap-1.5">
        {renderHalf(topPlayer, 'left')}
        {renderHalf(bottomPlayer, 'right')}
      </div>
    );
  };

  const renderTrayBar = (player: PlayerId) => {
    const waiting = waitingCount[player];
    const scored = scoredCount[player];
    const isActivePlayer = currentPlayer === player;
    const isControlledSeat = player === activeControlPlayer;
    const isEntryActive = canInteractNow && isControlledSeat && entryMove !== null;
    const isEntryHinted = Boolean(hintMove?.isEntry && isEntryActive);
    const singleBearOffMove =
      canInteractNow && isControlledSeat && bearOffMoves.length === 1 ? bearOffMoves[0] : null;
    const hasMultipleBearOffs = canInteractNow && isControlledSeat && bearOffMoves.length > 1;

    return (
      <div
        className={`flex items-center justify-between gap-2 rounded-xl border transition-colors ${
          isMobileFit ? 'px-2.5 py-1' : 'px-3 py-2'
        } ${
          isActivePlayer
            ? 'bg-[#26201C] border-[#D4A446]/65'
            : 'bg-[#1A1613] border-[#312A24]'
        }`}
      >
        <button
          type="button"
          disabled={!isEntryActive}
          onClick={() => isEntryActive && entryMove && handleMoveActivate(entryMove)}
          onMouseEnter={() => isEntryActive && entryMove && setHoveredMove(entryMove)}
          onMouseLeave={() => setHoveredMove(null)}
          className={`flex items-center gap-2 rounded-lg px-2 py-0.5 text-left transition-all ${
            isMobileFit ? 'min-h-[34px]' : 'min-h-[40px]'
          } ${
            isEntryActive
              ? isEntryHinted
                ? 'bg-[#D4A446]/25 ring-2 ring-[#ECC36B] hover:bg-[#D4A446]/30 cursor-pointer'
                : 'bg-[#D4A446]/15 ring-1 ring-[#D4A446] hover:bg-[#D4A446]/25 cursor-pointer'
              : 'cursor-default'
          }`}
          aria-label={
            isEntryActive
              ? `Enter a piece onto square ${entryMove?.toStep}`
              : `${playerLabels[player]} reserve: ${waiting} pieces waiting`
          }
        >
          <span className="text-[11px] font-medium text-[#C9BEAB] whitespace-nowrap max-w-[96px] truncate">
            {playerLabels[player]}
          </span>
          <div className="flex items-center -space-x-2">
            {Array.from({ length: Math.min(waiting, piecesPerPlayer) }).map((_, i) => (
              <div
                key={i}
                className={`${isMobileFit ? 'w-5 h-5' : 'w-6 h-6 sm:w-7 sm:h-7'} ${
                  isEntryActive && i === 0 ? 'animate-target-breathe' : ''
                }`}
              >
                <GameTokenSVG player={player} highlighted={isEntryActive && i === 0} />
              </div>
            ))}
            {waiting === 0 && <span className="text-[11px] text-[#7D7265] pl-2">All in</span>}
          </div>
          <span className="font-mono tabular-nums text-xs font-medium text-[#F1EAE0] pl-1">{waiting}</span>
          {isEntryActive && (
            <span className="text-[11px] font-semibold text-[#ECC36B] whitespace-nowrap ml-1">
              {pendingMove?.isEntry ? 'Tap again →' : 'Enter →'}
            </span>
          )}
        </button>

        <div className="flex items-center gap-2">
          {singleBearOffMove && (
            <button
              type="button"
              onClick={() => handleMoveActivate(singleBearOffMove)}
              onMouseEnter={() => setHoveredMove(singleBearOffMove)}
              onMouseLeave={() => setHoveredMove(null)}
              className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-[#D4A446] text-[#14110F] text-xs font-semibold hover:bg-[#ECC36B] transition-colors animate-target-breathe cursor-pointer whitespace-nowrap"
            >
              <span>{pendingMove?.isBearOff ? 'Confirm Exit' : 'Exit'}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          {hasMultipleBearOffs && (
            <span className="text-[11px] font-medium text-[#ECC36B] whitespace-nowrap">
              Tap a piece to exit
            </span>
          )}
          <div className="flex items-center gap-1.5 text-xs text-[#B4A796] tabular-nums font-mono whitespace-nowrap">
            <span className="text-[#EDE4D3] font-semibold">{scored}</span>
            <span className="text-[#7D7265]">/{piecesPerPlayer}</span>
            <span className="font-sans text-[11px] text-[#9C9080] hidden sm:inline">out</span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className={`w-full flex flex-col select-none ${isMobileFit ? 'gap-1.5' : 'gap-2.5'}`}>
      {isCompactVerticalFit ? renderDualVerticalTray() : renderTrayBar(topPlayer)}

      <div
        className={`relative flex flex-col items-center justify-center rounded-2xl bg-[#181411] border border-[#3B322A] overflow-hidden ${
          isMobileFit ? 'p-2' : 'p-3 sm:p-5'
        }`}
      >
        <img
          src="/images/ur-table-surface.webp"
          alt=""
          width={1280}
          height={714}
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
          aria-hidden="true"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/50 pointer-events-none" />

        <div className={`relative w-full flex items-center justify-between gap-2 ${isMobileFit ? 'mb-1.5' : 'mb-2'}`}>
          {tapToConfirm && pendingMove ? (
            <div className="inline-flex items-center gap-2 px-2 py-1 rounded-lg bg-[#26201C]/90 border border-[#D4A446]/60 text-[11px] text-[#F1EAE0]">
              <span>
                {pendingMove.isEntry
                  ? `Enter → ${pendingMove.toStep}`
                  : pendingMove.isBearOff
                  ? `Exit ${pendingMove.fromStep}`
                  : `${pendingMove.fromStep} → ${pendingMove.toStep}`}
              </span>
              <button
                type="button"
                onClick={() => {
                  const m = pendingMove;
                  setPendingMove(null);
                  onSelectMove(m);
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#D4A446] text-[#14110F] font-semibold hover:bg-[#ECC36B] cursor-pointer"
              >
                <Check className="w-3 h-3" aria-hidden="true" />
                <span>Confirm</span>
              </button>
            </div>
          ) : isMobileNarrow && onToggleMobileZoom && mobileZoom === 'fit' ? (
            <button
              type="button"
              onClick={onToggleMobileZoom}
              aria-pressed
              aria-label="Exit fit screen view and show menus"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap bg-[#D4A446]/15 border-[#D4A446]/60 text-[#ECC36B]"
            >
              <ZoomIn className="w-3 h-3" aria-hidden="true" />
              <span>Exit Fit</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-1.5">
            {isMobileFit && !(tapToConfirm && pendingMove) && mobileFitAction}

            {isMobileNarrow && onToggleMobileZoom && mobileZoom !== 'fit' && (
              <button
                type="button"
                onClick={onToggleMobileZoom}
                aria-pressed={false}
                aria-label="Switch to full-screen fit view"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap bg-[#14110F]/75 border-[#4A3F35] text-[#D6CBB9] hover:text-[#F1EAE0]"
              >
                <ZoomOut className="w-3 h-3" aria-hidden="true" />
                <span>Fit Screen</span>
              </button>
            )}

            {onToggleOrientation && (
              <button
                type="button"
                onClick={onToggleOrientation}
                aria-label={isVertical ? 'Switch board to horizontal layout' : 'Switch board to vertical layout'}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#14110F]/75 border border-[#4A3F35] text-[11px] font-medium text-[#D6CBB9] hover:text-[#F1EAE0] hover:border-[#D4A446]/60 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCw className="w-3 h-3" aria-hidden="true" />
                <span>{isVertical ? 'Horizontal' : 'Vertical'}</span>
              </button>
            )}
          </div>
        </div>

        <div
          className={
            isCompactVerticalFit
              ? 'relative w-full grid grid-cols-[minmax(44px,1fr)_auto_minmax(44px,1fr)] items-stretch gap-1.5'
              : 'relative w-full'
          }
          style={isCompactVerticalFit ? { containerType: 'inline-size' } : undefined}
        >
          {isCompactVerticalFit && renderSideTokenRail(topPlayer, 'left')}

          <div
            className={`relative mx-auto grid ${isMobileFit ? 'gap-1' : 'gap-1.5 sm:gap-2'} ${
              isCompactVerticalFit ? '' : 'w-full'
            }`}
          style={gridTemplateStyle}
          role="group"
          aria-label="Royal Game of Ur 20-square board"
        >
          {/* Accurate directional markers in the two 2-cell cutouts (cols 4-5) */}
          {!isVertical && (
            <>
              <div
                style={{ gridColumn: '5 / span 2', gridRow: 1 }}
                className="flex items-center justify-between px-1 text-[9px] sm:text-[10px] tracking-wide text-[#B4A796]/65 font-mono pointer-events-none"
                aria-hidden="true"
              >
                <span>← In</span>
                <span>← Exit</span>
              </div>
              <div
                style={{ gridColumn: '5 / span 2', gridRow: 3 }}
                className="flex items-center justify-between px-1 text-[9px] sm:text-[10px] tracking-wide text-[#ECC36B]/80 font-mono pointer-events-none"
                aria-hidden="true"
              >
                <span>← In</span>
                <span>← Exit</span>
              </div>
            </>
          )}

          {isVertical && (
            <>
              <div
                style={{ gridColumn: 1, gridRow: '5 / span 2' }}
                className="flex flex-col items-center justify-between py-0.5 text-[9px] sm:text-[10px] text-[#B4A796]/60 font-mono pointer-events-none whitespace-nowrap"
                aria-hidden="true"
              >
                <span>↑ In</span>
                <span>↑ Exit</span>
              </div>
              <div
                style={{ gridColumn: 3, gridRow: '5 / span 2' }}
                className="flex flex-col items-center justify-between py-0.5 text-[9px] sm:text-[10px] text-[#ECC36B]/80 font-mono pointer-events-none whitespace-nowrap"
                aria-hidden="true"
              >
                <span>↑ In</span>
                <span>↑ Exit</span>
              </div>
            </>
          )}

          {BOARD_TILES.map((tile) => {
            if (!isValidBoardCell(tile.row, tile.col)) return null;
            const key = coordKey(tile.row, tile.col);
            const occupant = getOccupant(pieces, tile.row, tile.col);
            const moveFromHere = canInteractNow ? movesByFromKey.get(key) : undefined;
            const moveToHere = canInteractNow ? movesByToKey.get(key) : undefined;
            const isPreviewed = previewStepCoords.has(key);
            const pathNum = pathIndexMap.get(key);
            const hintCoord =
              highlightTargetStep !== null ? stepToCoord(activeControlPlayer, highlightTargetStep) : null;
            const isTargetHint = hintCoord !== null && coordKey(hintCoord.row, hintCoord.col) === key;
            const isHintSquare = Boolean(canInteractNow && (hintFromKey === key || hintToKey === key));
            const isLastFrom = lastFromKey === key && !moveToHere && !moveFromHere;
            const isLastTo = lastToKey === key && !moveToHere && !moveFromHere;

            const isRecentEventHere =
              lastEvent?.coord && lastEvent.coord.row === tile.row && lastEvent.coord.col === tile.col;

            const visualRow = flipped ? tile.row : 2 - tile.row;
            const gridStyle = isVertical
              ? { gridColumn: visualRow + 1, gridRow: tile.col + 1 }
              : { gridColumn: tile.col + 1, gridRow: visualRow + 1 };

            const activeMove = moveToHere ?? moveFromHere;
            const clickable = Boolean(activeMove);
            const isPendingSelected = Boolean(
              pendingMove && activeMove && moveKey(pendingMove) === moveKey(activeMove),
            );
            const isCaptureTarget = Boolean(moveToHere?.isCapture);
            const hasLegalNimbus = Boolean(
              isPendingSelected || moveToHere || isTargetHint || isHintSquare,
            );
            const isStrongNimbus = Boolean(isPendingSelected || isHintSquare);

            const stepForActive =
              PLAYER_PATHS[activeControlPlayer].findIndex(
                (c) => c.row === tile.row && c.col === tile.col,
              ) + 1;

            return (
              <button
                key={key}
                type="button"
                disabled={!clickable}
                onClick={() => activeMove && handleMoveActivate(activeMove)}
                onMouseEnter={() => activeMove && setHoveredMove(activeMove)}
                onMouseLeave={() => setHoveredMove(null)}
                onFocus={() => activeMove && setHoveredMove(activeMove)}
                onBlur={() => setHoveredMove(null)}
                style={gridStyle}
                aria-pressed={tapToConfirm && clickable ? isPendingSelected : undefined}
                aria-label={`${
                  stepForActive > 0 ? `Square ${stepForActive}` : `Opponent lane row ${tile.row + 1} col ${tile.col + 1}`
                }${tile.isRosette ? ', rosette' : ''}${
                  occupant ? `, occupied by ${playerLabels[occupant.player]}` : ''
                }${moveToHere?.isCapture ? ', capture move' : ''}${
                  moveFromHere?.isBearOff ? ', exit board move' : ''
                }${activeMove ? ', playable move' : ''}`}
                className={`relative aspect-square rounded-md sm:rounded-lg transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ECC36B] ${
                  isMobileFit ? 'p-[2px]' : 'p-[3px] sm:p-1'
                } ${
                  isStrongNimbus ? 'z-10' : hasLegalNimbus ? 'z-[5]' : ''
                } ${
                  tile.isRosette
                    ? 'bg-[#E9DECA] shadow-[inset_0_0_0_2px_#B88B32,0_3px_8px_rgba(0,0,0,0.45)]'
                    : tile.isShared
                    ? 'bg-[#E6DAC4] shadow-[inset_0_0_0_1.5px_#493D33,0_3px_8px_rgba(0,0,0,0.45)]'
                    : 'bg-[#EDE4D3] shadow-[inset_0_0_0_1.5px_#5B4D40,0_3px_8px_rgba(0,0,0,0.45)]'
                } ${
                  clickable ? 'cursor-pointer hover:brightness-105 active:scale-[0.96]' : 'cursor-default'
                } ${
                  isPendingSelected
                    ? isCaptureTarget
                      ? 'ring-2 sm:ring-[3px] ring-[#B83B2C] brightness-105'
                      : 'brightness-105'
                    : isCaptureTarget
                    ? 'ring-2 sm:ring-[3px] ring-[#B83B2C]'
                    : hasLegalNimbus
                    ? ''
                    : moveFromHere
                    ? 'ring-2 ring-[#1E4D8C]/85'
                    : isLastTo
                    ? 'ring-2 ring-[#D4A446]/65'
                    : ''
                }`}
              >
                {hasLegalNimbus && (
                  <span
                    className={`absolute inset-0 rounded-[inherit] pointer-events-none ${
                      isCaptureTarget
                        ? 'legal-nimbus-capture'
                        : isStrongNimbus
                        ? 'legal-nimbus-strong'
                        : 'legal-nimbus'
                    }`}
                    aria-hidden="true"
                  />
                )}

                <TileInlaySVG motif={tile.motif} isShared={tile.isShared} />

                {isLastFrom && (
                  <div
                    className="absolute inset-1 rounded border-2 border-dashed border-[#D4A446]/70 pointer-events-none"
                    aria-hidden="true"
                  />
                )}

                {isPreviewed && (
                  <div className="absolute inset-0 rounded-md sm:rounded-lg bg-[#2DD4BF]/28 pointer-events-none" />
                )}

                {isRecentEventHere && (lastEvent?.type === 'rosette' || lastEvent?.type === 'capture') && (
                  <div
                    key={lastEvent.timestamp}
                    className={`absolute inset-0 rounded-md sm:rounded-lg border-[3px] animate-rosette-ring pointer-events-none ${
                      lastEvent.type === 'capture' ? 'border-[#D45544]' : 'border-[#ECC36B]'
                    }`}
                  />
                )}

                {(moveToHere || isTargetHint) && !occupant && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <span
                      className={`${
                        isMobileFit ? 'w-4 h-4' : 'w-5 h-5 sm:w-6 sm:h-6'
                      } rounded-full border-2 border-[#14110F]/85 animate-target-breathe ${
                        isHintSquare
                          ? 'bg-[#5EEAD4] shadow-[0_0_12px_rgba(94,234,212,1)]'
                          : 'bg-[#2DD4BF] shadow-[0_0_10px_rgba(45,212,191,0.9)]'
                      }`}
                    />
                  </div>
                )}

                {moveToHere?.isCapture && (
                  <span className="absolute bottom-0.5 inset-x-0.5 z-20 rounded bg-[#B83B2C] text-[8px] sm:text-[10px] font-bold text-white leading-tight py-[1px] text-center pointer-events-none shadow">
                    Take
                  </span>
                )}

                {moveFromHere?.isBearOff && (
                  <span className="absolute bottom-0.5 inset-x-0.5 z-20 rounded bg-[#D4A446] text-[8px] sm:text-[10px] font-bold text-[#14110F] leading-tight py-[1px] text-center pointer-events-none shadow">
                    Exit
                  </span>
                )}

                {pathNum !== undefined && (
                  <span
                    className={`absolute top-0.5 left-0.5 z-10 rounded bg-[#14110F]/85 text-[#ECC36B] font-mono font-semibold flex items-center justify-center pointer-events-none ${
                      isMobileFit ? 'w-3.5 h-3.5 text-[8px]' : 'w-4 h-4 sm:w-5 sm:h-5 text-[9px] sm:text-[10px]'
                    }`}
                  >
                    {pathNum}
                  </span>
                )}

                {occupant && (
                  <div
                    key={`${occupant.player}-${occupant.pieceIndex}-${occupant.step}`}
                    className={`absolute inset-[10%] z-10 flex items-center justify-center pointer-events-none animate-token-arrive ${
                      moveFromHere ? 'scale-105' : ''
                    }`}
                  >
                    <GameTokenSVG
                      player={occupant.player}
                      highlighted={Boolean(moveFromHere || isHintSquare)}
                    />
                  </div>
                )}
              </button>
            );
          })}
          </div>

          {isCompactVerticalFit && renderSideTokenRail(bottomPlayer, 'right')}
        </div>
      </div>

      {!isCompactVerticalFit && renderTrayBar(bottomPlayer)}
    </div>
  );
};
