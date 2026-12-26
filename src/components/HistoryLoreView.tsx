import React, { useState } from 'react';
import { ArrowRight, Dices } from 'lucide-react';
import { ANCIENT_BIRDS, ANCIENT_OMENS, BOARD_MATERIALS, HISTORY_TIMELINE, TOMBS_INDEX } from '../game/lore';
import { playDiceRollSound } from '../game/audio';

interface HistoryLoreViewProps {
  onStartPlaying: () => void;
}

export const HistoryLoreView: React.FC<HistoryLoreViewProps> = ({ onStartPlaying }) => {
  const [selectedEraId, setSelectedEraId] = useState(HISTORY_TIMELINE[0].id);
  const [selectedMaterialId, setSelectedMaterialId] = useState(BOARD_MATERIALS[1].id);
  const [selectedOmenIdx, setSelectedOmenIdx] = useState<number | null>(null);
  const [rollingOmen, setRollingOmen] = useState(false);

  const activeEra = HISTORY_TIMELINE.find((e) => e.id === selectedEraId) ?? HISTORY_TIMELINE[0];
  const activeMaterial = BOARD_MATERIALS.find((m) => m.id === selectedMaterialId) ?? BOARD_MATERIALS[0];

  const handleCastOmen = () => {
    playDiceRollSound();
    setRollingOmen(true);
    window.setTimeout(() => {
      const idx = Math.floor(Math.random() * ANCIENT_OMENS.length);
      setSelectedOmenIdx(idx);
      setRollingOmen(false);
    }, 360);
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-10">
      {/* Hero Exhibition Intro */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-4">
          <p className="text-xs font-medium text-[#ECC36B]">Archaeology &amp; Ancient Lore</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F1EAE0] leading-tight text-balance">
            4,600 Years of the Game of Twenty Squares
          </h1>
          <p className="text-sm sm:text-[15px] text-[#C9BEAB] leading-relaxed">
            Long before chess or backgammon existed, Sumerian nobles, soldiers, and priests raced inlaid counters across twenty squares of shell and lapis lazuli. Explore how Sir Leonard Woolley uncovered the boards in Iraq—and how a single clay tablet preserved their rules and omens.
          </p>
          <div className="pt-1 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onStartPlaying}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#D4A446] text-[#14110F] text-sm font-semibold hover:bg-[#ECC36B] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Play the Game</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="text-xs text-[#9C9080]">c. 2600 BCE · Southern Mesopotamia</span>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl overflow-hidden bg-[#1A1613] border border-[#312A24] min-h-[240px]">
          <img
            src="/images/ur-excavation-archive.webp"
            alt="1920s archaeological excavation trench in front of the Great Ziggurat of Ur"
            width={1200}
            height={896}
            fetchPriority="high"
            decoding="async"
            className="w-full h-full object-cover"
          />
        </div>
      </section>

      {/* Interactive Timeline */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#F1EAE0]">
            Discovery Timeline
          </h2>
          <p className="text-xs sm:text-sm text-[#9C9080] mt-1">
            Select any period to trace the game from Sumerian royal tombs to the British Museum.
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 -mx-3 px-3 sm:mx-0 sm:px-0">
          {HISTORY_TIMELINE.map((era) => {
            const active = era.id === activeEra.id;
            return (
              <button
                key={era.id}
                type="button"
                onClick={() => setSelectedEraId(era.id)}
                className={`min-h-[42px] px-4 py-2 rounded-xl text-left transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                  active
                    ? 'bg-[#D4A446] text-[#14110F] border-[#D4A446] font-semibold'
                    : 'bg-[#1A1613] text-[#C9BEAB] border-[#312A24] hover:border-[#5C4F43] hover:text-[#F1EAE0]'
                }`}
              >
                <span className="font-mono text-xs">{era.year}</span>
              </button>
            );
          })}
        </div>

        <div className="rounded-2xl bg-[#1A1613] border border-[#312A24] p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          <div className="md:col-span-8 space-y-2.5">
            <p className="text-xs text-[#ECC36B] font-medium">
              {activeEra.year} · {activeEra.location} · {activeEra.artifactTag}
            </p>
            <h3 className="font-display text-xl sm:text-2xl font-semibold text-[#F1EAE0]">
              {activeEra.title}
            </h3>
            <p className="text-sm text-[#EDE4D3] font-medium leading-relaxed">{activeEra.summary}</p>
            <p className="text-sm text-[#B4A796] leading-relaxed">{activeEra.detail}</p>
          </div>

          <div className="md:col-span-4 rounded-xl overflow-hidden border border-[#312A24] aspect-[4/3] bg-[#14110F]">
            <img
              src={
                activeEra.id === 'babylon-tablet' || activeEra.id === 'finkel-decipher'
                  ? '/images/ur-cuneiform-tablet.webp'
                  : activeEra.id === 'early-dynastic'
                  ? '/images/ur-artifact.webp'
                  : activeEra.id === 'ancient-spread'
                  ? '/images/ur-tetrahedral-dice.webp'
                  : '/images/ur-excavation-archive.webp'
              }
              alt={activeEra.title}
              width={1200}
              height={896}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Interactive Material Inspector */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#F1EAE0]">
            Materials of BM 120834
          </h2>
          <p className="text-xs sm:text-sm text-[#9C9080] mt-1">
            Tap any swatch to see how Bronze Age trade networks built a single game board.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            {BOARD_MATERIALS.map((mat) => {
              const active = mat.id === activeMaterial.id;
              return (
                <button
                  key={mat.id}
                  type="button"
                  onClick={() => setSelectedMaterialId(mat.id)}
                  className={`rounded-xl p-4 border text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                    active
                      ? 'bg-[#241E1A] border-[#D4A446]'
                      : 'bg-[#1A1613] border-[#312A24] hover:border-[#52463B]'
                  }`}
                >
                  <span
                    className="w-8 h-8 rounded-lg border border-white/15 block shadow-inner"
                    style={{ backgroundColor: mat.swatch }}
                    aria-hidden="true"
                  />
                  <div>
                    <div className="text-sm font-semibold text-[#F1EAE0]">{mat.name}</div>
                    <div className="text-[11px] text-[#9C9080] mt-0.5">{mat.origin}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-[#1A1613] border border-[#312A24] p-5 sm:p-6 flex flex-col justify-center space-y-2.5">
            <div className="flex items-center gap-3">
              <span
                className="w-5 h-5 rounded border border-white/20 shrink-0"
                style={{ backgroundColor: activeMaterial.swatch }}
                aria-hidden="true"
              />
              <span className="text-xs text-[#ECC36B] font-medium">
                {activeMaterial.origin} · {activeMaterial.role}
              </span>
            </div>
            <h3 className="font-display text-xl font-semibold text-[#F1EAE0]">
              {activeMaterial.name}
            </h3>
            <p className="text-sm text-[#C9BEAB] leading-relaxed">{activeMaterial.note}</p>
          </div>
        </div>
      </section>

      {/* Tomb Contexts & Bird Pieces */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 space-y-4">
          <h2 className="font-display text-xl font-semibold text-[#F1EAE0]">
            Excavated Graves at Ur
          </h2>
          <div className="divide-y divide-[#2B241E] rounded-2xl bg-[#1A1613] border border-[#312A24] px-5">
            {TOMBS_INDEX.map((tomb) => (
              <div key={tomb.id} className="py-4 space-y-1">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono text-xs font-semibold text-[#ECC36B]">{tomb.id}</span>
                  <h3 className="text-sm font-semibold text-[#F1EAE0]">{tomb.title}</h3>
                </div>
                <p className="text-xs text-[#B4A796] leading-relaxed">{tomb.detail}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 space-y-4">
          <h2 className="font-display text-xl font-semibold text-[#F1EAE0]">
            The Five Bird Pieces of Babylon
          </h2>
          <div className="divide-y divide-[#2B241E] rounded-2xl bg-[#1A1613] border border-[#312A24] px-5">
            {ANCIENT_BIRDS.map((bird) => (
              <div key={bird.name} className="py-3.5 flex items-start justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-[#F1EAE0]">
                    {bird.name} <span className="font-normal italic text-xs text-[#9C9080]">({bird.sumerian})</span>
                  </div>
                  <p className="text-xs text-[#B4A796] mt-0.5 leading-relaxed">{bird.meaning}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Fortune & Omen Tablet Reader */}
      <section className="rounded-2xl bg-[#1A1613] border border-[#3B322A] p-5 sm:p-7 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        <div className="md:col-span-5 rounded-xl overflow-hidden border border-[#312A24] aspect-[4/3] bg-[#14110F]">
          <img
            src="/images/ur-cuneiform-tablet.webp"
            alt="Babylonian clay cuneiform tablet inscribed with script and omen grid"
            width={1200}
            height={896}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="md:col-span-7 space-y-4">
          <div>
            <p className="text-xs text-[#ECC36B] font-medium">BM 33333B · Copied 177 BCE</p>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#F1EAE0] mt-1">
              When the Game Told Your Fortune
            </h2>
            <p className="text-sm text-[#B4A796] mt-1.5 leading-relaxed">
              The Babylonian scribe Itti-Marduk-balāṭu paired the board with zodiac signs and everyday omens predicting prosperity, fine beer, meat, or caution along the road. Cast the astragal fate-dice to read a sample omen.
            </p>
          </div>

          <button
            type="button"
            onClick={handleCastOmen}
            disabled={rollingOmen}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#D4A446] text-[#14110F] text-sm font-semibold hover:bg-[#ECC36B] transition-colors cursor-pointer disabled:opacity-60"
          >
            <Dices className={`w-4 h-4 ${rollingOmen ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{rollingOmen ? 'Consulting Tablet...' : 'Cast an Omen'}</span>
          </button>

          {selectedOmenIdx !== null && (
            <div className="pt-3 border-t border-[#2E2721] space-y-1 animate-sheet-up">
              <p className="text-xs text-[#ECC36B] font-medium">
                {ANCIENT_OMENS[selectedOmenIdx].rollPrompt} · {ANCIENT_OMENS[selectedOmenIdx].outcome}
              </p>
              <p className="text-sm text-[#F1EAE0] italic leading-relaxed">
                “{ANCIENT_OMENS[selectedOmenIdx].interpretation}”
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
