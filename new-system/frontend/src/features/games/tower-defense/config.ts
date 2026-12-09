import type {
  EnemyDefinition,
  EnemyType,
  GridCoord,
  TowerDefinition,
  TowerType,
  WaveDefinition,
} from './types';

export const GRID_COLS = 12;
export const GRID_ROWS = 8;

export const INITIAL_HP = 20;
export const INITIAL_COMPUTE = 240;
export const SELL_REFUND_PERCENT = 70;

export function calcSellRefund(totalInvested: number): number {
  return Math.floor((totalInvested * SELL_REFUND_PERCENT) / 100);
}

export const STORAGE_KEYS = {
  bestScore: 'cs-game-tower-defense-best-score',
  bestWave: 'cs-game-tower-defense-best-wave',
  motionOverride: 'cs-game-tower-defense-motion',
  themeOverride: 'cs-game-tower-defense-theme',
  paletteOverride: 'cs-game-tower-defense-palette',
} as const;

/**
 * Network topology path in grid cell coordinates.
 * Ingress gateway at (0, 1) -> winding S-curve -> Core Server Rack at (11, 6).
 */
export const PATH_WAYPOINTS: readonly GridCoord[] = [
  {col: 0, row: 1},
  {col: 9, row: 1},
  {col: 9, row: 3},
  {col: 2, row: 3},
  {col: 2, row: 6},
  {col: 11, row: 6},
];

function buildPathCellSet(waypoints: readonly GridCoord[]): Set<string> {
  const cells = new Set<string>();
  for (let i = 0; i < waypoints.length - 1; i++) {
    const start = waypoints[i];
    const end = waypoints[i + 1];
    const dc = Math.sign(end.col - start.col);
    const dr = Math.sign(end.row - start.row);
    let c = start.col;
    let r = start.row;
    cells.add(`${c},${r}`);
    while (c !== end.col || r !== end.row) {
      c += dc;
      r += dr;
      cells.add(`${c},${r}`);
    }
  }
  return cells;
}

export const PATH_CELLS: ReadonlySet<string> = buildPathCellSet(PATH_WAYPOINTS);

export function cellKey(col: number, row: number): string {
  return `${col},${row}`;
}

export function isPathCell(col: number, row: number): boolean {
  return PATH_CELLS.has(cellKey(col, row));
}

export function isBuildableCell(col: number, row: number): boolean {
  return col >= 0 && col < GRID_COLS && row >= 0 && row < GRID_ROWS && !isPathCell(col, row);
}

export const TOWER_ORDER: readonly TowerType[] = ['waf', 'cdn', 'nginx', 'breaker'];

export const TOWER_DEFINITIONS: Readonly<Record<TowerType, TowerDefinition>> = {
  waf: {
    type: 'waf',
    name: 'WAF 防火墙',
    shortName: 'WAF',
    roleTag: '单体高伤 · 远程狙击',
    description: '深度检测异常包头，对单个目标发射高穿透拦截射线，射程远、单发爆发强。',
    cost: 70,
    maxLevel: 3,
    colorToken: 'primary',
    levels: [
      {damage: 36, range: 3.1, fireRate: 1.05, upgradeCost: 65},
      {damage: 64, range: 3.55, fireRate: 1.25, upgradeCost: 110},
      {damage: 110, range: 4.0, fireRate: 1.45, upgradeCost: 0},
    ],
  },
  cdn: {
    type: 'cdn',
    name: 'CDN 缓存节点',
    shortName: 'CDN',
    roleTag: '范围减速 · 边缘限流',
    description: '释放边缘缓存冰霜脉冲，对范围内所有异常流量施加显著减速并附带持续消耗。',
    cost: 80,
    maxLevel: 3,
    colorToken: 'info',
    levels: [
      {damage: 12, range: 2.35, fireRate: 0.9, slowFactor: 0.62, slowDuration: 2.1, upgradeCost: 70},
      {damage: 20, range: 2.75, fireRate: 1.05, slowFactor: 0.52, slowDuration: 2.6, upgradeCost: 115},
      {damage: 32, range: 3.15, fireRate: 1.2, slowFactor: 0.42, slowDuration: 3.1, upgradeCost: 0},
    ],
  },
  nginx: {
    type: 'nginx',
    name: 'Nginx 负载均衡',
    shortName: 'Nginx',
    roleTag: '范围溅射 · 集群清场',
    description: '多路分发反向代理弹片，命中后触发范围分流冲击，高效清理密集的 DDoS 洪水包。',
    cost: 95,
    maxLevel: 3,
    colorToken: 'secondary',
    levels: [
      {damage: 28, range: 2.7, fireRate: 0.88, splashRadius: 1.25, upgradeCost: 85},
      {damage: 48, range: 3.05, fireRate: 1.02, splashRadius: 1.5, upgradeCost: 135},
      {damage: 80, range: 3.4, fireRate: 1.18, splashRadius: 1.8, upgradeCost: 0},
    ],
  },
  breaker: {
    type: 'breaker',
    name: '熔断器',
    shortName: '熔断器',
    roleTag: '高频连发 · 破盾易伤',
    description: '高速电弧连续熔断，对内存泄漏 Boss 护盾造成 2.2× 破盾伤害并附加易伤标记。',
    cost: 105,
    maxLevel: 3,
    colorToken: 'accent',
    levels: [
      {
        damage: 15,
        range: 2.45,
        fireRate: 2.85,
        armorBreakBonus: 0.22,
        armorBreakDuration: 2.4,
        shieldMultiplier: 2.2,
        upgradeCost: 90,
      },
      {
        damage: 26,
        range: 2.8,
        fireRate: 3.4,
        armorBreakBonus: 0.3,
        armorBreakDuration: 3.0,
        shieldMultiplier: 2.5,
        upgradeCost: 145,
      },
      {
        damage: 42,
        range: 3.15,
        fireRate: 4.1,
        armorBreakBonus: 0.38,
        armorBreakDuration: 3.5,
        shieldMultiplier: 2.8,
        upgradeCost: 0,
      },
    ],
  },
};

