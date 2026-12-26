import React from 'react';
import { Check, Play } from 'lucide-react';
import { getRollProbabilities, PRESET_LIST } from '../game/rulesets';
import { RulesConfig } from '../game/types';

interface RulesViewProps {
  selectedRules: RulesConfig;
  onSelectRules: (rules: RulesConfig) => void;
  onStartWithRules: () => void;
}

function findMatchingPreset(candidate: RulesConfig): RulesConfig | null {
  return (
    PRESET_LIST.find(
      (p) =>
        p.piecesPerPlayer === candidate.piecesPerPlayer &&
        p.diceCount === candidate.diceCount &&
        p.zeroCountsAsFour === candidate.zeroCountsAsFour &&
        p.exactExitRequired === candidate.exactExitRequired &&
        p.rosetteExtraTurn === candidate.rosetteExtraTurn &&
        p.rosetteSafeFromCapture === candidate.rosetteSafeFromCapture,
    ) ?? null
  );
}

export const RulesView: React.FC<RulesViewProps> = ({
  selectedRules,
  onSelectRules,
  onStartWithRules,
}) => {
  const probabilities = getRollProbabilities(selectedRules);
  const maxProb = Math.max(...probabilities.map((p) => p.probability));

  const updateCustom = (patch: Partial<RulesConfig>) => {
    const candidate: RulesConfig = {
      ...selectedRules,
      ...patch,
      id: 'custom',
      name: 'Custom Ruleset',
      shortName: 'Custom',
      eraLabel: 'Custom Setup',
      scholarLabel: 'Player Configured',
    };
    const matched = findMatchingPreset(candidate);
    onSelectRules(matched ?? candidate);
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-8">
      {/* Intro & Play button */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#ECC36B]">Historical Reconstructions</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F1EAE0] mt-1 text-balance">
            Select Your Ruleset
          </h1>
          <p className="text-sm text-[#B4A796] mt-1.5 max-w-2xl leading-relaxed">
            Archaeologists unearthed the boards around 2600 BCE in Ur, but the original full rulebook was lost. Choose one of four well-known scholarly reconstructions—played on the canonical 14-square Babylonian track—or fine-tune any rule below.
          </p>
        </div>

        <button
          type="button"
          onClick={onStartWithRules}
          className="self-start sm:self-auto inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#D4A446] text-[#14110F] text-sm font-semibold hover:bg-[#ECC36B] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Play className="w-4 h-4" aria-hidden="true" />
          <span>Play {selectedRules.shortName}</span>
        </button>
      </div>

      {/* Preset selector cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {PRESET_LIST.map((preset) => {
          const active = selectedRules.id === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectRules(preset)}
              className={`text-left rounded-2xl p-5 border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                active
                  ? 'bg-[#241E1A] border-[#D4A446]'
                  : 'bg-[#1A1613] border-[#312A24] hover:border-[#52463B]'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#9C9080]">
                      {preset.eraLabel} · {preset.scholarLabel}
                    </p>
                    <h2 className="font-display text-lg font-semibold text-[#F1EAE0] mt-0.5">
                      {preset.name}
                    </h2>
                  </div>
                  {active && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#ECC36B] shrink-0">
                      <Check className="w-4 h-4" aria-hidden="true" />
                      <span>Active</span>
                    </span>
                  )}
                </div>
                <p className="text-sm text-[#C9BEAB] mt-2 leading-relaxed">{preset.summary}</p>
                <p className="text-xs text-[#9C9080] mt-2 leading-relaxed">{preset.historicalNote}</p>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 border-t border-[#2E2721] text-xs font-mono text-[#D6CBB9]">
                <span>{preset.piecesPerPlayer} pieces</span>
                <span aria-hidden="true" className="text-[#5C5147]">·</span>
                <span>{preset.diceCount} dice</span>
                <span aria-hidden="true" className="text-[#5C5147]">·</span>
                <span>{preset.zeroCountsAsFour ? '0 counts as 4' : '0 skips'}</span>
                <span aria-hidden="true" className="text-[#5C5147]">·</span>
                <span>{preset.exactExitRequired ? 'Exact exit' : 'Flexible exit'}</span>
                <span aria-hidden="true" className="text-[#5C5147]">·</span>
                <span>{preset.rosetteExtraTurn ? 'Bonus roll' : 'Safety only'}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Fine-grained custom toggles + exact binomial dice probability chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 rounded-2xl bg-[#1A1613] border border-[#312A24] p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#F1EAE0]">
              Customize Individual Rules
            </h2>
            {selectedRules.id === 'custom' && (
              <span className="text-xs font-medium text-[#ECC36B]">Custom active</span>
            )}
          </div>

          {/* Pieces count */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#2B241E]">
            <div>
              <div className="text-sm font-medium text-[#F1EAE0]">Pieces per player</div>
              <div className="text-xs text-[#9C9080]">Fewer pieces create faster, lighter matches.</div>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#14110F] border border-[#312A24] self-start sm:self-auto">
              {[5, 6, 7].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => updateCustom({ piecesPerPlayer: n })}
                  className={`min-w-[44px] min-h-[36px] rounded-md font-mono text-xs font-semibold transition-colors cursor-pointer ${
                    selectedRules.piecesPerPlayer === n
                      ? 'bg-[#D4A446] text-[#14110F]'
                      : 'text-[#B4A796] hover:text-[#F1EAE0]'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          {/* Dice count */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#2B241E]">
            <div>
              <div className="text-sm font-medium text-[#F1EAE0]">Tetrahedral dice thrown</div>
              <div className="text-xs text-[#9C9080]">Standard Finkel uses 4; Bell and Masters use 3.</div>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#14110F] border border-[#312A24] self-start sm:self-auto">
              {[3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => updateCustom({ diceCount: n })}
                  className={`min-w-[48px] min-h-[36px] rounded-md font-mono text-xs font-semibold transition-colors cursor-pointer ${
                    selectedRules.diceCount === n
                      ? 'bg-[#D4A446] text-[#14110F]'
                      : 'text-[#B4A796] hover:text-[#F1EAE0]'
                  }`}
                >
                  {n} dice
                </button>
              ))}
            </div>
          </div>

          {/* Boolean toggles */}
          {[
            {
              key: 'zeroCountsAsFour' as const,
              title: 'Zero counts as 4',
              desc: 'When all tips come up blank, advance 4 squares instead of forfeiting your turn.',
              value: selectedRules.zeroCountsAsFour,
            },
            {
              key: 'exactExitRequired' as const,
              title: 'Exact roll to bear off',
              desc: 'Require the exact number past square 14 to exit a piece off the board.',
              value: selectedRules.exactExitRequired,
            },
            {
              key: 'rosetteExtraTurn' as const,
              title: 'Rosettes grant an extra roll',
              desc: 'Landing on any of the 5 flower tiles immediately awards another turn.',
              value: selectedRules.rosetteExtraTurn,
            },
            {
              key: 'rosetteSafeFromCapture' as const,
              title: 'Central rosette is safe',
              desc: 'Opponent pieces cannot capture or displace a piece resting on square 8.',
              value: selectedRules.rosetteSafeFromCapture,
            },
          ].map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-4 pb-4 border-b border-[#2B241E] last:border-b-0 last:pb-0"
            >
              <div>
                <div className="text-sm font-medium text-[#F1EAE0]">{item.title}</div>
                <div className="text-xs text-[#9C9080] mt-0.5 leading-snug">{item.desc}</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={item.value}
                aria-label={item.title}
                onClick={() => updateCustom({ [item.key]: !item.value })}
                className={`relative shrink-0 w-12 h-7 rounded-full transition-colors cursor-pointer ${
                  item.value ? 'bg-[#D4A446]' : 'bg-[#362E27]'
                }`}
              >
                <span
                  className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-[#14110F] transition-transform ${
                    item.value ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          ))}
        </div>

        {/* Exact dice probability chart */}
        <div className="lg:col-span-5 rounded-2xl bg-[#1A1613] border border-[#312A24] p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#F1EAE0]">Dice Probabilities</h2>
            <p className="text-xs text-[#9C9080] mt-1">
              Exact distribution for {selectedRules.diceCount} binary pyramid dice
              {selectedRules.zeroCountsAsFour ? ' with 0 promoted to 4.' : '.'}
            </p>
          </div>

          <div className="space-y-3 pt-1">
            {probabilities.map((p) => {
              const pct = (p.probability * 100).toFixed(1);
              return (
                <div key={p.value} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="text-[#F1EAE0] font-semibold">
                      Roll {p.value}
                      {p.value === 0 ? ' (skip)' : ''}
                    </span>
                    <span className="text-[#B4A796]">
                      {p.ways}/{p.total} · {pct}%
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#2A231E] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#3470BA] transition-all duration-300"
                      style={{ width: `${(p.probability / maxProb) * 100}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Historical context & craftsmanship gallery */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
        <figure className="rounded-2xl overflow-hidden bg-[#1A1613] border border-[#312A24] flex flex-col">
          <div className="aspect-[4/3] w-full overflow-hidden bg-[#221D19]">
            <img
              src="/images/ur-artifact.webp"
              alt="Mesopotamian inlaid shell and lapis lazuli board game aesthetic inspired by Ur excavations"
              width={1200}
              height={896}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
            />
          </div>
          <figcaption className="p-4 space-y-1">
            <h3 className="font-display text-base font-semibold text-[#F1EAE0]">
              Royal Cemetery Craftsmanship
            </h3>
            <p className="text-xs text-[#B4A796] leading-relaxed">
              The surviving boards excavated by Sir Leonard Woolley in southern Iraq (c. 2600 BCE) were inlaid with white shell, deep blue lapis lazuli, and red limestone set into bitumen—the exact palette used across this app.
            </p>
          </figcaption>
        </figure>

        <figure className="rounded-2xl overflow-hidden bg-[#1A1613] border border-[#312A24] flex flex-col">
          <div className="aspect-[4/3] w-full overflow-hidden bg-[#221D19]">
            <img
              src="/images/ur-tetrahedral-dice.webp"
              alt="Four tetrahedral four-sided pyramidal bone dice marked with inlaid dots"
              width={1200}
              height={896}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
            />
          </div>
          <figcaption className="p-4 space-y-1">
            <h3 className="font-display text-base font-semibold text-[#F1EAE0]">
              Four-Sided Pyramidal Dice
            </h3>
            <p className="text-xs text-[#B4A796] leading-relaxed">
              Unlike modern six-sided cubes, players threw tetrahedral pyramids with two marked corners. Each die acts like a fair coin flip, making a roll of 2 the most frequent outcome and 4 the rarest.
            </p>
          </figcaption>
        </figure>
      </div>
    </div>
  );
};
