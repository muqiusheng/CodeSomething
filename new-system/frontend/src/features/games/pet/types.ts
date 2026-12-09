export type PetSpeciesId = 'bitcat' | 'rubberduck' | 'shellbot';

export type PetMoodAction =
  | 'idle'
  | 'happy'
  | 'coding'
  | 'coffee'
  | 'sleep'
  | 'bug'
  | 'shy';

export type DeskItemId =
  | 'mech-keyboard'
  | 'dual-monitor'
  | 'desk-plant'
  | 'pixel-sign'
  | 'coffee-mug'
  | 'desk-lamp';

export type AchievementId =
  | 'first-pet'
  | 'coffee-addict'
  | 'bug-hunter'
  | 'code-catcher'
  | 'desk-decorator'
  | 'focus-buddy'
  | 'level-up'
  | 'all-species';

export interface PetStats {
  hunger: number; // 0 - 100 饱食度（咖啡/零食）
  mood: number; // 0 - 100 心情值
  energy: number; // 0 - 100 专注电量
  xp: number; // 总经验/亲密度
}

export interface PetCounters {
  pets: number;
  coffees: number;
  snacks: number;
  naps: number;
  debugSessions: number;
  pomodoros: number;
  bugsCaught: number;
  catchBestScore: number;
  whackBestScore: number;
  speciesVisited: PetSpeciesId[];
}

export interface PetLogEntry {
  id: string;
  time: string;
  text: string;
  tone: 'primary' | 'secondary' | 'accent' | 'success' | 'warning';
}

export interface PetSaveState {
  version: number;
  revision: number;
  species: PetSpeciesId;
  customName: string;
  stats: PetStats;
  coins: number;
  ownedItems: DeskItemId[];
  equippedItems: DeskItemId[];
  achievements: AchievementId[];
  counters: PetCounters;
  logs: PetLogEntry[];
  lastSavedAt: number;
}

export interface PetSpeciesConfig {
  id: PetSpeciesId;
  name: string;
  codeName: string;
  tagline: string;
  trait: string;
  evolutionTitles: [string, string, string, string];
  lines: Record<PetMoodAction, string[]>;
}

export interface DeskItemConfig {
  id: DeskItemId;
  name: string;
  price: number;
  description: string;
  slotLabel: string;
}

export interface AchievementConfig {
  id: AchievementId;
  title: string;
  description: string;
  rewardCoins: number;
}

export interface CareActionConfig {
  id: 'coffee' | 'sausage' | 'cookie' | 'nap' | 'debug' | 'pet';
  label: string;
  shortDesc: string;
  coinCost: number;
  coinReward?: number;
  hungerDelta: number;
  moodDelta: number;
  energyDelta: number;
  xpGain: number;
  actionState: PetMoodAction;
}
