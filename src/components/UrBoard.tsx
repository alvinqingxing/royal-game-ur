import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, RotateCw } from 'lucide-react';
import { getIntermediatePathCoords } from '../game/engine';
import {
  BOARD_TILES,
  coordKey,
  isValidBoardCell,
  PLAYER_PATHS,
  stepToCoord,
} from '../game/rulesets';
import { Coord, LastMoveInfo, MoveOption, PlayerId } from '../game/types';
import { GameTokenSVG, TileInlaySVG } from './UrIcons';

interface UrBoardProps {
  pieces: Record<PlayerId, number[]>;
  piecesPerPlayer: number;
  currentPlayer: PlayerId;
  activeControlPlayer?: PlayerId; // Which human seat can click pieces right now (defaults to 'light')
  playerLabels?: Record<PlayerId, string>; // Optional custom labels (e.g. player names)
  flipped?: boolean; // Rotates visual perspective so dark sits at the bottom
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

  // Top tray always aligns visually with top board row (gridRow 1); bottom tray with bottom board row (gridRow 3)
  const topPlayer: PlayerId = flipped ? 'light' : 'dark';
  const bottomPlayer: PlayerId = flipped ? 'dark' : 'light';

  const lastFromKey = lastMove?.fromCoord ? coordKey(lastMove.fromCoord.row, lastMove.fromCoord.col) : null;
  const lastToKey = lastMove?.toCoord ? coordKey(lastMove.toCoord.row, lastMove.toCoord.col) : null;
  const hintFromKey = hintMove?.fromCoord ? coordKey(hintMove.fromCoord.row, hintMove.fromCoord.col) : null;
  const hintToKey = hintMove?.toCoord ? coordKey(hintMove.toCoord.row, hintMove.toCoord.col) : null;

  const gridTemplateStyle = isVertical
    ? {
        gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
        gridTemplateRows: 'repeat(8, minmax(0, 1fr))',
        aspectRatio: '3 / 8',
        maxWidth: '286px',
      }
    : {
        gridTemplateColumns: 'repeat(8, minmax(0, 1fr))',
        gridTemplateRows: 'repeat(3, minmax(0, 1fr))',
        aspectRatio: '8 / 3',
        maxWidth: '780px',
      };