export const ENEMY_ORDER: readonly EnemyType[] = [
  'crawler404',
  'ddosFlood',
  'slowQuery',
  'memLeakBoss',
];

export const ENEMY_DEFINITIONS: Readonly<Record<EnemyType, EnemyDefinition>> = {
  crawler404: {
    type: 'crawler404',
    name: '404 爬虫',
    code: '404',
    description: '常规异常扫描流量，速度与血量均衡。',
    maxHp: 68,
    shield: 0,
    speed: 1.32,
    bounty: 14,
    score: 25,
    coreDamage: 1,
    radius: 0.25,
  },
  ddosFlood: {
    type: 'ddosFlood',
    name: 'DDoS 洪水包',
    code: 'SYN',
    description: '成群高速涌入的轻量攻击包，建议用 CDN + Nginx 联防。',
    maxHp: 42,
    shield: 0,
    speed: 2.15,
    bounty: 10,
    score: 20,
    coreDamage: 1,
    radius: 0.2,
  },
  slowQuery: {
    type: 'slowQuery',
    name: '慢查询巨兽',
    code: 'SQL',
    description: '全表扫描形成的重型阻塞请求，血厚移速慢，突破机房扣 2 HP。',
    maxHp: 235,
    shield: 0,
    speed: 0.78,
    bounty: 28,
    score: 55,
    coreDamage: 2,
    radius: 0.31,
  },
  memLeakBoss: {
    type: 'memLeakBoss',
    name: '内存泄漏 Boss',
    code: 'OOM',
    description: '携带厚重堆内存护盾的高危故障，建议用熔断器破盾并配合 WAF 集火。',
    maxHp: 640,
    shield: 290,
    speed: 0.62,
    bounty: 95,
    score: 220,
    coreDamage: 4,
    radius: 0.37,
    isBoss: true,
  },
};

