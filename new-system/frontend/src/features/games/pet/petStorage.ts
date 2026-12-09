import type {PaletteId} from '../../../theme/palettes';
import type {
  AchievementId,
  DeskItemId,
  PetLogEntry,
  PetSaveState,
  PetSpeciesId,
} from './types';

export const PET_SAVE_STORAGE_KEY = 'cs-game-pet-state';
export const PET_MOTION_STORAGE_KEY = 'cs-game-pet-motion';
export const PET_THEME_STORAGE_KEY = 'cs-game-pet-theme';
export const PET_PALETTE_STORAGE_KEY = 'cs-game-pet-palette';

export type LocalThemeOverride = 'inherit' | 'light' | 'dark';
export type LocalPaletteOverride = 'inherit' | PaletteId;
export type LocalMotionOverride = 'inherit' | 'reduce';

const VALID_SPECIES: readonly PetSpeciesId[] = ['bitcat', 'rubberduck', 'shellbot'];
const VALID_ITEMS: readonly DeskItemId[] = [
  'mech-keyboard',
  'dual-monitor',
  'desk-plant',
  'pixel-sign',
  'coffee-mug',
  'desk-lamp',
];
const VALID_ACHIEVEMENTS: readonly AchievementId[] = [
  'first-pet',
  'coffee-addict',
  'bug-hunter',
  'code-catcher',
  'desk-decorator',
  'focus-buddy',
  'level-up',
  'all-species',
];

export function clampStat(value: number, min = 0, max = 100): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function savedNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.floor(value))
    : fallback;
}

