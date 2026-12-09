import type {PaletteId} from '../../../theme/palettes';
import type {
  EndlessStats,
  LevelProgressRecord,
  LocalMotionOverride,
  LocalThemeOverride,
} from './types.ts';

const PROGRESS_KEY = 'cs-game-pipes-progress';
const ENDLESS_KEY = 'cs-game-pipes-endless';
const MOTION_KEY = 'cs-game-pipes-motion';
const THEME_KEY = 'cs-game-pipes-theme';
const PALETTE_KEY = 'cs-game-pipes-palette';

export type ProgressMap = Record<string, LevelProgressRecord>;

const unsavedValues = new Map<string, string>();

function safeGet(key: string): string | null {
  const unsaved = unsavedValues.get(key);
  if (unsaved !== undefined) return unsaved;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
    unsavedValues.delete(key);
  } catch {
    unsavedValues.set(key, value);
  }
}

function isSavedCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function loadProgress(): ProgressMap {
  const raw = safeGet(PROGRESS_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const entries = Object.entries(parsed as Record<string, Partial<LevelProgressRecord> | null>);
    return Object.fromEntries(entries.filter(([, record]) =>
      record && (record.stars === 1 || record.stars === 2 || record.stars === 3) &&
      isSavedCount(record.bestMoves) && isSavedCount(record.bestSeconds) &&
      typeof record.completedAt === 'string',
    )) as ProgressMap;
  } catch {
    return {};
  }
}

export function saveLevelRecord(
  levelId: string,
  stars: 1 | 2 | 3,
  moves: number,
  seconds: number,
): ProgressMap {
  const map = loadProgress();
  const prev = map[levelId];
  const next: LevelProgressRecord = {
    stars: prev ? (Math.max(prev.stars, stars) as 1 | 2 | 3) : stars,
    bestMoves: prev ? Math.min(prev.bestMoves, moves) : moves,
    bestSeconds: prev ? Math.min(prev.bestSeconds, seconds) : seconds,
    completedAt: new Date().toISOString(),
  };
  const updated = {...map, [levelId]: next};
  safeSet(PROGRESS_KEY, JSON.stringify(updated));
  return updated;
}

export function loadEndlessStats(): EndlessStats {
  const fallback: EndlessStats = {
    totalCleared: 0,
    currentStreak: 0,
    bestStreak: 0,
    dailyClearedDates: [],
  };
  const raw = safeGet(ENDLESS_KEY);
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<EndlessStats>;
    return {
      totalCleared: isSavedCount(parsed.totalCleared) ? parsed.totalCleared : 0,
      currentStreak: isSavedCount(parsed.currentStreak) ? parsed.currentStreak : 0,
      bestStreak: isSavedCount(parsed.bestStreak) ? parsed.bestStreak : 0,
      dailyClearedDates: Array.isArray(parsed.dailyClearedDates)
        ? parsed.dailyClearedDates.filter((d): d is string => typeof d === 'string').slice(-60)
        : [],
    };
  } catch {
    return fallback;
  }
}

export function recordEndlessClear(dailyDateKey?: string): EndlessStats {
  const prev = loadEndlessStats();
  const nextStreak = prev.currentStreak + 1;
  const dailyClearedDates =
    dailyDateKey && !prev.dailyClearedDates.includes(dailyDateKey)
      ? [...prev.dailyClearedDates, dailyDateKey].slice(-60)
      : prev.dailyClearedDates;

  const updated: EndlessStats = {
    totalCleared: prev.totalCleared + 1,
    currentStreak: nextStreak,
    bestStreak: Math.max(prev.bestStreak, nextStreak),
    dailyClearedDates,
  };
  safeSet(ENDLESS_KEY, JSON.stringify(updated));
  return updated;
}

export function resetEndlessStreak(): EndlessStats {
  const prev = loadEndlessStats();
  if (prev.currentStreak === 0) return prev;
  const updated: EndlessStats = {...prev, currentStreak: 0};
  safeSet(ENDLESS_KEY, JSON.stringify(updated));
  return updated;
}

/**
 * Local motion override stored strictly under `cs-game-pipes-motion`.
 * Site-level `cs-motion` and `html[data-motion]` are read-only and never mutated.
 */
export function loadLocalMotionOverride(): LocalMotionOverride {
  return safeGet(MOTION_KEY) === 'reduce' ? 'reduce' : 'inherit';
}

export function saveLocalMotionOverride(mode: LocalMotionOverride): void {
  safeSet(MOTION_KEY, mode);
}

/** Read-only check of site motion preference (DOM attribute or stored `cs-motion`). */
export function readSiteReducedMotion(): boolean {
  if (typeof document !== 'undefined' && document.documentElement.dataset.motion === 'reduce') {
    return true;
  }
  return safeGet('cs-motion') === 'reduce';
}

export function loadLocalThemeOverride(): LocalThemeOverride {
  const val = safeGet(THEME_KEY);
  return val === 'light' || val === 'dark' ? val : 'inherit';
}

export function saveLocalThemeOverride(value: LocalThemeOverride): void {
  safeSet(THEME_KEY, value);
}

export function loadLocalPaletteOverride(validIds: readonly PaletteId[]): 'inherit' | PaletteId {
  const val = safeGet(PALETTE_KEY);
  if (val && validIds.includes(val as PaletteId)) {
    return val as PaletteId;
  }
  return 'inherit';
}

export function saveLocalPaletteOverride(value: 'inherit' | PaletteId): void {
  safeSet(PALETTE_KEY, value);
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
