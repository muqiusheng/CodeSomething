export type WordPackId = 'mixed' | 'java' | 'sql' | 'http';

export type DifficultyId = 'chill' | 'oncall' | 'redteam';

export type PacketKind = 'normal' | 'flash' | 'boss';

export type GamePhase = 'ready' | 'playing' | 'paused' | 'gameover';

export type ColorRole = 'primary' | 'secondary' | 'accent' | 'danger';

export interface WordEntry {
  word: string;
  hint: string;
  tag: 'JAVA' | 'SQL' | 'HTTP' | 'SPRING';
}

export interface WordPackMeta {
  id: WordPackId;
  label: string;
  subtitle: string;
  samples: string[];
}

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  badge: string;
  description: string;
  maxIntegrity: number;
  baseSpeed: number; // % of arena height per second
  speedRampPerWave: number;
  spawnIntervalMs: number;
  minSpawnIntervalMs: number;
  maxConcurrent: number;
  scoreMultiplier: number;
  flashChance: number;
  bossWaveStart: number;
  bossChance: number;
}

export interface EnemyPacket {
  id: string;
  kind: PacketKind;
  stages: string[];
  hints: string[];
  stageIndex: number;
  typedIndex: number;
  tag: WordEntry['tag'];
  x: number; // 12..88 (%)
  y: number; // 0..100 (%)
  baseSpeed: number;
  shakeUntil: number;
  slowedUntil: number;
  hitFlashUntil: number;
  spawnedAt: number;
}

export interface LaserBeam {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  createdAt: number;
  duration: number;
  colorRole: ColorRole;
  heavy: boolean;
}

export interface SparkParticle {
  id: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  colorRole: ColorRole;
  createdAt: number;
}

export interface FloatingPopup {
  id: string;
  x: number;
  y: number;
  text: string;
  colorRole: ColorRole;
  createdAt: number;
}

export interface EmpRing {
  id: string;
  createdAt: number;
  duration: number;
}

export interface TypingSettings {
  pack: WordPackId;
  difficulty: DifficultyId;
  muted: boolean;
  volume: number; // 0..1
}

export interface PackHighScore {
  bestScore: number;
  bestWave: number;
  bestWpm: number;
  bestCombo: number;
  updatedAt: number;
}

export type HighScoreMap = Partial<Record<WordPackId, PackHighScore>>;

export interface GameHudState {
  phase: GamePhase;
  score: number;
  wave: number;
  waveDefeated: number;
  waveTarget: number;
  integrity: number;
  maxIntegrity: number;
  combo: number;
  maxCombo: number;
  empCharge: number; // 0..100
  empUsed: number;
  defeated: number;
  correctChars: number;
  totalChars: number;
  elapsedMs: number;
  wpm: number;
  cpm: number;
  accuracy: number;
  isNewRecord: boolean;
  lockedId: string | null;
  gatewayAlertUntil: number;
  screenShakeUntil: number;
  waveBanner: {wave: number; until: number} | null;
  statusMessage: string;
}