export function formatClockNow(now = Date.now()): string {
  const d = new Date(now);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function createDefaultPetState(now = Date.now(), revision = 1): PetSaveState {
  return {
    version: 1,
    revision,
    species: 'bitcat',
    customName: '代码猫 BitCat',
    stats: {
      hunger: 78,
      mood: 84,
      energy: 82,
      xp: 20,
    },
    coins: 36,
    ownedItems: ['coffee-mug'],
    equippedItems: ['coffee-mug'],
    achievements: [],
    counters: {
      pets: 0,
      coffees: 0,
      snacks: 0,
      naps: 0,
      debugSessions: 0,
      pomodoros: 0,
      bugsCaught: 0,
      catchBestScore: 0,
      whackBestScore: 0,
      speciesVisited: ['bitcat'],
    },
    logs: [
      {
        id: 'welcome',
        time: formatClockNow(now),
        text: '代码猫 BitCat 搬进了你的终端工位，顺手带了一只马克杯。',
        tone: 'primary',
      },
    ],
    lastSavedAt: now,
  };
}

export interface DriftResult {
  state: PetSaveState;
  offlineNotice: string | null;
  changed: boolean;
}

/**
 * 温和离线补算：根据 lastSavedAt 与当前时间差进行轻度衰减与小憩回电，
 * 最低兜底不低于 28/32，绝不会让宠物一回来就“饿死”。
 */
export function applyOfflineDrift(state: PetSaveState, now = Date.now()): DriftResult {
  const lastSavedAt =
    typeof state.lastSavedAt === 'number' && Number.isFinite(state.lastSavedAt)
      ? state.lastSavedAt
      : now;
  const elapsedHours = Math.max(0, (now - lastSavedAt) / (1000 * 60 * 60));

  if (elapsedHours < 0.5) {
    return {state, offlineNotice: null, changed: false};
  }

  const decaySteps = Math.min(8, Math.floor(elapsedHours * 1.5));
  if (decaySteps <= 0) {
    return {state, offlineNotice: null, changed: false};
  }

  const hunger = Math.max(Math.min(state.stats.hunger, 28), state.stats.hunger - decaySteps * 3);
  const mood = Math.max(Math.min(state.stats.mood, 32), state.stats.mood - decaySteps * 2);
  const energy = Math.min(100, state.stats.energy + decaySteps * 2);
  const hoursLabel =
    elapsedHours < 1 ? '半个多小时' : `${Math.min(99, Math.round(elapsedHours))} 小时`;

  return {
    state: {
      ...state,
      stats: {
        ...state.stats,
        hunger,
        mood,
        energy,
      },
      lastSavedAt: now,
    },
    offlineNotice: `你离开工位 ${hoursLabel}，小家伙乖乖待机休息了（已触发离线温和保护）。`,
    changed: true,
  };
}

export function parsePetStateRaw(raw: string | null, now = Date.now()): PetSaveState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PetSaveState>;
    const fallback = createDefaultPetState(now);

    const species: PetSpeciesId =
      parsed.species && VALID_SPECIES.includes(parsed.species) ? parsed.species : fallback.species;

    const ownedItems = Array.isArray(parsed.ownedItems)
      ? parsed.ownedItems.filter((item): item is DeskItemId =>
          VALID_ITEMS.includes(item as DeskItemId),
        )
      : fallback.ownedItems;

    const equippedItems = Array.isArray(parsed.equippedItems)
      ? parsed.equippedItems.filter(
          (item): item is DeskItemId =>
            VALID_ITEMS.includes(item as DeskItemId) && ownedItems.includes(item as DeskItemId),
        )
      : ownedItems;

    const achievements = Array.isArray(parsed.achievements)
      ? parsed.achievements.filter((id): id is AchievementId =>
          VALID_ACHIEVEMENTS.includes(id as AchievementId),
        )
      : [];

    const visitedRaw = Array.isArray(parsed.counters?.speciesVisited)
      ? parsed.counters.speciesVisited.filter((s): s is PetSpeciesId =>
          VALID_SPECIES.includes(s as PetSpeciesId),
        )
      : [species];
    if (!visitedRaw.includes(species)) visitedRaw.push(species);

    const rawStats = parsed.stats ?? fallback.stats;
    const hunger = clampStat(Number(rawStats.hunger ?? fallback.stats.hunger));
    const mood = clampStat(Number(rawStats.mood ?? fallback.stats.mood));
    const energy = clampStat(Number(rawStats.energy ?? fallback.stats.energy));
    const xp = savedNumber(rawStats.xp, fallback.stats.xp);

    const lastSavedAt =
      typeof parsed.lastSavedAt === 'number' && Number.isFinite(parsed.lastSavedAt)
        ? parsed.lastSavedAt
        : now;

    const revision =
      typeof parsed.revision === 'number' && Number.isFinite(parsed.revision) && parsed.revision >= 0
        ? Math.floor(parsed.revision)
        : 1;

    const logs: PetLogEntry[] = Array.isArray(parsed.logs)
      ? parsed.logs
          .filter(
            (entry): entry is PetLogEntry =>
              !!entry && typeof entry.id === 'string' && typeof entry.text === 'string' &&
              typeof entry.time === 'string' &&
              ['primary', 'secondary', 'accent', 'success', 'warning'].includes(entry.tone),
          )
          .slice(0, 12)
      : fallback.logs;

    return {
      version: 1,
      revision,
      species,
      customName:
        typeof parsed.customName === 'string' && parsed.customName.trim()
          ? parsed.customName.trim().slice(0, 20)
          : fallback.customName,
      stats: {hunger, mood, energy, xp},
      coins: savedNumber(parsed.coins, fallback.coins),
      ownedItems: Array.from(new Set(ownedItems)),
      equippedItems: Array.from(new Set(equippedItems)),
      achievements: Array.from(new Set(achievements)),
      counters: {
        pets: savedNumber(parsed.counters?.pets),
        coffees: savedNumber(parsed.counters?.coffees),
        snacks: savedNumber(parsed.counters?.snacks),
        naps: savedNumber(parsed.counters?.naps),
        debugSessions: savedNumber(parsed.counters?.debugSessions),
        pomodoros: savedNumber(parsed.counters?.pomodoros),
        bugsCaught: savedNumber(parsed.counters?.bugsCaught),
        catchBestScore: savedNumber(parsed.counters?.catchBestScore),
        whackBestScore: savedNumber(parsed.counters?.whackBestScore),
        speciesVisited: Array.from(new Set(visitedRaw)),
      },
      logs,
      lastSavedAt,
    };
  } catch {
    return null;
  }
}

