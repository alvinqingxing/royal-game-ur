import { RULESET_PRESETS } from './rulesets';
import {
  Difficulty,
  GameplayPreferences,
  GameState,
  MatchRecord,
  PlayerId,
  PlayMode,
  RulesConfig,
  StoredStats,
} from './types';

const STATS_KEY = 'ur_stats_v1';
const RULES_KEY = 'ur_rules_v1';
const DIFFICULTY_KEY = 'ur_difficulty_v1';
const SOUND_KEY = 'ur_sound_v1';
const TUTORIAL_KEY = 'ur_tutorial_done_v1';
const PREFS_KEY = 'ur_prefs_v1';
const ACTIVE_GAME_KEY = 'ur_active_game_v1';

function emptyStats(): StoredStats {
  return {
    wins: 0,
    losses: 0,
    onlineWins: 0,
    onlineLosses: 0,
    totalCaptures: 0,
    totalRosettes: 0,
    currentStreak: 0,
    bestStreak: 0,
    byRuleset: {},
    byDifficulty: {
      novice: { wins: 0, losses: 0 },
      strategist: { wins: 0, losses: 0 },
      master: { wins: 0, losses: 0 },
    },
    recentMatches: [],
  };
}

export function loadStats(): StoredStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return emptyStats();
    const parsed = JSON.parse(raw) as Partial<StoredStats>;
    return {
      ...emptyStats(),
      ...parsed,
      onlineWins: typeof parsed.onlineWins === 'number' ? parsed.onlineWins : 0,
      onlineLosses: typeof parsed.onlineLosses === 'number' ? parsed.onlineLosses : 0,
      byDifficulty: {
        novice: parsed.byDifficulty?.novice ?? { wins: 0, losses: 0 },
        strategist: parsed.byDifficulty?.strategist ?? { wins: 0, losses: 0 },
        master: parsed.byDifficulty?.master ?? { wins: 0, losses: 0 },
      },
      recentMatches: Array.isArray(parsed.recentMatches) ? parsed.recentMatches : [],
    };
  } catch {
    return emptyStats();
  }
}

export function saveMatchResult(params: {
  mode?: 'ai' | 'online';
  rules: RulesConfig;
  difficulty: Difficulty | 'online';
  winner: PlayerId;
  humanSeat?: PlayerId;
  opponentName?: string;
  turns: number;
  playerCaptures: number;
  aiCaptures: number;
  playerRosettes: number;
}): StoredStats {
  const stats = loadStats();
  const mode = params.mode ?? 'ai';
  const humanSeat = params.humanSeat ?? 'light';
  const won = params.winner === humanSeat;

  if (mode === 'online') {
    if (won) stats.onlineWins += 1;
    else stats.onlineLosses += 1;
  } else {
    if (won) {
      stats.wins += 1;
      stats.currentStreak += 1;
      stats.bestStreak = Math.max(stats.bestStreak, stats.currentStreak);
    } else {
      stats.losses += 1;
      stats.currentStreak = 0;
    }

    if (params.difficulty !== 'online') {
      if (won) stats.byDifficulty[params.difficulty].wins += 1;
      else stats.byDifficulty[params.difficulty].losses += 1;
    }
  }

  stats.totalCaptures += params.playerCaptures;
  stats.totalRosettes += params.playerRosettes;

  const rKey = params.rules.id;
  if (!stats.byRuleset[rKey]) stats.byRuleset[rKey] = { wins: 0, losses: 0 };
  if (won) stats.byRuleset[rKey].wins += 1;
  else stats.byRuleset[rKey].losses += 1;

  const record: MatchRecord = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    dateISO: new Date().toISOString(),
    mode,
    rulesetId: params.rules.id,
    rulesetName: params.rules.shortName,
    difficulty: params.difficulty,
    opponentName: params.opponentName,
    winner: params.winner,
    won,
    turns: params.turns,
    playerCaptures: params.playerCaptures,
    aiCaptures: params.aiCaptures,
  };
  stats.recentMatches = [record, ...stats.recentMatches].slice(0, 20);

  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
  return stats;
}

export function clearStats(): StoredStats {
  const blank = emptyStats();
  try {
    localStorage.removeItem(STATS_KEY);
  } catch {
    // ignore
  }
  return blank;
}

