export type TowerType = 'waf' | 'cdn' | 'nginx' | 'breaker';

export type EnemyType = 'crawler404' | 'ddosFlood' | 'slowQuery' | 'memLeakBoss';

export type TargetPriority = 'first' | 'strong' | 'close';

export type GameStatus = 'idle' | 'playing' | 'paused' | 'victory' | 'defeat';

export interface GridCoord {
  col: number;
  row: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface TowerLevelStats {
  damage: number;
  range: number; // in grid tiles
  fireRate: number; // attacks per second
  upgradeCost: number; // cost to upgrade FROM this level to next (0 at max level)
  splashRadius?: number; // in grid tiles (nginx)
  slowFactor?: number; // multiplier 0..1 (cdn, e.g. 0.55 means 45% slow)
  slowDuration?: number; // seconds
  armorBreakBonus?: number; // extra damage multiplier on target (breaker)
  armorBreakDuration?: number; // seconds
  shieldMultiplier?: number; // bonus multiplier vs Boss shield (breaker)
}

export interface TowerDefinition {
  type: TowerType;
  name: string;
  shortName: string;
  roleTag: string;
  description: string;
  cost: number;
  maxLevel: number;
  colorToken: 'primary' | 'info' | 'secondary' | 'accent';
  levels: readonly TowerLevelStats[];
}

export interface EnemyDefinition {
  type: EnemyType;
  name: string;
  code: string;
  description: string;
  maxHp: number;
  shield: number;
  speed: number; // tiles per second
  bounty: number;
  score: number;
  coreDamage: number;
  radius: number; // relative to tile size
  isBoss?: boolean;
}

export interface WaveSpawnGroup {
  enemyType: EnemyType;
  count: number;
  interval: number; // seconds between spawns
  delayBefore?: number; // seconds before group starts
}

export interface WaveDefinition {
  wave: number;
  title: string;
  summary: string;
  tags: readonly string[];
  clearBonus: number;
  groups: readonly WaveSpawnGroup[];
}

export interface TowerInstance {
  id: number;
  type: TowerType;
  col: number;
  row: number;
  level: number; // 1..3
  cooldown: number;
  angle: number;
  priority: TargetPriority;
  totalInvested: number;
  kills: number;
  damageDealt: number;
  pulseTimer: number; // visual firing feedback
}

export interface EnemyInstance {
  id: number;
  type: EnemyType;
  x: number; // grid coordinate space (0..GRID_COLS)
  y: number; // grid coordinate space (0..GRID_ROWS)
  waypointIndex: number;
  distanceTraveled: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  baseSpeed: number;
  slowFactor: number;
  slowTimer: number;
  armorBreakBonus: number;
  armorBreakTimer: number;
  hitFlashTimer: number;
  bounty: number;
  score: number;
  coreDamage: number;
  radius: number;
  isBoss: boolean;
}

export interface ProjectileInstance {
  id: number;
  towerType: TowerType;
  x: number;
  y: number;
  targetId: number;
  targetX: number;
  targetY: number;
  speed: number;
  damage: number;
  splashRadius: number;
  armorBreakBonus: number;
  armorBreakDuration: number;
  shieldMultiplier: number;
  sourceTowerId: number;
}

export interface BeamEffect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  colorRole: 'primary' | 'info' | 'secondary' | 'accent';
  life: number;
  maxLife: number;
  width: number;
}

export interface RingEffect {
  x: number;
  y: number;
  maxRadius: number;
  colorRole: 'primary' | 'info' | 'secondary' | 'accent' | 'danger';
  life: number;
  maxLife: number;
}

export interface ParticleEffect {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  colorRole: 'primary' | 'info' | 'secondary' | 'accent' | 'danger' | 'warning';
  life: number;
  maxLife: number;
}

export interface FloatingTextEffect {
  x: number;
  y: number;
  text: string;
  colorRole: 'primary' | 'success' | 'warning' | 'danger' | 'accent';
  life: number;
  maxLife: number;
}

export interface SelectedTowerInfo {
  id: number;
  type: TowerType;
  col: number;
  row: number;
  level: number;
  maxLevel: number;
  priority: TargetPriority;
  kills: number;
  damageDealt: number;
  damage: number;
  range: number;
  fireRate: number;
  upgradeCost: number | null;
  nextStats: TowerLevelStats | null;
  sellRefund: number;
}

export interface GameHudSnapshot {
  status: GameStatus;
  hp: number;
  maxHp: number;
  compute: number;
  wave: number; // 0 before wave 1 starts, 1..10
  totalWaves: number;
  waveActive: boolean;
  remainingInWave: number;
  score: number;
  bestScore: number;
  bestWave: number;
  isNewBest: boolean;
  kills: number;
  leaked: number;
  towerCount: number;
  speed: 1 | 2;
  selectedCell: GridCoord | null;
  selectedTower: SelectedTowerInfo | null;
  armedTowerType: TowerType | null;
  nextWaveInfo: WaveDefinition | null;
  currentWaveInfo: WaveDefinition | null;
  statusBanner: string;
}

export interface CanvasThemePalette {
  isDark: boolean;
  canvas: string;
  surface: string;
  surfaceMuted: string;
  surfaceElevated: string;
  text: string;
  textSecondary: string;
  muted: string;
  border: string;
  borderStrong: string;
  primary: string;
  primarySoft: string;
  primaryInk: string;
  onPrimary: string;
  secondary: string;
  secondarySoft: string;
  secondaryInk: string;
  accent: string;
  accentSoft: string;
  accentInk: string;
  info: string;
  infoSoft: string;
  infoInk: string;
  success: string;
  warning: string;
  danger: string;
  codeBg: string;
  codeText: string;
  fontMono: string;
  fontSans: string;
}