export const WAVES: readonly WaveDefinition[] = [
  {
    wave: 1,
    title: '试探扫描',
    summary: '小批 404 爬虫探测入口，适合在弯道部署首座 WAF 或 Nginx。',
    tags: ['404 爬虫 ×8'],
    clearBonus: 35,
    groups: [{enemyType: 'crawler404', count: 8, interval: 0.95}],
  },
  {
    wave: 2,
    title: '并发洪峰',
    summary: '高速 DDoS 洪水包首次来袭，配合 CDN 减速更容易全歼。',
    tags: ['404 爬虫 ×6', 'DDoS 洪水包 ×10'],
    clearBonus: 42,
    groups: [
      {enemyType: 'crawler404', count: 6, interval: 0.85},
      {enemyType: 'ddosFlood', count: 10, interval: 0.48, delayBefore: 1.0},
    ],
  },
  {
    wave: 3,
    title: '慢 SQL 阻塞',
    summary: '高血量慢查询巨兽登场，需要升级火力或补充单体输出。',
    tags: ['慢查询巨兽 ×4', '404 爬虫 ×8'],
    clearBonus: 50,
    groups: [
      {enemyType: 'slowQuery', count: 4, interval: 1.7},
      {enemyType: 'crawler404', count: 8, interval: 0.72, delayBefore: 0.8},
    ],
  },
  {
    wave: 4,
    title: '混合流量冲击',
    summary: '快慢结合的复合流量，利用转角交叉火力集中拦截。',
    tags: ['DDoS 洪水包 ×14', '慢查询巨兽 ×5'],
    clearBonus: 58,
    groups: [
      {enemyType: 'ddosFlood', count: 14, interval: 0.42},
      {enemyType: 'slowQuery', count: 5, interval: 1.45, delayBefore: 0.9},
    ],
  },
  {
    wave: 5,
    title: '阶段 Boss · OOM 预警',
    summary: '首个内存泄漏 Boss 携带堆护盾压境，熔断器可快速击穿护盾！',
    tags: ['内存泄漏 Boss ×1', '404 爬虫 ×8', 'DDoS 洪水包 ×8'],
    clearBonus: 80,
    groups: [
      {enemyType: 'crawler404', count: 8, interval: 0.68},
      {enemyType: 'memLeakBoss', count: 1, interval: 2.0, delayBefore: 1.2},
      {enemyType: 'ddosFlood', count: 8, interval: 0.4, delayBefore: 1.0},
    ],
  },
  {
    wave: 6,
    title: '肉鸡脉冲潮',
    summary: '密集 DDoS 洪流夹杂重型慢查询，Nginx 溅射收益极高。',
    tags: ['DDoS 洪水包 ×20', '慢查询巨兽 ×6'],
    clearBonus: 72,
    groups: [
      {enemyType: 'ddosFlood', count: 12, interval: 0.34},
      {enemyType: 'slowQuery', count: 6, interval: 1.25, delayBefore: 0.7},
      {enemyType: 'ddosFlood', count: 8, interval: 0.32, delayBefore: 0.6},
    ],
  },
  {
    wave: 7,
    title: '全表扫描风暴',
    summary: '慢查询巨兽编队推进，提前升级 WAF 和熔断器提升破甲效率。',
    tags: ['慢查询巨兽 ×9', '404 爬虫 ×12'],
    clearBonus: 82,
    groups: [
      {enemyType: 'slowQuery', count: 5, interval: 1.15},
      {enemyType: 'crawler404', count: 12, interval: 0.5, delayBefore: 0.6},
      {enemyType: 'slowQuery', count: 4, interval: 1.1, delayBefore: 0.8},
    ],
  },
  {
    wave: 8,
    title: '双核泄漏告警',
    summary: '两只内存泄漏 Boss 接连进场，考验减速控场与高阶集火能力。',
    tags: ['内存泄漏 Boss ×2', 'DDoS 洪水包 ×16'],
    clearBonus: 105,
    groups: [
      {enemyType: 'memLeakBoss', count: 1, interval: 1.0},
      {enemyType: 'ddosFlood', count: 16, interval: 0.32, delayBefore: 1.0},
      {enemyType: 'memLeakBoss', count: 1, interval: 1.0, delayBefore: 1.5},
    ],
  },
  {
    wave: 9,
    title: '极限压测洪峰',
    summary: '全类型异常流量高密混编，守住这波就能迎战最终 Boss。',
    tags: ['DDoS 洪水包 ×22', '慢查询巨兽 ×9', '404 爬虫 ×14'],
    clearBonus: 115,
    groups: [
      {enemyType: 'ddosFlood', count: 12, interval: 0.28},
      {enemyType: 'slowQuery', count: 9, interval: 0.95, delayBefore: 0.5},
      {enemyType: 'crawler404', count: 14, interval: 0.4, delayBefore: 0.5},
      {enemyType: 'ddosFlood', count: 10, interval: 0.28, delayBefore: 0.4},
    ],
  },
  {
    wave: 10,
    title: '终极零日大考',
    summary: '三连内存泄漏 Boss 携精锐流量总攻，全力守护核心机房！',
    tags: ['内存泄漏 Boss ×3', '慢查询巨兽 ×6', 'DDoS 洪水包 ×18'],
    clearBonus: 150,
    groups: [
      {enemyType: 'memLeakBoss', count: 1, interval: 1.0},
      {enemyType: 'slowQuery', count: 6, interval: 0.95, delayBefore: 0.9},
      {enemyType: 'memLeakBoss', count: 1, interval: 1.0, delayBefore: 1.2},
      {enemyType: 'ddosFlood', count: 18, interval: 0.26, delayBefore: 0.8},
      {enemyType: 'memLeakBoss', count: 1, interval: 1.0, delayBefore: 1.3},
    ],
  },
];

/**
 * Progressive wave HP scaling so later waves stay engaging and reward upgrades.
 */
export function waveHealthMultiplier(waveNumber: number): number {
  return 1 + Math.max(0, waveNumber - 1) * 0.14;
}