  const renderTrayBar = (player: PlayerId) => {
    const waiting = waitingCount[player];
    const scored = scoredCount[player];
    const isActivePlayer = currentPlayer === player;
    const isControlledSeat = player === activeControlPlayer;
    const isEntryActive = canInteractNow && isControlledSeat && entryMove !== null;
    const isEntryHinted = Boolean(hintMove?.isEntry && isEntryActive);
    // Only offer direct tray Exit shortcut when unambiguous (1 piece can bear off)
    const singleBearOffMove =
      canInteractNow && isControlledSeat && bearOffMoves.length === 1 ? bearOffMoves[0] : null;
    const hasMultipleBearOffs = canInteractNow && isControlledSeat && bearOffMoves.length > 1;

    return (
      <div
        className={`flex items-center justify-between gap-3 px-3 py-2 rounded-xl border transition-colors ${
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
          className={`flex items-center gap-2 min-h-[40px] rounded-lg px-2 py-1 text-left transition-all ${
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
                className={`w-6 h-6 sm:w-7 sm:h-7 ${isEntryActive && i === 0 ? 'animate-target-breathe' : ''}`}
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
              className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-lg bg-[#D4A446] text-[#14110F] text-xs font-semibold hover:bg-[#ECC36B] transition-colors animate-target-breathe cursor-pointer whitespace-nowrap"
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
    <div className="w-full flex flex-col gap-2.5 select-none">
      {renderTrayBar(topPlayer)}

      <div className="relative flex flex-col items-center justify-center rounded-2xl bg-[#181411] border border-[#3B322A] p-3 sm:p-5 overflow-hidden">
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

        <div className="relative w-full flex items-center justify-between gap-2 mb-2">
          {tapToConfirm && pendingMove ? (
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#26201C]/90 border border-[#D4A446]/60 text-xs text-[#F1EAE0]">
              <span>
                {pendingMove.isEntry
                  ? `Enter onto square ${pendingMove.toStep}`
                  : pendingMove.isBearOff
                  ? `Exit piece from square ${pendingMove.fromStep}`
                  : `Move ${pendingMove.fromStep} → ${pendingMove.toStep}`}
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
          ) : (
            <span />
          )}

          {onToggleOrientation && (
            <button
              type="button"
              onClick={onToggleOrientation}
              aria-label={isVertical ? 'Switch board to horizontal layout' : 'Switch board to vertical layout'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#14110F]/75 border border-[#4A3F35] text-[11px] font-medium text-[#D6CBB9] hover:text-[#F1EAE0] hover:border-[#D4A446]/60 transition-colors cursor-pointer"
            >
              <RotateCw className="w-3 h-3" aria-hidden="true" />
              <span>{isVertical ? 'Horizontal' : 'Vertical'}</span>
            </button>
          )}
        </div>

        <div
          className="relative w-full mx-auto grid gap-1.5 sm:gap-2"
          style={gridTemplateStyle}
          role="group"
          aria-label="Royal Game of Ur 20-square board"
        >
          {/* Accurate directional markers in the two 2-cell cutouts (cols 4-5) */}
          {!isVertical && (
            <>
              <div
                style={{ gridColumn: '5 / span 2', gridRow: 1 }}
                className="flex items-center justify-between px-1.5 text-[10px] tracking-wide text-[#B4A796]/65 font-mono pointer-events-none"
                aria-hidden="true"
              >
                <span>← In</span>
                <span>← Exit</span>
              </div>
              <div
                style={{ gridColumn: '5 / span 2', gridRow: 3 }}
                className="flex items-center justify-between px-1.5 text-[10px] tracking-wide text-[#ECC36B]/80 font-mono pointer-events-none"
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
                className="flex flex-col items-center justify-between py-1 text-[10px] text-[#B4A796]/60 font-mono pointer-events-none"
                aria-hidden="true"
              >
                <span>↑ In</span>
                <span>↑ Exit</span>
              </div>
              <div
                style={{ gridColumn: 3, gridRow: '5 / span 2' }}
                className="flex flex-col items-center justify-between py-1 text-[10px] text-[#ECC36B]/80 font-mono pointer-events-none"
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

            // Align light (row 0) with bottom row when unflipped, and dark (row 2) with bottom row when flipped
            const visualRow = flipped ? tile.row : 2 - tile.row;
            const gridStyle = isVertical
              ? { gridColumn: visualRow + 1, gridRow: tile.col + 1 }
              : { gridColumn: tile.col + 1, gridRow: visualRow + 1 };

            const activeMove = moveToHere ?? moveFromHere;
            const clickable = Boolean(activeMove);
            const isPendingSelected = Boolean(
              pendingMove && activeMove && moveKey(pendingMove) === moveKey(activeMove),
            );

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
                className={`relative aspect-square rounded-lg p-[3px] sm:p-1 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ECC36B] ${
                  tile.isRosette
                    ? 'bg-[#E9DECA] shadow-[inset_0_0_0_2px_#B88B32,0_3px_8px_rgba(0,0,0,0.45)]'
                    : tile.isShared
                    ? 'bg-[#E6DAC4] shadow-[inset_0_0_0_1.5px_#493D33,0_3px_8px_rgba(0,0,0,0.45)]'
                    : 'bg-[#EDE4D3] shadow-[inset_0_0_0_1.5px_#5B4D40,0_3px_8px_rgba(0,0,0,0.45)]'
                } ${
                  clickable ? 'cursor-pointer hover:brightness-105 active:scale-[0.96]' : 'cursor-default'
                } ${
                  isPendingSelected
                    ? 'ring-[3px] ring-[#ECC36B] brightness-105'
                    : moveToHere?.isCapture
                    ? 'ring-2 sm:ring-[3px] ring-[#B83B2C]'
                    : moveToHere || isTargetHint || isHintSquare
                    ? 'ring-2 sm:ring-[3px] ring-[#D4A446]'
                    : moveFromHere
                    ? 'ring-2 ring-[#1E4D8C]/85'
                    : isLastTo
                    ? 'ring-2 ring-[#D4A446]/65'
                    : ''
                }`}
              >
                <TileInlaySVG motif={tile.motif} isShared={tile.isShared} />

                {/* Subtle last-move origin marker so opponent/AI moves are immediately legible */}
                {isLastFrom && (
                  <div
                    className="absolute inset-1.5 rounded-md border-2 border-dashed border-[#D4A446]/70 pointer-events-none"
                    aria-hidden="true"
                  />
                )}

                {isPreviewed && (
                  <div className="absolute inset-0 rounded-lg bg-[#D4A446]/35 pointer-events-none" />
                )}

                {isRecentEventHere && (lastEvent?.type === 'rosette' || lastEvent?.type === 'capture') && (
                  <div
                    key={lastEvent.timestamp}
                    className={`absolute inset-0 rounded-lg border-[3px] animate-rosette-ring pointer-events-none ${
                      lastEvent.type === 'capture' ? 'border-[#D45544]' : 'border-[#ECC36B]'
                    }`}
                  />
                )}

                {(moveToHere || isTargetHint) && !occupant && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <span
                      className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full border-2 border-[#14110F] animate-target-breathe shadow-sm ${
                        isHintSquare ? 'bg-[#ECC36B]' : 'bg-[#D4A446]/85'
                      }`}
                    />
                  </div>
                )}

                {moveToHere?.isCapture && (
                  <span className="absolute bottom-0.5 inset-x-0.5 z-20 rounded bg-[#B83B2C] text-[9px] sm:text-[10px] font-bold text-white leading-tight py-[1px] text-center pointer-events-none shadow">
                    Take
                  </span>
                )}

                {moveFromHere?.isBearOff && (
                  <span className="absolute bottom-0.5 inset-x-0.5 z-20 rounded bg-[#D4A446] text-[9px] sm:text-[10px] font-bold text-[#14110F] leading-tight py-[1px] text-center pointer-events-none shadow">
                    Exit
                  </span>
                )}

                {pathNum !== undefined && (
                  <span className="absolute top-0.5 left-0.5 z-10 w-4 h-4 sm:w-5 sm:h-5 rounded bg-[#14110F]/85 text-[#ECC36B] font-mono text-[9px] sm:text-[10px] font-semibold flex items-center justify-center pointer-events-none">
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
      </div>

      {renderTrayBar(bottomPlayer)}
    </div>
  );
};
