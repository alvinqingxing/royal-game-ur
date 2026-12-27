import React, { useEffect, useState } from 'react';
import { BarChart3, BookOpen, Dices, Landmark, ScrollText } from 'lucide-react';
import { setSoundEnabled } from './game/audio';
import {
  clearStats,
  loadCompletedTutorials,
  loadDifficulty,
  loadPreferences,
  loadSavedRules,
  loadSoundPref,
  loadStats,
  saveDifficulty,
  savePreferences,
  saveRules,
  saveSoundPref,
} from './game/storage';
import { AppTab, Difficulty, MobileBoardZoom, RulesConfig, StoredStats } from './game/types';
import { HistoryLoreView } from './components/HistoryLoreView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PlayView } from './components/PlayView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RulesView } from './components/RulesView';
import { StatsView } from './components/StatsView';
import { TutorialView } from './components/TutorialView';

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  pageTitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'play', label: 'Play', pageTitle: 'Play | Royal Game of Ur', icon: Dices },
  { id: 'learn', label: 'Tutorial', pageTitle: 'Tutorial | Royal Game of Ur', icon: BookOpen },
  { id: 'history', label: 'History', pageTitle: 'History & Lore | Royal Game of Ur', icon: Landmark },
  { id: 'rules', label: 'Rules', pageTitle: 'Rulesets | Royal Game of Ur', icon: ScrollText },
  { id: 'stats', label: 'Stats', pageTitle: 'Match Record | Royal Game of Ur', icon: BarChart3 },
];

function readInitialRoomParam(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('room');
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return cleaned.length >= 4 && cleaned.length <= 8 ? cleaned : null;
}

