import {
  ENEMY_DEFINITIONS,
  GRID_COLS,
  GRID_ROWS,
  INITIAL_COMPUTE,
  INITIAL_HP,
  PATH_WAYPOINTS,
  STORAGE_KEYS,
  TOWER_DEFINITIONS,
  WAVES,
  calcSellRefund,
  isBuildableCell,
  waveHealthMultiplier,
} from './config';
import type {
  BeamEffect,
  EnemyInstance,
  EnemyType,
  FloatingTextEffect,
  GameHudSnapshot,
  GameStatus,
  GridCoord,
  ParticleEffect,
  ProjectileInstance,
  RingEffect,
  SelectedTowerInfo,
  TargetPriority,
  TowerInstance,
  TowerType,
} from './types';

interface SpawnEntry {
  enemyType: EnemyType;
  delay: number;
}

function readStoredInt(key: string): number {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeStoredInt(key: string, value: number): void {
  try {
    localStorage.setItem(key, String(Math.max(0, Math.floor(value))));
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

export class TowerDefenseEngine {
  status: GameStatus = 'idle';
  hp = INITIAL_HP;
  maxHp = INITIAL_HP;
  compute = INITIAL_COMPUTE;
  wave = 0; // 0 before starting wave 1; 1..WAVES.length
  waveActive = false;
  score = 0;
  bestScore = readStoredInt(STORAGE_KEYS.bestScore);
  bestWave = readStoredInt(STORAGE_KEYS.bestWave);
  isNewBest = false;
  kills = 0;
  leaked = 0;
  speed: 1 | 2 = 1;
  reducedMotion = false;
  elapsed = 0;
  shakeTimer = 0;
  shakeIntensity = 0;

  towers: TowerInstance[] = [];
  enemies: EnemyInstance[] = [];
  projectiles: ProjectileInstance[] = [];
  beams: BeamEffect[] = [];
  rings: RingEffect[] = [];
  particles: ParticleEffect[] = [];
  floatingTexts: FloatingTextEffect[] = [];

  selectedCell: GridCoord | null = null;
  selectedTowerId: number | null = null;
  armedTowerType: TowerType | null = 'waf';
  hoverCell: GridCoord | null = null;
  statusBanner = '点击空位部署防御节点，或点击「开始第 1 波」迎接首轮异常流量。';

  private spawnQueue: SpawnEntry[] = [];
  private spawnTimer = 0;
  private nextEntityId = 1;
  private onSnapshot: (snapshot: GameHudSnapshot) => void;
  private hudDirty = false;
  private hudSyncCooldown = 0;

  constructor(onSnapshot: (snapshot: GameHudSnapshot) => void) {
    this.onSnapshot = onSnapshot;
  }

  setSnapshotListener(onSnapshot: (snapshot: GameHudSnapshot) => void): void {
    this.onSnapshot = onSnapshot;
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (reduced) {
      this.shakeTimer = 0;
      this.shakeIntensity = 0;
      this.beams = [];
      this.rings = [];
      this.particles = [];
      this.floatingTexts = [];
    }
  }

  getSnapshot(): GameHudSnapshot {
    const selectedTower = this.getSelectedTowerInfo();
    const currentWaveInfo = this.wave > 0 ? WAVES[this.wave - 1] ?? null : null;
    const nextWaveInfo = this.wave < WAVES.length ? WAVES[this.wave] ?? null : null;
    return {
      status: this.status,
      hp: this.hp,
      maxHp: this.maxHp,
      compute: this.compute,
      wave: this.wave,
      totalWaves: WAVES.length,
      waveActive: this.waveActive,
      remainingInWave: this.spawnQueue.length + this.enemies.length,
      score: this.score,
      bestScore: this.bestScore,
      bestWave: this.bestWave,
      isNewBest: this.isNewBest,
      kills: this.kills,
      leaked: this.leaked,
      towerCount: this.towers.length,
      speed: this.speed,
      selectedCell: this.selectedCell ? {...this.selectedCell} : null,
      selectedTower,
      armedTowerType: this.armedTowerType,
      nextWaveInfo,
      currentWaveInfo,
      statusBanner: this.statusBanner,
    };
  }

  emitSnapshot(): void {
    this.hudDirty = false;
    this.hudSyncCooldown = 0;
    this.onSnapshot(this.getSnapshot());
  }

  reset(): void {
    this.status = 'idle';
    this.hp = INITIAL_HP;
    this.compute = INITIAL_COMPUTE;
    this.wave = 0;
    this.waveActive = false;
    this.score = 0;
    this.isNewBest = false;
    this.kills = 0;
    this.leaked = 0;
    this.speed = 1;
    this.elapsed = 0;
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
    this.towers = [];
    this.enemies = [];
    this.projectiles = [];
    this.beams = [];
    this.rings = [];
    this.particles = [];
    this.floatingTexts = [];
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.selectedCell = null;
    this.selectedTowerId = null;
    this.armedTowerType = 'waf';
    this.statusBanner = '机房已重置，点击空位部署防御节点并启动第 1 波。';
    this.emitSnapshot();
  }

  setSpeed(nextSpeed: 1 | 2): void {
    if (this.speed === nextSpeed) return;
    this.speed = nextSpeed;
    this.emitSnapshot();
  }

  togglePause(): void {
    if (this.status === 'playing') {
      this.status = 'paused';
      this.statusBanner = '已暂停推演（仍可布防、升级或拆除节点）。';
      this.emitSnapshot();
    } else if (this.status === 'paused') {
      this.status = 'playing';
      this.statusBanner = this.waveActive
        ? `第 ${this.wave} 波拦截继续进行中。`
        : '推演已恢复，可部署防御或启动下一波。';
      this.emitSnapshot();
    }
  }

  setArmedTower(type: TowerType | null): void {
    this.armedTowerType = type;
    if (type !== null && this.selectedTowerId !== null) {
      this.selectedTowerId = null;
    }
    this.emitSnapshot();
  }

  clearSelection(): void {
    this.selectedCell = null;
    this.selectedTowerId = null;
    this.emitSnapshot();
  }

  setHoverCell(cell: GridCoord | null): void {
    this.hoverCell = cell;
  }

  findTowerAt(col: number, row: number): TowerInstance | undefined {
    return this.towers.find(t => t.col === col && t.row === row);
  }

  handleCellTap(col: number, row: number): void {
    if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return;
    if (this.status === 'victory' || this.status === 'defeat') return;

    const existing = this.findTowerAt(col, row);
    if (existing) {
      this.selectedTowerId = existing.id;
      this.selectedCell = {col, row};
      const def = TOWER_DEFINITIONS[existing.type];
      this.statusBanner = `已选中 ${def.name} Lv.${existing.level}，可升级、切换索敌或拆除返还。`;
      this.emitSnapshot();
      return;
    }

    if (!isBuildableCell(col, row)) {
      this.selectedCell = null;
      this.selectedTowerId = null;
      this.statusBanner = '该格为流量传输骨干网，请选择旁侧空闲机柜部署防御塔。';
      this.emitSnapshot();
      return;
    }

    // Empty buildable tile: if a tower blueprint is armed and player can afford it,
    // place immediately on tap (or select tile if not enough compute / no blueprint armed).
    if (this.armedTowerType) {
      const def = TOWER_DEFINITIONS[this.armedTowerType];
      if (this.compute >= def.cost) {
        this.buildTowerAt(col, row, this.armedTowerType);
        return;
      }
      this.selectedCell = {col, row};
      this.selectedTowerId = null;
      this.statusBanner = `算力不足：部署 ${def.name} 需要 ${def.cost} 算力（当前 ${this.compute}）。`;
      this.emitSnapshot();
      return;
    }

    this.selectedCell = {col, row};
    this.selectedTowerId = null;
    this.statusBanner = `已选中空位 (${col + 1}, ${row + 1})，点击下方防御节点即可部署。`;
    this.emitSnapshot();
  }

  buildTowerAt(col: number, row: number, type: TowerType): boolean {
    if (this.status === 'victory' || this.status === 'defeat') return false;
    if (!isBuildableCell(col, row)) return false;
    if (this.findTowerAt(col, row)) return false;

    const def = TOWER_DEFINITIONS[type];
    if (this.compute < def.cost) {
      this.statusBanner = `算力不足：${def.name} 需要 ${def.cost} 算力。`;
      this.emitSnapshot();
      return false;
    }

    this.compute -= def.cost;
    const tower: TowerInstance = {
      id: this.nextEntityId++,
      type,
      col,
      row,
      level: 1,
      cooldown: 0,
      angle: 0,
      priority: 'first',
      totalInvested: def.cost,
      kills: 0,
      damageDealt: 0,
      pulseTimer: 0.25,
    };
    this.towers.push(tower);
    this.selectedTowerId = tower.id;
    this.selectedCell = {col, row};
    this.statusBanner = `已部署 ${def.name} Lv.1（消耗 ${def.cost} 算力）。`;

    if (!this.reducedMotion) {
      this.rings.push({
        x: col + 0.5,
        y: row + 0.5,
        maxRadius: 0.72,
        colorRole: def.colorToken,
        life: 0.28,
        maxLife: 0.28,
      });
    }

    this.emitSnapshot();
    return true;
  }

  upgradeSelectedTower(): boolean {
    if (this.status === 'victory' || this.status === 'defeat') return false;
    if (this.selectedTowerId === null) return false;
    const tower = this.towers.find(t => t.id === this.selectedTowerId);
    if (!tower) return false;

    const def = TOWER_DEFINITIONS[tower.type];
    if (tower.level >= def.maxLevel) return false;

    const currentStats = def.levels[tower.level - 1];
    const cost = currentStats.upgradeCost;
    if (this.compute < cost) {
      this.statusBanner = `算力不足：升级 ${def.name} 需要 ${cost} 算力。`;
      this.emitSnapshot();
      return false;
    }

    this.compute -= cost;
    tower.level += 1;
    tower.totalInvested += cost;
    tower.pulseTimer = 0.3;
    this.statusBanner = `${def.name} 已升级至 Lv.${tower.level}！`;

    if (!this.reducedMotion) {
      this.rings.push({
        x: tower.col + 0.5,
        y: tower.row + 0.5,
        maxRadius: 0.95,
        colorRole: def.colorToken,
        life: 0.35,
        maxLife: 0.35,
      });
      this.floatingTexts.push({
        x: tower.col + 0.5,
        y: tower.row + 0.2,
        text: `Lv.${tower.level}`,
        colorRole: 'primary',
        life: 0.85,
        maxLife: 0.85,
      });
    }

    this.emitSnapshot();
    return true;
  }

  sellSelectedTower(): boolean {
    if (this.status === 'victory' || this.status === 'defeat') return false;
    if (this.selectedTowerId === null) return false;
    const idx = this.towers.findIndex(t => t.id === this.selectedTowerId);
    if (idx === -1) return false;

    const tower = this.towers[idx];
    const def = TOWER_DEFINITIONS[tower.type];
    const refund = calcSellRefund(tower.totalInvested);
    this.towers.splice(idx, 1);
    this.compute += refund;
    this.selectedTowerId = null;
    this.selectedCell = {col: tower.col, row: tower.row};
    this.statusBanner = `已拆除 ${def.name}，返还 ${refund} 算力。`;

    if (!this.reducedMotion) {
      this.floatingTexts.push({
        x: tower.col + 0.5,
        y: tower.row + 0.3,
        text: `+${refund}`,
        colorRole: 'success',
        life: 0.85,
        maxLife: 0.85,
      });
    }

    this.emitSnapshot();
    return true;
  }

  cycleSelectedTowerPriority(): void {
    if (this.selectedTowerId === null) return;
    const tower = this.towers.find(t => t.id === this.selectedTowerId);
    if (!tower) return;
    const order: TargetPriority[] = ['first', 'strong', 'close'];
    const nextIdx = (order.indexOf(tower.priority) + 1) % order.length;
    tower.priority = order[nextIdx];
    this.emitSnapshot();
  }

  startNextWave(): boolean {
    if (this.status === 'victory' || this.status === 'defeat') return false;
    if (this.waveActive) return false;
    if (this.wave >= WAVES.length) return false;

    const waveDef = WAVES[this.wave];
    this.wave += 1;
    this.waveActive = true;
    this.status = 'playing';

    const queue: SpawnEntry[] = [];
    for (const group of waveDef.groups) {
      for (let i = 0; i < group.count; i++) {
        const delay = i === 0 ? (group.delayBefore ?? 0.35) : group.interval;
        queue.push({enemyType: group.enemyType, delay});
      }
    }
    this.spawnQueue = queue;
    this.spawnTimer = queue.length > 0 ? Math.min(0.25, queue[0].delay) : 0;
    this.statusBanner = `第 ${this.wave} 波「${waveDef.title}」已发起冲击！`;
    this.emitSnapshot();
    return true;
  }

  step(rawDt: number): void {
    const clamped = Math.min(Math.max(rawDt, 0), 0.05);

    if (this.status === 'paused' || this.status === 'victory' || this.status === 'defeat') {
      return;
    }

    const dt = clamped * this.speed;
    this.elapsed += dt;

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - clamped);
      if (this.shakeTimer === 0) this.shakeIntensity = 0;
    }

    // Update subtle tower pulses even while idle between waves.
    for (const tower of this.towers) {
      if (tower.pulseTimer > 0) {
        tower.pulseTimer = Math.max(0, tower.pulseTimer - dt);
      }
    }

    this.updateVisualEffects(dt);

    if (this.status !== 'playing') {
      return;
    }

    this.updateSpawning(dt);
    this.updateEnemies(dt);
    if (this.status !== 'playing') {
      return;
    }
    this.updateTowers(dt);
    this.updateProjectiles(dt);
    this.checkWaveCompletion();

    this.hudSyncCooldown -= clamped;
    if (this.hudDirty && this.hudSyncCooldown <= 0) {
      this.hudDirty = false;
      this.hudSyncCooldown = 0.12;
      this.onSnapshot(this.getSnapshot());
    }
  }

  private updateSpawning(dt: number): void {
    if (!this.waveActive || this.spawnQueue.length === 0) return;

    this.spawnTimer -= dt;
    while (this.spawnQueue.length > 0 && this.spawnTimer <= 0) {
      const next = this.spawnQueue.shift()!;
      this.spawnEnemy(next.enemyType);
      this.hudDirty = true;
      if (this.spawnQueue.length > 0) {
        this.spawnTimer += this.spawnQueue[0].delay;
      }
    }
  }

  private spawnEnemy(type: EnemyType): void {
    const def = ENEMY_DEFINITIONS[type];
    const mult = waveHealthMultiplier(this.wave);
    const maxHp = Math.round(def.maxHp * mult);
    const maxShield = Math.round(def.shield * mult);
    const start = PATH_WAYPOINTS[0];

    this.enemies.push({
      id: this.nextEntityId++,
      type,
      x: start.col + 0.5,
      y: start.row + 0.5,
      waypointIndex: 1,
      distanceTraveled: 0,
      hp: maxHp,
      maxHp,
      shield: maxShield,
      maxShield,
      baseSpeed: def.speed,
      slowFactor: 1,
      slowTimer: 0,
      armorBreakBonus: 0,
      armorBreakTimer: 0,
      hitFlashTimer: 0,
      bounty: def.bounty,
      score: def.score,
      coreDamage: def.coreDamage,
      radius: def.radius,
      isBoss: Boolean(def.isBoss),
    });
  }

  private updateEnemies(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];

      if (enemy.slowTimer > 0) {
        enemy.slowTimer = Math.max(0, enemy.slowTimer - dt);
        if (enemy.slowTimer === 0) enemy.slowFactor = 1;
      }
      if (enemy.armorBreakTimer > 0) {
        enemy.armorBreakTimer = Math.max(0, enemy.armorBreakTimer - dt);
        if (enemy.armorBreakTimer === 0) enemy.armorBreakBonus = 0;
      }
      if (enemy.hitFlashTimer > 0) {
        enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
      }

      let remainingMove = enemy.baseSpeed * enemy.slowFactor * dt;
      let breached = false;

      while (remainingMove > 0 && enemy.waypointIndex < PATH_WAYPOINTS.length) {
        const target = PATH_WAYPOINTS[enemy.waypointIndex];
        const tx = target.col + 0.5;
        const ty = target.row + 0.5;
        const dx = tx - enemy.x;
        const dy = ty - enemy.y;
        const dist = Math.hypot(dx, dy);

        if (dist <= remainingMove) {
          enemy.x = tx;
          enemy.y = ty;
          enemy.distanceTraveled += dist;
          remainingMove -= dist;
          enemy.waypointIndex += 1;
          if (enemy.waypointIndex >= PATH_WAYPOINTS.length) {
            breached = true;
            break;
          }
        } else {
          enemy.x += (dx / dist) * remainingMove;
          enemy.y += (dy / dist) * remainingMove;
          enemy.distanceTraveled += remainingMove;
          remainingMove = 0;
        }
      }

      if (breached) {
        this.enemies.splice(i, 1);
        this.hp = Math.max(0, this.hp - enemy.coreDamage);
        this.leaked += 1;
        this.hudDirty = true;

        const core = PATH_WAYPOINTS[PATH_WAYPOINTS.length - 1];
        if (!this.reducedMotion) {
          this.shakeTimer = 0.2;
          this.shakeIntensity = enemy.isBoss ? 7 : 4;
          this.rings.push({
            x: core.col + 0.5,
            y: core.row + 0.5,
            maxRadius: 0.95,
            colorRole: 'danger',
            life: 0.35,
            maxLife: 0.35,
          });
          this.floatingTexts.push({
            x: core.col + 0.5,
            y: core.row + 0.1,
            text: `-${enemy.coreDamage} HP`,
            colorRole: 'danger',
            life: 0.95,
            maxLife: 0.95,
          });
        }

        if (this.hp <= 0) {
          this.triggerDefeat();
          return;
        }
      }
    }
  }

  private updateTowers(dt: number): void {
    for (const tower of this.towers) {
      if (tower.cooldown > 0) {
        tower.cooldown = Math.max(0, tower.cooldown - dt);
      }
      if (tower.cooldown > 0) continue;

      const def = TOWER_DEFINITIONS[tower.type];
      const stats = def.levels[tower.level - 1];
      const tx = tower.col + 0.5;
      const ty = tower.row + 0.5;

      if (tower.type === 'cdn') {
        const targets = this.enemies.filter(
          e => Math.hypot(e.x - tx, e.y - ty) <= stats.range,
        );
        if (targets.length === 0) continue;

        tower.cooldown = 1 / stats.fireRate;
        tower.pulseTimer = 0.28;

        if (!this.reducedMotion) {
          this.rings.push({
            x: tx,
            y: ty,
            maxRadius: stats.range,
            colorRole: 'info',
            life: 0.36,
            maxLife: 0.36,
          });
        }

        for (const target of targets) {
          const slowFactor = stats.slowFactor ?? 0.6;
          if (slowFactor < target.slowFactor || target.slowTimer <= 0) {
            target.slowFactor = slowFactor;
          }
          target.slowTimer = Math.max(target.slowTimer, stats.slowDuration ?? 2.0);
          this.applyDamage(target, stats.damage, tower, 1);
        }
        continue;
      }

      const target = this.pickTarget(tower, tx, ty, stats.range);
      if (!target) continue;

      tower.angle = Math.atan2(target.y - ty, target.x - tx);
      tower.cooldown = 1 / stats.fireRate;
      tower.pulseTimer = 0.2;

      if (tower.type === 'waf') {
        // Instant precision intercept beam (skipped in reduced motion)
        if (!this.reducedMotion) {
          this.beams.push({
            x1: tx,
            y1: ty,
            x2: target.x,
            y2: target.y,
            colorRole: 'primary',
            life: 0.16,
            maxLife: 0.16,
            width: 2.6 + tower.level * 0.6,
          });
        }
        this.applyDamage(target, stats.damage, tower, 1);
      } else if (tower.type === 'breaker') {
        // Rapid circuit-breaker arc with shield shred + armor break (visual arc skipped in reduced motion)
        if (!this.reducedMotion) {
          this.beams.push({
            x1: tx,
            y1: ty,
            x2: target.x,
            y2: target.y,
            colorRole: 'accent',
            life: 0.12,
            maxLife: 0.12,
            width: 2 + tower.level * 0.45,
          });
        }
        if (stats.armorBreakBonus && stats.armorBreakDuration) {
          target.armorBreakBonus = Math.max(target.armorBreakBonus, stats.armorBreakBonus);
          target.armorBreakTimer = Math.max(target.armorBreakTimer, stats.armorBreakDuration);
        }
        this.applyDamage(target, stats.damage, tower, stats.shieldMultiplier ?? 2.2);
      } else if (tower.type === 'nginx') {
        // Projectile with AoE splash on impact
        this.projectiles.push({
          id: this.nextEntityId++,
          towerType: 'nginx',
          x: tx,
          y: ty,
          targetId: target.id,
          targetX: target.x,
          targetY: target.y,
          speed: 9.2,
          damage: stats.damage,
          splashRadius: stats.splashRadius ?? 1.25,
          armorBreakBonus: 0,
          armorBreakDuration: 0,
          shieldMultiplier: 1,
          sourceTowerId: tower.id,
        });
      }
    }
  }

  private pickTarget(
    tower: TowerInstance,
    tx: number,
    ty: number,
    range: number,
  ): EnemyInstance | null {
    let best: EnemyInstance | null = null;
    let bestMetric = -Infinity;

    for (const enemy of this.enemies) {
      const dist = Math.hypot(enemy.x - tx, enemy.y - ty);
      if (dist > range) continue;

      let metric: number;
      if (tower.priority === 'strong') {
        metric = enemy.hp + enemy.shield * 1.3 + enemy.distanceTraveled * 0.01;
      } else if (tower.priority === 'close') {
        metric = -dist;
      } else {
        metric = enemy.distanceTraveled;
      }

      if (metric > bestMetric) {
        bestMetric = metric;
        best = enemy;
      }
    }

    return best;
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const liveTarget = this.enemies.find(e => e.id === p.targetId);
      if (liveTarget) {
        p.targetX = liveTarget.x;
        p.targetY = liveTarget.y;
      }

      const dx = p.targetX - p.x;
      const dy = p.targetY - p.y;
      const dist = Math.hypot(dx, dy);
      const stepDist = p.speed * dt;

      if (dist <= stepDist || dist < 0.08) {
        this.detonateProjectile(p);
        this.projectiles.splice(i, 1);
      } else {
        p.x += (dx / dist) * stepDist;
        p.y += (dy / dist) * stepDist;
      }
    }
  }

  private detonateProjectile(p: ProjectileInstance): void {
    const sourceTower = this.towers.find(t => t.id === p.sourceTowerId) ?? null;

    if (!this.reducedMotion) {
      this.rings.push({
        x: p.targetX,
        y: p.targetY,
        maxRadius: p.splashRadius,
        colorRole: 'secondary',
        life: 0.25,
        maxLife: 0.25,
      });
    }

    const targets = this.enemies.filter(
      e => Math.hypot(e.x - p.targetX, e.y - p.targetY) <= p.splashRadius,
    );
    for (const enemy of targets) {
      const dist = Math.hypot(enemy.x - p.targetX, enemy.y - p.targetY);
      const falloff = enemy.id === p.targetId ? 1 : Math.max(0.6, 1 - dist / (p.splashRadius * 2));
      this.applyDamage(enemy, p.damage * falloff, sourceTower, p.shieldMultiplier);
    }
  }

  private applyDamage(
    enemy: EnemyInstance,
    rawDamage: number,
    sourceTower: TowerInstance | null,
    shieldMultiplier: number,
  ): void {
    const idx = this.enemies.indexOf(enemy);
    if (idx === -1) return;

    const effectiveDamage = rawDamage * (1 + enemy.armorBreakBonus);
    let remaining = effectiveDamage;
    let dealt = 0;

    if (enemy.shield > 0) {
      const shieldDamage = remaining * shieldMultiplier;
      const absorbed = Math.min(enemy.shield, shieldDamage);
      enemy.shield -= absorbed;
      dealt += absorbed;
      remaining = Math.max(0, remaining - absorbed / shieldMultiplier);
    }

    if (remaining > 0) {
      const hpDamage = Math.min(enemy.hp, remaining);
      enemy.hp -= hpDamage;
      dealt += hpDamage;
    }

    enemy.hitFlashTimer = 0.1;

    if (sourceTower) {
      sourceTower.damageDealt += Math.round(dealt);
    }

    if (enemy.hp <= 0) {
      const removeIdx = this.enemies.indexOf(enemy);
      if (removeIdx !== -1) {
        this.enemies.splice(removeIdx, 1);
      }
      this.compute += enemy.bounty;
      this.kills += 1;
      this.addScore(enemy.score);
      if (sourceTower) {
        sourceTower.kills += 1;
      }
      this.hudDirty = true;

      if (!this.reducedMotion) {
        this.spawnBurstParticles(enemy.x, enemy.y, enemy.isBoss ? 14 : 6, enemy.isBoss ? 'warning' : 'primary');
        this.floatingTexts.push({
          x: enemy.x,
          y: enemy.y - 0.15,
          text: `+${enemy.bounty}`,
          colorRole: enemy.isBoss ? 'accent' : 'success',
          life: 0.75,
          maxLife: 0.75,
        });
      }
    }
  }

  private spawnBurstParticles(
    x: number,
    y: number,
    count: number,
    colorRole: ParticleEffect['colorRole'],
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (i % 2) * 0.25;
      const speed = 1.1 + (i % 3) * 0.65;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 2.2 + (i % 2) * 1.4,
        colorRole,
        life: 0.38,
        maxLife: 0.38,
      });
    }
  }

  private updateVisualEffects(dt: number): void {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      this.rings[i].life -= dt;
      if (this.rings[i].life <= 0) this.rings.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const t = this.floatingTexts[i];
      t.life -= dt;
      t.y -= 0.65 * dt;
      if (t.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  private checkWaveCompletion(): void {
    if (!this.waveActive) return;
    if (this.spawnQueue.length > 0 || this.enemies.length > 0) return;

    this.waveActive = false;
    const clearedWave = WAVES[this.wave - 1];
    if (clearedWave) {
      this.compute += clearedWave.clearBonus;
      this.addScore(100 + this.wave * 35);
    }
    if (this.wave > this.bestWave) {
      this.bestWave = this.wave;
      writeStoredInt(STORAGE_KEYS.bestWave, this.bestWave);
    }

    if (this.wave >= WAVES.length) {
      this.addScore(this.hp * 60 + Math.floor(this.compute * 0.5));
      this.status = 'victory';
      this.statusBanner =
        this.leaked === 0
          ? '守住全部 10 波攻势，零漏包完美守护核心机房！'
          : `守住全部 10 波攻势（累计漏包 ${this.leaked} 个），核心机房保持在线！`;
      this.emitSnapshot();
      return;
    }

    const nextWave = WAVES[this.wave];
    this.statusBanner = `第 ${this.wave} 波清场！获得 +${clearedWave?.clearBonus ?? 0} 算力奖励，下一波：${nextWave.title}。`;
    this.emitSnapshot();
  }

  private triggerDefeat(): void {
    this.status = 'defeat';
    this.waveActive = false;
    this.spawnQueue = [];
    this.statusBanner = `核心机房在第 ${this.wave} 波过载宕机，调整防线再来一局！`;
    this.emitSnapshot();
  }

  private addScore(points: number): void {
    this.score += Math.max(0, Math.round(points));
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.isNewBest = true;
      writeStoredInt(STORAGE_KEYS.bestScore, this.bestScore);
    }
  }

  private getSelectedTowerInfo(): SelectedTowerInfo | null {
    if (this.selectedTowerId === null) return null;
    const tower = this.towers.find(t => t.id === this.selectedTowerId);
    if (!tower) return null;
    const def = TOWER_DEFINITIONS[tower.type];
    const stats = def.levels[tower.level - 1];
    const nextStats = tower.level < def.maxLevel ? def.levels[tower.level] : null;
    return {
      id: tower.id,
      type: tower.type,
      col: tower.col,
      row: tower.row,
      level: tower.level,
      maxLevel: def.maxLevel,
      priority: tower.priority,
      kills: tower.kills,
      damageDealt: tower.damageDealt,
      damage: stats.damage,
      range: stats.range,
      fireRate: stats.fireRate,
      upgradeCost: nextStats ? stats.upgradeCost : null,
      nextStats,
      sellRefund: calcSellRefund(tower.totalInvested),
    };
  }
}