export interface LoadedPetResult {
  state: PetSaveState;
  offlineNotice: string | null;
}

export function loadPetState(now = Date.now()): LoadedPetResult {
  try {
    const parsed = parsePetStateRaw(window.localStorage.getItem(PET_SAVE_STORAGE_KEY), now);
    if (!parsed) {
      return {state: createDefaultPetState(now), offlineNotice: null};
    }
    const drifted = applyOfflineDrift(parsed, now);
    return {
      state: drifted.state,
      offlineNotice: drifted.offlineNotice,
    };
  } catch {
    return {state: createDefaultPetState(now), offlineNotice: null};
  }
}

export interface SavePetResult {
  saved: boolean;
  newerExternalState?: PetSaveState;
}

/**
 * 写入前核对 revision，避免多标签页心跳覆盖其他标签页的新购买或重置。
 * 若 force=true（如用户显式点击重置），则以 max(stored.revision, state.revision) + 1 写入。
 */
export function savePetState(
  state: PetSaveState,
  options: {force?: boolean} = {},
): SavePetResult {
  try {
    const existing = parsePetStateRaw(window.localStorage.getItem(PET_SAVE_STORAGE_KEY));
    if (!options.force && existing && existing.revision > state.revision) {
      return {saved: false, newerExternalState: existing};
    }

    const nextRevision = options.force
      ? Math.max(state.revision, (existing?.revision ?? 0) + 1)
      : state.revision;

    const payload: PetSaveState = {
      ...state,
      revision: nextRevision,
      lastSavedAt: Date.now(),
    };
    window.localStorage.setItem(PET_SAVE_STORAGE_KEY, JSON.stringify(payload));
    return {saved: true};
  } catch {
    return {saved: false};
  }
}

export function readSiteReducedMotion(): boolean {
  try {
    if (document.documentElement.dataset.motion === 'reduce') return true;
    return window.localStorage.getItem('cs-motion') === 'reduce';
  } catch {
    return document.documentElement.dataset.motion === 'reduce';
  }
}

export function readLocalMotionOverride(): LocalMotionOverride {
  try {
    return window.localStorage.getItem(PET_MOTION_STORAGE_KEY) === 'reduce' ? 'reduce' : 'inherit';
  } catch {
    return 'inherit';
  }
}

export function saveLocalMotionOverride(mode: LocalMotionOverride): void {
  try {
    if (mode === 'inherit') {
      window.localStorage.removeItem(PET_MOTION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(PET_MOTION_STORAGE_KEY, mode);
    }
  } catch {
    // ignore
  }
}

export function readLocalThemeOverride(): LocalThemeOverride {
  try {
    const value = window.localStorage.getItem(PET_THEME_STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : 'inherit';
  } catch {
    return 'inherit';
  }
}

export function saveLocalThemeOverride(value: LocalThemeOverride): void {
  try {
    if (value === 'inherit') {
      window.localStorage.removeItem(PET_THEME_STORAGE_KEY);
    } else {
      window.localStorage.setItem(PET_THEME_STORAGE_KEY, value);
    }
  } catch {
    // ignore
  }
}

export function readLocalPaletteOverride(validIds: readonly string[]): LocalPaletteOverride {
  try {
    const value = window.localStorage.getItem(PET_PALETTE_STORAGE_KEY);
    if (value && validIds.includes(value)) {
      return value as PaletteId;
    }
  } catch {
    // ignore
  }
  return 'inherit';
}

export function saveLocalPaletteOverride(value: LocalPaletteOverride): void {
  try {
    if (value === 'inherit') {
      window.localStorage.removeItem(PET_PALETTE_STORAGE_KEY);
    } else {
      window.localStorage.setItem(PET_PALETTE_STORAGE_KEY, value);
    }
  } catch {
    // ignore
  }
}
