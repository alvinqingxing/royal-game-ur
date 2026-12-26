import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Lightbulb, Play } from 'lucide-react';
import { playBearOffSound, playCaptureSound, playMoveSound, playRosetteSound } from '../game/audio';
import { applyMoveToPieces, getLegalMoves } from '../game/engine';
import { RULESET_PRESETS } from '../game/rulesets';
import { markTutorialComplete } from '../game/storage';
import { TUTORIAL_STEPS } from '../game/tutorials';
import { MobileBoardZoom, MoveOption } from '../game/types';
import { UrBoard } from './UrBoard';

interface TutorialViewProps {
  completedIds: string[];
  onUpdateCompleted: (ids: string[]) => void;
  onStartPlaying: () => void;
}

export const TutorialView: React.FC<TutorialViewProps> = ({
  completedIds,
  onUpdateCompleted,
  onStartPlaying,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [completedMove, setCompletedMove] = useState(
    () => TUTORIAL_STEPS[0].requiredAction === 'info',
  );
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [mobileZoom, setMobileZoom] = useState<MobileBoardZoom>('fit');
  const [orientation, setOrientation] = useState<'auto' | 'horizontal' | 'vertical'>('auto');
  const [livePieces, setLivePieces] = useState(() => ({
    light: [...TUTORIAL_STEPS[0].pieces.light],
    dark: [...TUTORIAL_STEPS[0].pieces.dark],
  }));

  const step = TUTORIAL_STEPS[stepIdx];

  const loadStep = (index: number) => {
    const next = TUTORIAL_STEPS[index];
    setStepIdx(index);
    setLivePieces({ light: [...next.pieces.light], dark: [...next.pieces.dark] });
    setCompletedMove(next.requiredAction === 'info');
    setShowHint(false);
    setFeedback(null);
  };

  const legalMoves = useMemo(() => {
    if (completedMove || step.requiredAction !== 'move' || step.roll <= 0) return [];
    const all = getLegalMoves(livePieces, 'light', step.roll, RULESET_PRESETS.finkel);
    const targeted = all.filter(
      (m) =>
        (step.targetToStep === undefined || m.toStep === step.targetToStep) &&
        (step.targetFromStep === undefined || m.fromStep === step.targetFromStep),
    );
    return targeted.length > 0 ? targeted : all;
  }, [completedMove, step, livePieces]);

  const handleSelectMove = (move: MoveOption) => {
    if (completedMove) return;
    const nextPieces = applyMoveToPieces(livePieces, 'light', move);
    setLivePieces(nextPieces);
    setCompletedMove(true);
    setFeedback(step.successMessage);

    if (move.isCapture) playCaptureSound();
    else if (move.isRosette) playRosetteSound();
    else if (move.isBearOff) playBearOffSound();
    else playMoveSound();

    const updated = markTutorialComplete(step.id);
    onUpdateCompleted(updated);
  };

  const handleNext = () => {
    // Only mark info steps complete on advance; interactive move lessons are marked when performed
    if (step.requiredAction === 'info' || completedMove) {
      const updated = markTutorialComplete(step.id);
      onUpdateCompleted(updated);
    }
    if (stepIdx < TUTORIAL_STEPS.length - 1) {
      loadStep(stepIdx + 1);
    } else {
      onStartPlaying();
    }
  };

  const isLastStep = stepIdx === TUTORIAL_STEPS.length - 1;
  const doneCount = TUTORIAL_STEPS.filter((s) => completedIds.includes(s.id)).length;

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6">
      {/* Header & lesson progress */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
        <div>
          <p className="text-xs text-[#ECC36B] font-medium">
            Interactive Tutorial · {doneCount} of {TUTORIAL_STEPS.length} completed
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F1EAE0] mt-1 text-balance">
            {step.lessonNumber}. {step.title}
          </h1>
          <p className="text-xs sm:text-sm text-[#B4A796] mt-0.5">{step.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={onStartPlaying}
          className="self-start sm:self-auto inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-[#2A231E] border border-[#3B322A] text-xs font-semibold text-[#F1EAE0] hover:border-[#D4A446] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Play className="w-3.5 h-3.5 text-[#D4A446]" aria-hidden="true" />
          <span>Skip to Match</span>
        </button>
      </div>

      {/* Lesson stepper tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-5 -mx-3 px-3 sm:mx-0 sm:px-0">
        {TUTORIAL_STEPS.map((s, idx) => {
          const isCurrent = idx === stepIdx;
          const isDone = completedIds.includes(s.id);
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => loadStep(idx)}
              className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isCurrent
                  ? 'bg-[#D4A446] text-[#14110F] font-semibold'
                  : isDone
                  ? 'bg-[#1E4D8C]/40 text-[#EDE4D3] border border-[#3470BA]/50 hover:bg-[#1E4D8C]/60'
                  : 'bg-[#1A1613] text-[#B4A796] border border-[#312A24] hover:text-[#F1EAE0]'
              }`}
            >
              {isDone && !isCurrent && <Check className="w-3.5 h-3.5 text-[#ECC36B]" aria-hidden="true" />}
              <span className="font-mono">{s.lessonNumber}</span>
              <span className="hidden sm:inline">{s.title.split(' ').slice(0, 2).join(' ')}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-start">
        {/* Live teaching board */}
        <div className="lg:col-span-8">
          <UrBoard
            pieces={livePieces}
            piecesPerPlayer={7}
            currentPlayer="light"
            legalMoves={legalMoves}
            interactive={!completedMove && step.requiredAction === 'move'}
            onSelectMove={handleSelectMove}
            showPathFor={step.showPathFor ?? null}
            highlightTargetStep={!completedMove ? (step.targetToStep ?? null) : null}
            orientationOverride={orientation}
            onToggleOrientation={() =>
              setOrientation((cur) => (cur === 'horizontal' ? 'vertical' : 'horizontal'))
            }
            mobileZoom={mobileZoom}
            onToggleMobileZoom={() => setMobileZoom((z) => (z === 'fit' ? 'large' : 'fit'))}
          />
        </div>

        {/* Instruction card */}
        <aside className="lg:col-span-4 flex flex-col gap-4">
          <div className="rounded-2xl bg-[#1E1916] border border-[#3B322A] p-5 space-y-4">
            {step.roll > 0 && (
              <div className="flex items-center justify-between text-xs pb-3 border-b border-[#312A24]">
                <span className="text-[#B4A796]">Practice roll</span>
                <span className="font-mono tabular-nums text-lg font-semibold text-[#ECC36B]">
                  {step.roll}
                </span>
              </div>
            )}

            <p className="text-sm sm:text-[15px] font-medium text-[#F1EAE0] leading-relaxed">
              {completedMove && feedback ? feedback : step.instruction}
            </p>

            <p className="text-xs sm:text-sm text-[#B4A796] leading-relaxed">{step.detail}</p>

            {completedMove && step.requiredAction === 'move' && (
              <div className="flex items-center gap-2 text-xs font-semibold text-[#ECC36B] pt-1">
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Lesson objective completed</span>
              </div>
            )}

            {!completedMove && step.requiredAction === 'move' && (
              <button
                type="button"
                onClick={() => setShowHint((h) => !h)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C9BEAB] hover:text-[#ECC36B] cursor-pointer"
              >
                <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showHint ? step.hint : 'Need a hint?'}</span>
              </button>
            )}

            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="button"
                disabled={stepIdx === 0}
                onClick={() => loadStep(stepIdx - 1)}
                className="min-h-[44px] px-4 rounded-xl bg-[#2A231E] text-[#EDE4D3] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#362D26] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#D4A446] text-[#14110F] text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#ECC36B] transition-colors cursor-pointer"
              >
                <span>
                  {isLastStep
                    ? 'Start Playing'
                    : !completedMove && step.requiredAction === 'move'
                    ? 'Skip Lesson'
                    : 'Next Lesson'}
                </span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => loadStep(stepIdx)}
            className="text-xs text-[#9C9080] hover:text-[#EDE4D3] self-start cursor-pointer"
          >
            Reset this lesson board
          </button>
        </aside>
      </div>
    </div>
  );
};
