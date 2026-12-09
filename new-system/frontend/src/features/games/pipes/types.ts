export type PipeKind =
  | 'empty'
  | 'firewall'
  | 'source'
  | 'sink'
  | 'straight'
  | 'elbow'
  | 'tee'
  | 'cross';

export type NodeFeature = 'cache' | 'gateway';

/**
 * 4-bit direction mask:
 * TOP = 1, RIGHT = 2, BOTTOM = 4, LEFT = 8
 */
export const DIR_TOP = 1;
export const DIR_RIGHT = 2;
export const DIR_BOTTOM = 4;
export const DIR_LEFT = 8;

export type Rotation = 0 | 1 | 2 | 3;

export interface TileBlueprint {
  pipe: PipeKind;
  /** Solution rotation in quarter-turns clockwise (0..3). */
  solutionRotation: Rotation;
  /** Optional override for multi-port source/sink masks before rotation. */
  baseMask?: number;
  /** Whether the tile can be rotated by the player. */
  locked?: boolean;
  /** Special required node feature along the network path. */
  feature?: NodeFeature;
  /** Optional display badge (e.g. "API", "DB-1"). */
  label?: string;
}

export interface TileState {
  row: number;
  col: number;
  pipe: PipeKind;
  baseMask: number;
  rotation: Rotation;
  /** Cumulative rotation in degrees (monotonic for smooth CSS rotation). */
  visualDegrees: number;
  solutionRotation: Rotation;
  locked: boolean;
  feature?: NodeFeature;
  label?: string;
  /** Whether this tile is part of the verified reference solution path. */
  onSolutionPath?: boolean;
}

export interface LevelDefinition {
  id: string;
  index: number;
  title: string;
  subtitle: string;
  difficulty: '入门' | '进阶' | '困难' | '大师';
  size: number;
  /** Optional countdown seconds for timed challenge levels. */
  timeLimitSec?: number;
  /** Seed for deterministic initial scramble. */
  scrambleSeed: number;
  /** Mechanic tags shown on level card. */
  tags: string[];
  /** Grid rows x cols of solved tile blueprints. */
  grid: TileBlueprint[][];
}

export interface BoardEvaluation {
  poweredKeys: Set<string>;
  /** Keys of required checkpoints (cache/gateway) verified to lie on a true source-to-sink simple path. */
  verifiedFeatureKeys: Set<string>;
  hopDistance: Map<string, number>;
  maxHop: number;
  connectedSinks: number;
  totalSinks: number;
  connectedRequired: number;
  totalRequired: number;
  connectedCaches: number;
  totalCaches: number;
  connectedGateways: number;
  totalGateways: number;
  isSolved: boolean;
}

export interface HintSuggestion {
  row: number;
  col: number;
  turnsNeeded: number;
  direction: 'cw' | 'ccw';
  reason: string;
}

export interface LevelProgressRecord {
  stars: 1 | 2 | 3;
  bestMoves: number;
  bestSeconds: number;
  completedAt: string;
}

export interface EndlessStats {
  totalCleared: number;
  currentStreak: number;
  bestStreak: number;
  dailyClearedDates: string[];
}

export type GameMode = 'campaign' | 'endless' | 'daily';
export type EndlessSize = 4 | 5 | 6;
export type LocalThemeOverride = 'inherit' | 'light' | 'dark';
export type LocalMotionOverride = 'inherit' | 'reduce';