export default function App() {
  const [initialRoomCode] = useState<string | null>(() => readInitialRoomParam());
  const [activeTab, setActiveTab] = useState<AppTab>('play');
  const [rules, setRules] = useState<RulesConfig>(() => loadSavedRules());
  const [difficulty, setDifficulty] = useState<Difficulty>(() => loadDifficulty());
  const [soundEnabled, setSound] = useState<boolean>(() => loadSoundPref());
  const [stats, setStats] = useState<StoredStats>(() => loadStats());
  const [completedTutorials, setCompletedTutorials] = useState<string[]>(() => loadCompletedTutorials());
  const [restartSignal, setRestartSignal] = useState(0);
  const [mobileZoom, setMobileZoom] = useState<MobileBoardZoom>(() => loadPreferences().mobileBoardZoom);
  const [isMobileNarrow, setIsMobileNarrow] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const [canImmersiveFit, setCanImmersiveFit] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobileNarrow(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const handleToggleMobileZoom = () => {
    setMobileZoom((prev) => {
      const next: MobileBoardZoom = prev === 'fit' ? 'large' : 'fit';
      const currentPrefs = loadPreferences();
      savePreferences({ ...currentPrefs, mobileBoardZoom: next });
      return next;
    });
  };

  const hideMobileChrome =
    isMobileNarrow && activeTab === 'play' && mobileZoom === 'fit' && canImmersiveFit;

  useEffect(() => {
    setSoundEnabled(soundEnabled);
    saveSoundPref(soundEnabled);
  }, [soundEnabled]);

  // Keep document title unique and in sync with the active SPA view
  useEffect(() => {
    const match = NAV_ITEMS.find((i) => i.id === activeTab);
    document.title = match ? match.pageTitle : 'Royal Game of Ur';
  }, [activeTab]);

  const handleSelectRules = (next: RulesConfig) => {
    setRules(next);
    saveRules(next);
  };

  const handleChangeDifficulty = (next: Difficulty) => {
    setDifficulty(next);
    saveDifficulty(next);
  };

  const handleHeaderAction = () => {
    setActiveTab('play');
    setRestartSignal((n) => n + 1);
  };

  return (
    <div
      className={`min-h-dvh flex flex-col bg-[#14110F] text-[#F1EAE0] ${
        hideMobileChrome ? 'pb-0 pt-safe pb-safe' : 'pb-16 md:pb-6'
      }`}
    >
      <a
        href="#main-content"
        className="visually-hidden fixed top-2 left-2 z-50 px-3 py-2 rounded-lg bg-[#D4A446] text-[#14110F] text-xs font-semibold shadow-lg"
      >
        Skip to main content
      </a>

      {!hideMobileChrome && (
        <header className="sticky top-0 z-30 h-12 md:h-16 bg-[#14110F]/92 backdrop-blur-md border-b border-[#2A231E] pt-safe">
          <div className="h-full max-w-6xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-8">
            <button
              type="button"
              onClick={() => setActiveTab('play')}
              className="font-display text-base md:text-lg font-bold tracking-wide text-[#F1EAE0] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Royal Game of Ur
            </button>

            <nav className="hidden md:flex items-center gap-7 text-sm font-medium" aria-label="Primary">
              {NAV_ITEMS.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setActiveTab(item.id)}
                    className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active ? 'text-[#ECC36B]' : 'text-[#B4A796] hover:text-[#F1EAE0]'
                    }`}
                  >
                    {item.label}
                    {active && (
                      <span className="absolute left-0 right-0 -bottom-[2px] h-[2px] bg-[#D4A446] rounded-full" />
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-2.5 shrink-0">
              <PWAInstallButton compact showMobileFallback={isMobileNarrow} />
              <button
                type="button"
                onClick={handleHeaderAction}
                className="hidden md:inline-flex items-center justify-center px-4 py-2 min-h-[38px] rounded-lg bg-[#D4A446] text-[#14110F] text-xs font-semibold hover:bg-[#ECC36B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                New Game
              </button>
            </div>
          </div>
        </header>
      )}

      <main id="main-content" className="flex-1">
        {/* Keep PlayView mounted across tab switches so mid-game state & online sockets stay alive */}
        <div className={activeTab === 'play' ? '' : 'hidden'} hidden={activeTab !== 'play'}>
          <PlayView
            rules={rules}
            difficulty={difficulty}
            onChangeDifficulty={handleChangeDifficulty}
            soundEnabled={soundEnabled}
            onToggleSound={() => setSound((s) => !s)}
            onOpenRules={() => setActiveTab('rules')}
            onOpenTutorial={() => setActiveTab('learn')}
            onMatchRecorded={setStats}
            restartSignal={restartSignal}
            initialRoomCode={initialRoomCode}
            isActiveTab={activeTab === 'play'}
            mobileZoom={mobileZoom}
            onToggleMobileZoom={handleToggleMobileZoom}
            onCanImmersiveFitChange={setCanImmersiveFit}
          />
        </div>

        {activeTab === 'learn' && (
          <TutorialView
            completedIds={completedTutorials}
            onUpdateCompleted={setCompletedTutorials}
            onStartPlaying={() => setActiveTab('play')}
          />
        )}

        {activeTab === 'history' && (
          <HistoryLoreView onStartPlaying={() => setActiveTab('play')} />
        )}

        {activeTab === 'rules' && (
          <RulesView
            selectedRules={rules}
            onSelectRules={handleSelectRules}
            onStartWithRules={() => setActiveTab('play')}
          />
        )}

        {activeTab === 'stats' && (
          <StatsView stats={stats} onResetStats={() => setStats(clearStats())} />
        )}
      </main>

      {!hideMobileChrome && (
        <footer className="mt-8 border-t border-[#2A231E] py-4 text-center text-xs text-[#9C9080]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            Built by{' '}
            <a
              href="https://alvinlim.dev"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#ECC36B] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ECC36B] rounded"
            >
              alvinlim.dev
            </a>
          </div>
        </footer>
      )}

      {/* Mobile bottom thumb-zone tab navigation: hidden in mobile Fit Screen play view */}
      {!hideMobileChrome && (
        <nav
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 pb-safe bg-[#14110F]/95 backdrop-blur-md border-t border-[#2D2520] grid grid-cols-5"
          aria-label="Mobile"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors cursor-pointer ${
                  active ? 'text-[#ECC36B]' : 'text-[#9C9080] active:text-[#F1EAE0]'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                <span className="text-[10px] font-medium leading-none">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      <OfflineIndicator />
    </div>
  );
}
