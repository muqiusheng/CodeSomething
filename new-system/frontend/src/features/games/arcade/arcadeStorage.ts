import {useEffect, useState} from 'react';
import {PALETTES, type PaletteId, type ResolvedTheme} from '../../../theme/theme';

export const ARCADE_STORAGE_KEYS = {
  sweeperBest: 'cs-game-arcade-sweeper-best',
  coder2048Best: 'cs-game-arcade-2048-best',
  coder2048MaxTile: 'cs-game-arcade-2048-max-tile',
  breakoutBest: 'cs-game-arcade-breakout-best',
  activeGame: 'cs-game-arcade-active-game',
  themeOverride: 'cs-game-arcade-theme',
  paletteOverride: 'cs-game-arcade-palette',
  motionOverride: 'cs-game-arcade-motion',
} as const;

export type ArcadeGameId = 'sweeper' | 'coder2048' | 'breakout';
export type SweeperDifficulty = 'intern' | 'oncall' | 'deploy';
export type SweeperBestTimes = Partial<Record<SweeperDifficulty, number>>;

export type ArcadeThemeOverride = 'inherit' | ResolvedTheme;
export type ArcadePaletteOverride = 'inherit' | PaletteId;
export type ArcadeMotionOverride = 'inherit' | 'reduce';

const VALID_PALETTE_IDS = new Set<string>(PALETTES.map(item => item.id));

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private mode restrictions.
  }
}

function safeRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage restrictions.
  }
}

export function readNumberRecord(key: string): number {
  const raw = safeGet(key);
  if (!raw) return 0;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function saveBestNumber(key: string, candidate: number): number {
  const prev = readNumberRecord(key);
  if (candidate > prev) {
    safeSet(key, String(Math.floor(candidate)));
    return Math.floor(candidate);
  }
  return prev;
}

export function readSweeperBestTimes(): SweeperBestTimes {
  const raw = safeGet(ARCADE_STORAGE_KEYS.sweeperBest);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const result: SweeperBestTimes = {};
    for (const diff of ['intern', 'oncall', 'deploy'] as const) {
      const value = parsed[diff];
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
        result[diff] = Math.floor(value);
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function saveSweeperBestTime(diff: SweeperDifficulty, seconds: number): SweeperBestTimes {
  const current = readSweeperBestTimes();
  const prev = current[diff];
  const rounded = Math.max(1, Math.floor(seconds));
  if (prev === undefined || rounded < prev) {
    const next: SweeperBestTimes = {...current, [diff]: rounded};
    safeSet(ARCADE_STORAGE_KEYS.sweeperBest, JSON.stringify(next));
    return next;
  }
  return current;
}

export function readActiveGame(): ArcadeGameId {
  const raw = safeGet(ARCADE_STORAGE_KEYS.activeGame);
  if (raw === 'sweeper' || raw === 'coder2048' || raw === 'breakout') {
    return raw;
  }
  return 'sweeper';
}

export function saveActiveGame(id: ArcadeGameId): void {
  safeSet(ARCADE_STORAGE_KEYS.activeGame, id);
}

export function readArcadeThemeOverride(): ArcadeThemeOverride {
  const raw = safeGet(ARCADE_STORAGE_KEYS.themeOverride);
  return raw === 'light' || raw === 'dark' ? raw : 'inherit';
}

export function saveArcadeThemeOverride(value: ArcadeThemeOverride): void {
  if (value === 'inherit') {
    safeRemove(ARCADE_STORAGE_KEYS.themeOverride);
  } else {
    safeSet(ARCADE_STORAGE_KEYS.themeOverride, value);
  }
}

export function readArcadePaletteOverride(): ArcadePaletteOverride {
  const raw = safeGet(ARCADE_STORAGE_KEYS.paletteOverride);
  return raw && VALID_PALETTE_IDS.has(raw) ? (raw as PaletteId) : 'inherit';
}

export function saveArcadePaletteOverride(value: ArcadePaletteOverride): void {
  if (value === 'inherit') {
    safeRemove(ARCADE_STORAGE_KEYS.paletteOverride);
  } else {
    safeSet(ARCADE_STORAGE_KEYS.paletteOverride, value);
  }
}

export function readArcadeMotionOverride(): ArcadeMotionOverride {
  const raw = safeGet(ARCADE_STORAGE_KEYS.motionOverride);
  return raw === 'reduce' ? 'reduce' : 'inherit';
}

export function saveArcadeMotionOverride(value: ArcadeMotionOverride): void {
  if (value === 'inherit') {
    safeRemove(ARCADE_STORAGE_KEYS.motionOverride);
  } else {
    safeSet(ARCADE_STORAGE_KEYS.motionOverride, value);
  }
}

export function clearArcadeRecords(): void {
  safeRemove(ARCADE_STORAGE_KEYS.sweeperBest);
  safeRemove(ARCADE_STORAGE_KEYS.coder2048Best);
  safeRemove(ARCADE_STORAGE_KEYS.coder2048MaxTile);
  safeRemove(ARCADE_STORAGE_KEYS.breakoutBest);
}

export function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function readExternalReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaReduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const rootReduce = document.documentElement.dataset.motion === 'reduce';
  const storedSiteMotion = safeGet('cs-motion') === 'reduce';
  return mediaReduce || rootReduce || storedSiteMotion;
}

/**
 * Observes OS `prefers-reduced-motion` and site-level `html[data-motion]` / `cs-motion`
 * in strict read-only mode without ever mutating global attributes or site storage keys.
 */
export function useExternalReducedMotion(): boolean {
  const [externalReduced, setExternalReduced] = useState<boolean>(readExternalReducedMotion);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setExternalReduced(readExternalReducedMotion());

    media.addEventListener('change', update);
    window.addEventListener('storage', update);
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-motion'],
    });
    update();

    return () => {
      media.removeEventListener('change', update);
      window.removeEventListener('storage', update);
      observer.disconnect();
    };
  }, []);

  return externalReduced;
}

/**
 * Returns true if keyboard event target is a native interactive control or dialog
 * where global game shortcuts must yield to native browser / accessibility behavior.
 */
export function isInteractiveKeyTarget(target: EventTarget | null, gameSurface?: HTMLElement | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (gameSurface && target === gameSurface) return false;
  if (target.isContentEditable) return true;
  if (
    target.closest(
      'button, a, input, textarea, select, summary, [role="dialog"], [role="menuitem"], [role="radio"], [contenteditable="true"]',
    )
  ) {
    return true;
  }
  return false;
}