export function loadSavedRules(): RulesConfig {
  try {
    const raw = localStorage.getItem(RULES_KEY);
    if (!raw) return RULESET_PRESETS.finkel;
    const parsed = JSON.parse(raw) as RulesConfig;
    if (parsed && typeof parsed.piecesPerPlayer === 'number' && typeof parsed.diceCount === 'number') {
      return parsed;
    }
  } catch {
    // ignore
  }
  return RULESET_PRESETS.finkel;
}

export function saveRules(rules: RulesConfig): void {
  try {
    localStorage.setItem(RULES_KEY, JSON.stringify(rules));
  } catch {
    // ignore
  }
}

export function loadDifficulty(): Difficulty {
  try {
    const raw = localStorage.getItem(DIFFICULTY_KEY);
    if (raw === 'novice' || raw === 'strategist' || raw === 'master') return raw;
  } catch {
    // ignore
  }
  return 'strategist';
}

export function saveDifficulty(diff: Difficulty): void {
  try {
    localStorage.setItem(DIFFICULTY_KEY, diff);
  } catch {
    // ignore
  }
}

export function loadSoundPref(): boolean {
  try {
    const raw = localStorage.getItem(SOUND_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function saveSoundPref(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_KEY, String(enabled));
  } catch {
    // ignore
  }
}

export function loadCompletedTutorials(): string[] {
  try {
    const raw = localStorage.getItem(TUTORIAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function markTutorialComplete(id: string): string[] {
  const set = new Set(loadCompletedTutorials());
  set.add(id);
  const next = Array.from(set);
  try {
    localStorage.setItem(TUTORIAL_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

function defaultPreferences(): GameplayPreferences {
  return {
    humanSide: 'light',
    firstPlayer: 'human',
    autoPlaySingleMove: false,
    tapToConfirm: false,
    mobileBoardZoom: 'fit',
  };
}

export function loadPreferences(): GameplayPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return defaultPreferences();
    const parsed = JSON.parse(raw) as Partial<GameplayPreferences>;
    return {
      humanSide: parsed.humanSide === 'dark' ? 'dark' : 'light',
      firstPlayer:
        parsed.firstPlayer === 'opponent' || parsed.firstPlayer === 'random' ? parsed.firstPlayer : 'human',
      autoPlaySingleMove: Boolean(parsed.autoPlaySingleMove),
      tapToConfirm: Boolean(parsed.tapToConfirm),
      mobileBoardZoom: parsed.mobileBoardZoom === 'large' ? 'large' : 'fit',
    };
  } catch {
    return defaultPreferences();
  }
}

export function savePreferences(prefs: GameplayPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export interface PersistedMatch {
  mode: Exclude<PlayMode, 'online'>;
  game: GameState;
  p1Name: string;
  p2Name: string;
  savedAt: number;
}

export function saveActiveMatch(data: PersistedMatch): void {
  try {
    // Don't persist transient animation/rolling phases
    const safePhase = data.game.phase === 'ROLLING' || data.game.phase === 'ANIMATING' ? 'READY_TO_ROLL' : data.game.phase;
    const payload: PersistedMatch = {
      ...data,
      game: {
        ...data.game,
        phase: safePhase,
        legalMoves: safePhase === 'SELECT_MOVE' ? data.game.legalMoves : [],
      },
      savedAt: Date.now(),
    };
    localStorage.setItem(ACTIVE_GAME_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota
  }
}

export function loadActiveMatch(expectedRules: RulesConfig): PersistedMatch | null {
  try {
    const raw = localStorage.getItem(ACTIVE_GAME_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedMatch;
    if (!parsed || !parsed.game || !parsed.game.pieces || !parsed.game.rules) return null;
    if (parsed.game.phase === 'GAME_OVER') return null;
    if (parsed.game.rules.piecesPerPlayer !== expectedRules.piecesPerPlayer) return null;
    if (parsed.game.rules.id !== expectedRules.id) return null;
    // Expire saved matches older than 7 days
    if (Date.now() - parsed.savedAt > 7 * 24 * 60 * 60 * 1000) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearActiveMatch(): void {
  try {
    localStorage.removeItem(ACTIVE_GAME_KEY);
  } catch {
    // ignore
  }
}
