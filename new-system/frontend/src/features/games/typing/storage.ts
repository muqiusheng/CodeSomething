import type {DifficultyId, HighScoreMap, PackHighScore, TypingSettings, WordPackId} from './types';

// Strictly isolated localStorage keys with `cs-game-typing-*` prefix.
const SETTINGS_KEY = 'cs-game-typing-settings';
const RECORDS_KEY = 'cs-game-typing-records';
const MOTION_KEY = 'cs-game-typing-motion';

const VALID_PACKS: readonly WordPackId[] = ['mixed', 'java', 'sql', 'http'];
const VALID_DIFFICULTIES: readonly DifficultyId[] = ['chill', 'oncall', 'redteam'];

export const DEFAULT_SETTINGS: TypingSettings = {
  pack: 'mixed',
  difficulty: 'oncall',
  muted: false,
  volume: 0.65,
};

function savedCount(value: unknown, minimum = 0): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(minimum, Math.floor(value))
    : minimum;
}

export function loadSettings(): TypingSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<TypingSettings>;
    const pack = VALID_PACKS.includes(parsed.pack as WordPackId)
      ? (parsed.pack as WordPackId)
      : DEFAULT_SETTINGS.pack;
    const difficulty = VALID_DIFFICULTIES.includes(parsed.difficulty as DifficultyId)
      ? (parsed.difficulty as DifficultyId)
      : DEFAULT_SETTINGS.difficulty;
    const muted = typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_SETTINGS.muted;
    const volume =
      typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.max(0, Math.min(1, parsed.volume))
        : DEFAULT_SETTINGS.volume;
    return {pack, difficulty, muted, volume};
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: TypingSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / privacy mode failures.
  }
}

export function loadHighScores(): HighScoreMap {
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<PackHighScore>>;
    const result: HighScoreMap = {};
    for (const pack of VALID_PACKS) {
      const rec = parsed[pack];
      if (rec && typeof rec.bestScore === 'number' && Number.isFinite(rec.bestScore)) {
        result[pack] = {
          bestScore: savedCount(rec.bestScore),
          bestWave: savedCount(rec.bestWave, 1),
          bestWpm: savedCount(rec.bestWpm),
          bestCombo: savedCount(rec.bestCombo),
          updatedAt: savedCount(rec.updatedAt),
        };
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function savePackHighScore(
  currentMap: HighScoreMap,
  pack: WordPackId,
  candidate: {score: number; wave: number; wpm: number; maxCombo: number},
): {nextMap: HighScoreMap; isNewRecord: boolean} {
  const prev = currentMap[pack];
  const isNewRecord = candidate.score > 0 && candidate.score > (prev?.bestScore ?? 0);
  const merged: PackHighScore = {
    bestScore: Math.max(prev?.bestScore ?? 0, candidate.score),
    bestWave: Math.max(prev?.bestWave ?? 1, candidate.wave),
    bestWpm: Math.max(prev?.bestWpm ?? 0, candidate.wpm),
    bestCombo: Math.max(prev?.bestCombo ?? 0, candidate.maxCombo),
    updatedAt: Date.now(),
  };
  const nextMap: HighScoreMap = {...currentMap, [pack]: merged};
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(nextMap));
  } catch {
    // Ignore storage failures.
  }
  return {nextMap, isNewRecord};
}

/** Read-only access to the site's `cs-motion` setting without ever overwriting it. */
export function readSiteMotionPreference(): string {
  try {
    return localStorage.getItem('cs-motion') || 'system';
  } catch {
    return 'system';
  }
}

/** Game-scoped motion override persisted under `cs-game-typing-motion`. */
export function loadGameMotionOverride(): 'reduce' | 'normal' | null {
  try {
    const val = localStorage.getItem(MOTION_KEY);
    if (val === 'reduce' || val === 'normal') return val;
    return null;
  } catch {
    return null;
  }
}

export function saveGameMotionOverride(mode: 'reduce' | 'normal'): void {
  try {
    localStorage.setItem(MOTION_KEY, mode);
  } catch {
    // Ignore storage failures.
  }
}
