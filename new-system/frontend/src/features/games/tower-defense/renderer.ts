import {
  ENEMY_DEFINITIONS,
  GRID_COLS,
  GRID_ROWS,
  PATH_WAYPOINTS,
  TOWER_DEFINITIONS,
  isBuildableCell,
  isPathCell,
} from './config';
import type {TowerDefenseEngine} from './engine';
import {resolveRoleColor, resolveRoleInk, resolveRoleSoft} from './themeColors';
import type {CanvasThemePalette, EnemyInstance, TowerInstance} from './types';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  sides: number,
  rotation = 0,
): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const angle = rotation + (i * Math.PI * 2) / sides;
    const px = cx + Math.cos(angle) * radius;
    const py = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function renderTowerDefenseCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  engine: TowerDefenseEngine,
  theme: CanvasThemePalette,
): void {
  const tileW = width / GRID_COLS;
  const tileH = height / GRID_ROWS;
  const tile = Math.min(tileW, tileH);

  ctx.save();

  // Optional short screen shake on core breach (strictly disabled when reducedMotion is active).
  if (!engine.reducedMotion && engine.shakeTimer > 0 && engine.shakeIntensity > 0) {
    const decay = engine.shakeTimer / 0.2;
    const dx = Math.sin(engine.elapsed * 95) * engine.shakeIntensity * decay;
    const dy = Math.cos(engine.elapsed * 80) * engine.shakeIntensity * decay;
    ctx.translate(dx, dy);
  }

  // 1. Arena backdrop
  ctx.fillStyle = theme.surfaceMuted;
  ctx.fillRect(0, 0, width, height);

  // 2. Grid tiles (buildable server rack slots vs network path)
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const x = c * tileW;
      const y = r * tileH;
      const path = isPathCell(c, r);

      if (path) {
        ctx.fillStyle = theme.surface;
        ctx.fillRect(x, y, tileW, tileH);
        ctx.save();
        ctx.globalAlpha = theme.isDark ? 0.2 : 0.14;
        ctx.fillStyle = theme.primarySoft;
        ctx.fillRect(x + 1, y + 1, tileW - 2, tileH - 2);
        ctx.restore();
      } else {
        ctx.fillStyle = theme.surfaceElevated;
        drawRoundedRect(ctx, x + 2.5, y + 2.5, tileW - 5, tileH - 5, Math.max(4, tile * 0.12));
        ctx.fill();

        ctx.strokeStyle = theme.borderStrong;
        ctx.save();
        ctx.globalAlpha = theme.isDark ? 0.42 : 0.34;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();

        // Subtle rack center dot indicating buildable socket
        ctx.save();
        ctx.globalAlpha = theme.isDark ? 0.34 : 0.3;
        ctx.fillStyle = theme.muted;
        ctx.beginPath();
        ctx.arc(x + tileW * 0.5, y + tileH * 0.5, Math.max(1.5, tile * 0.042), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // 3. Continuous network data-bus line & directional flow markers
  drawNetworkBus(ctx, tileW, tileH, tile, engine, theme);

  // 4. Ingress Gateway & Core Server Rack nodes
  drawEndpointNodes(ctx, tileW, tileH, tile, engine, theme);

  // 5. Hover / Selected cell & tower range ring
  drawSelectionOverlays(ctx, tileW, tileH, tile, engine, theme);

  // 6. Expanding rings (disabled in reduced motion)
  if (!engine.reducedMotion) {
    for (const ring of engine.rings) {
      const progress = 1 - ring.life / ring.maxLife;
      const radius = ring.maxRadius * tile * (0.25 + progress * 0.75);
      const ink = resolveRoleInk(theme, ring.colorRole);
      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - progress) * 0.65);
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(1.6, tile * 0.055);
      ctx.beginPath();
      ctx.arc(ring.x * tileW, ring.y * tileH, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = Math.max(0, (1 - progress) * 0.14);
      ctx.fillStyle = ink;
      ctx.fill();
      ctx.restore();
    }
  }

  // 7. Defense Towers
  for (const tower of engine.towers) {
    drawTower(
      ctx,
      tower,
      tileW,
      tileH,
      tile,
      engine.selectedTowerId === tower.id,
      engine.reducedMotion,
      theme,
    );
  }

  // 8. Beams / Arcs (disabled in reduced motion)
  if (!engine.reducedMotion) {
    for (const beam of engine.beams) {
      const alpha = Math.max(0, beam.life / beam.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.92;
      ctx.strokeStyle = resolveRoleInk(theme, beam.colorRole);
      ctx.lineWidth = beam.width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(beam.x1 * tileW, beam.y1 * tileH);
      ctx.lineTo(beam.x2 * tileW, beam.y2 * tileH);
      ctx.stroke();

      ctx.globalAlpha = alpha * 0.65;
      ctx.strokeStyle = theme.surface;
      ctx.lineWidth = Math.max(1, beam.width * 0.34);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 9. Enemies
  for (const enemy of engine.enemies) {
    drawEnemy(ctx, enemy, tileW, tileH, tile, engine.reducedMotion, theme);
  }

  // 10. Projectiles (Nginx shards — high-contrast secondaryInk with surface outline)
  for (const p of engine.projectiles) {
    const px = p.x * tileW;
    const py = p.y * tileH;
    ctx.save();
    ctx.fillStyle = theme.secondaryInk;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(4.5, tile * 0.115), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = theme.surface;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  // 11. Particles & Floating bounty texts (skipped in reduced motion)
  if (!engine.reducedMotion) {
    for (const pt of engine.particles) {
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.fillStyle = resolveRoleInk(theme, pt.colorRole);
      ctx.beginPath();
      ctx.arc(pt.x * tileW, pt.y * tileH, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.font = `700 ${Math.max(11, Math.round(tile * 0.23))}px ${theme.fontMono}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ft of engine.floatingTexts) {
      const alpha = Math.max(0, ft.life / ft.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = resolveRoleInk(theme, ft.colorRole);
      ctx.fillText(ft.text, ft.x * tileW, ft.y * tileH);
    }
    ctx.restore();
  }

  ctx.restore();
}

function drawNetworkBus(
  ctx: CanvasRenderingContext2D,
  tileW: number,
  tileH: number,
  tile: number,
  engine: TowerDefenseEngine,
  theme: CanvasThemePalette,
): void {
  ctx.save();
  ctx.beginPath();
  PATH_WAYPOINTS.forEach((wp, idx) => {
    const x = (wp.col + 0.5) * tileW;
    const y = (wp.row + 0.5) * tileH;
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });

  // Outer conduit track
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = theme.borderStrong;
  ctx.globalAlpha = theme.isDark ? 0.42 : 0.34;
  ctx.lineWidth = tile * 0.42;
  ctx.stroke();

  // Inner signal wire uses primaryInk for >= 3:1 contrast on every light/dark palette
  ctx.globalAlpha = theme.isDark ? 0.88 : 0.85;
  ctx.strokeStyle = theme.primaryInk;
  ctx.lineWidth = Math.max(2.2, tile * 0.068);
  ctx.setLineDash([tile * 0.24, tile * 0.22]);
  ctx.lineDashOffset = engine.reducedMotion ? 0 : -engine.elapsed * tile * 1.15;
  ctx.stroke();
  ctx.setLineDash([]);

  // Directional chevrons in high-contrast primaryInk
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = theme.primaryInk;
  ctx.lineWidth = Math.max(1.8, tile * 0.052);
  for (let i = 0; i < PATH_WAYPOINTS.length - 1; i++) {
    const a = PATH_WAYPOINTS[i];
    const b = PATH_WAYPOINTS[i + 1];
    const ax = (a.col + 0.5) * tileW;
    const ay = (a.row + 0.5) * tileH;
    const bx = (b.col + 0.5) * tileW;
    const by = (b.row + 0.5) * tileH;
    const angle = Math.atan2(by - ay, bx - ax);
    const segLen = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(1, Math.floor(segLen / (tile * 2.6)));
    for (let s = 1; s <= steps; s++) {
      const t = s / (steps + 1);
      const mx = ax + (bx - ax) * t;
      const my = ay + (by - ay) * t;
      const sz = tile * 0.13;
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(-sz * 0.6, -sz * 0.75);
      ctx.lineTo(sz * 0.65, 0);
      ctx.lineTo(-sz * 0.6, sz * 0.75);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawEndpointNodes(
  ctx: CanvasRenderingContext2D,
  tileW: number,
  tileH: number,
  tile: number,
  engine: TowerDefenseEngine,
  theme: CanvasThemePalette,
): void {
  const ingress = PATH_WAYPOINTS[0];
  const core = PATH_WAYPOINTS[PATH_WAYPOINTS.length - 1];

  // Ingress gateway — high-contrast accentInk stroke & text over surface/accentSoft
  const ix = ingress.col * tileW;
  const iy = ingress.row * tileH;
  ctx.save();
  drawRoundedRect(ctx, ix + 3.5, iy + 3.5, tileW - 7, tileH - 7, Math.max(6, tile * 0.16));
  ctx.fillStyle = theme.accentSoft;
  ctx.fill();
  ctx.strokeStyle = theme.accentInk;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.fillStyle = theme.accentInk;
  ctx.font = `700 ${Math.max(10, Math.round(tile * 0.22))}px ${theme.fontMono}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('IN', ix + tileW * 0.5, iy + tileH * 0.39);
  ctx.font = `700 ${Math.max(9, Math.round(tile * 0.17))}px ${theme.fontSans}`;
  ctx.fillText('入口', ix + tileW * 0.5, iy + tileH * 0.71);
  ctx.restore();

  // Core Server Rack — high-contrast primaryInk/warning/danger stroke & text
  const cx = core.col * tileW;
  const cy = core.row * tileH;
  const hpRatio = engine.hp / engine.maxHp;
  const coreInk =
    hpRatio <= 0.35 ? theme.danger : hpRatio <= 0.65 ? theme.warning : theme.primaryInk;
  const coreFill = hpRatio <= 0.35 ? theme.surface : theme.primarySoft;

  ctx.save();
  drawRoundedRect(ctx, cx + 3.5, cy + 3.5, tileW - 7, tileH - 7, Math.max(6, tile * 0.18));
  ctx.fillStyle = coreFill;
  ctx.fill();
  ctx.strokeStyle = coreInk;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.fillStyle = coreInk;
  ctx.font = `700 ${Math.max(10, Math.round(tile * 0.2))}px ${theme.fontMono}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CORE', cx + tileW * 0.5, cy + tileH * 0.39);
  ctx.font = `700 ${Math.max(9, Math.round(tile * 0.185))}px ${theme.fontMono}`;
  ctx.fillText(`${engine.hp}HP`, cx + tileW * 0.5, cy + tileH * 0.72);
  ctx.restore();
}

function drawSelectionOverlays(
  ctx: CanvasRenderingContext2D,
  tileW: number,
  tileH: number,
  tile: number,
  engine: TowerDefenseEngine,
  theme: CanvasThemePalette,
): void {
  // Range preview for selected existing tower — high-contrast *-ink outline
  if (engine.selectedTowerId !== null) {
    const tower = engine.towers.find(t => t.id === engine.selectedTowerId);
    if (tower) {
      const def = TOWER_DEFINITIONS[tower.type];
      const stats = def.levels[tower.level - 1];
      const cx = (tower.col + 0.5) * tileW;
      const cy = (tower.row + 0.5) * tileH;
      const roleInk = resolveRoleInk(theme, def.colorToken);

      ctx.save();
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = roleInk;
      ctx.beginPath();
      ctx.arc(cx, cy, stats.range * tile, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.88;
      ctx.strokeStyle = roleInk;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  // Hover or selected empty buildable cell highlight + blueprint range preview
  const previewCell =
    engine.selectedCell && !engine.selectedTowerId ? engine.selectedCell : engine.hoverCell;

  if (
    previewCell &&
    isBuildableCell(previewCell.col, previewCell.row) &&
    !engine.findTowerAt(previewCell.col, previewCell.row)
  ) {
    const x = previewCell.col * tileW;
    const y = previewCell.row * tileH;
    const armedDef = engine.armedTowerType ? TOWER_DEFINITIONS[engine.armedTowerType] : null;
    const accentInk = armedDef ? resolveRoleInk(theme, armedDef.colorToken) : theme.primaryInk;
    const canAfford = armedDef ? engine.compute >= armedDef.cost : true;
    const strokeInk = canAfford ? accentInk : theme.danger;

    ctx.save();
    drawRoundedRect(ctx, x + 3, y + 3, tileW - 6, tileH - 6, Math.max(5, tile * 0.14));
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = strokeInk;
    ctx.fill();

    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = strokeInk;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    if (armedDef) {
      const range = armedDef.levels[0].range * tile;
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = strokeInk;
      ctx.beginPath();
      ctx.arc(x + tileW * 0.5, y + tileH * 0.5, range, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.68;
      ctx.strokeStyle = strokeInk;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }
}

function drawTower(
  ctx: CanvasRenderingContext2D,
  tower: TowerInstance,
  tileW: number,
  tileH: number,
  tile: number,
  selected: boolean,
  reducedMotion: boolean,
  theme: CanvasThemePalette,
): void {
  const def = TOWER_DEFINITIONS[tower.type];
  const roleColor = resolveRoleColor(theme, def.colorToken);
  const roleInk = resolveRoleInk(theme, def.colorToken);
  const roleSoft = resolveRoleSoft(theme, def.colorToken);

  const cx = (tower.col + 0.5) * tileW;
  const cy = (tower.row + 0.5) * tileH;
  const x = tower.col * tileW;
  const y = tower.row * tileH;
  const pulseScale = !reducedMotion && tower.pulseTimer > 0 ? 1 + tower.pulseTimer * 0.22 : 1;

  ctx.save();

  // Base platform: soft fill + high-contrast *-ink border (text when selected)
  drawRoundedRect(ctx, x + 4, y + 4, tileW - 8, tileH - 8, Math.max(6, tile * 0.16));
  ctx.fillStyle = roleSoft;
  ctx.fill();
  ctx.strokeStyle = selected ? theme.text : roleInk;
  ctx.lineWidth = selected ? 2.6 : 1.9;
  ctx.stroke();

  // Subtle decorative brand accent bar at top of tile using roleColor
  ctx.save();
  ctx.globalAlpha = 0.65;
  ctx.fillStyle = roleColor;
  drawRoundedRect(ctx, x + tileW * 0.28, y + 6.5, tileW * 0.44, Math.max(2.5, tile * 0.06), 2);
  ctx.fill();
  ctx.restore();

  // Tower emblem: filled with high-contrast *-ink, crisp surface outline & internal turret glyph
  // Guarantees >= 4.5:1 contrast even on light pastel palettes like cupcake-synthwave
  ctx.save();
  ctx.translate(cx, cy - tile * 0.02);
  ctx.scale(pulseScale, pulseScale);

  const r = tile * 0.265;
  ctx.fillStyle = roleInk;
  ctx.strokeStyle = theme.surface;
  ctx.lineWidth = 1.8;

  if (tower.type === 'waf') {
    // Shield hexagon + barrel indicator
    drawPolygon(ctx, 0, 0, r, 6, -Math.PI / 6);
    ctx.fill();
    ctx.stroke();

    ctx.rotate(tower.angle);
    ctx.strokeStyle = theme.surface;
    ctx.lineWidth = Math.max(2.2, tile * 0.065);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r * 1.15, 0);
    ctx.stroke();
  } else if (tower.type === 'cdn') {
    // Edge cache node: concentric diamond + inner core
    drawPolygon(ctx, 0, 0, r * 1.06, 4, 0);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = theme.surface;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
    ctx.fill();
  } else if (tower.type === 'nginx') {
    // Load balancer: twin-bar turret circle
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.rotate(tower.angle);
    ctx.fillStyle = theme.surface;
    ctx.fillRect(0, -r * 0.38, r * 1.05, r * 0.26);
    ctx.fillRect(0, r * 0.12, r * 1.05, r * 0.26);
  } else {
    // Circuit breaker: octagon + lightning bolt core
    drawPolygon(ctx, 0, 0, r * 1.04, 8, Math.PI / 8);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = theme.surface;
    ctx.lineWidth = Math.max(2, tile * 0.058);
    ctx.beginPath();
    ctx.moveTo(-r * 0.36, -r * 0.36);
    ctx.lineTo(r * 0.12, 0);
    ctx.lineTo(-r * 0.16, 0);
    ctx.lineTo(r * 0.36, r * 0.36);
    ctx.stroke();
  }
  ctx.restore();

  // Level pips along bottom of tile in high-contrast *-ink
  const pipCount = tower.level;
  const pipRadius = Math.max(2.4, tile * 0.055);
  const pipSpacing = pipRadius * 2.9;
  const startX = cx - ((pipCount - 1) * pipSpacing) / 2;
  const pipY = y + tileH - Math.max(7.5, tile * 0.145);

  for (let i = 0; i < pipCount; i++) {
    ctx.fillStyle = roleInk;
    ctx.beginPath();
    ctx.arc(startX + i * pipSpacing, pipY, pipRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawEnemy(
  ctx: CanvasRenderingContext2D,
  enemy: EnemyInstance,
  tileW: number,
  tileH: number,
  tile: number,
  reducedMotion: boolean,
  theme: CanvasThemePalette,
): void {
  const cx = enemy.x * tileW;
  const cy = enemy.y * tileH;
  const r = enemy.radius * tile;
  const def = ENEMY_DEFINITIONS[enemy.type];

  ctx.save();

  // Slow aura ring (CDN effect — infoInk for consistent contrast)
  if (enemy.slowTimer > 0) {
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = theme.infoInk;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Armor-break ring (Circuit breaker debuff — accentInk)
  if (enemy.armorBreakTimer > 0) {
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = theme.accentInk;
    ctx.lineWidth = 1.9;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Boss shield shell — infoInk ring + subtle fill
  if (enemy.shield > 0) {
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = theme.infoInk;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.38, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = theme.infoInk;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // High-contrast body color for all 18 palette combinations
  let bodyColor = theme.danger;
  if (enemy.type === 'crawler404') bodyColor = theme.warning;
  else if (enemy.type === 'ddosFlood') bodyColor = theme.danger;
  else if (enemy.type === 'slowQuery') bodyColor = theme.secondaryInk;
  else if (enemy.type === 'memLeakBoss') bodyColor = theme.danger;

  if (!reducedMotion && enemy.hitFlashTimer > 0) {
    bodyColor = theme.text;
  }

  ctx.fillStyle = bodyColor;
  ctx.strokeStyle = theme.surface;
  ctx.lineWidth = enemy.isBoss ? 2.4 : 1.8;

  if (enemy.type === 'crawler404') {
    drawPolygon(ctx, cx, cy, r, 4, 0);
    ctx.fill();
    ctx.stroke();
  } else if (enemy.type === 'ddosFlood') {
    drawPolygon(ctx, cx, cy, r * 1.08, 3, -Math.PI / 2);
    ctx.fill();
    ctx.stroke();
  } else if (enemy.type === 'slowQuery') {
    drawPolygon(ctx, cx, cy, r, 6, 0);
    ctx.fill();
    ctx.stroke();
  } else {
    drawPolygon(ctx, cx, cy, r, 8, Math.PI / 8);
    ctx.fill();
    ctx.stroke();
  }

  // Crisp code badge inside larger enemies / Boss (surface on high-contrast ink body => >= 4.5:1)
  if (tile >= 34 && (enemy.isBoss || enemy.type === 'slowQuery')) {
    ctx.fillStyle = theme.surface;
    ctx.font = `700 ${Math.max(9, Math.round(tile * (enemy.isBoss ? 0.19 : 0.16)))}px ${theme.fontMono}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(def.code, cx, cy + 0.5);
  }

  // Health bar (and Shield bar for Boss) — high-contrast surface track with text outline
  const barW = Math.max(tile * (enemy.isBoss ? 0.88 : 0.64), 22);
  const barH = enemy.isBoss ? 5 : 4;
  const barX = cx - barW / 2;
  const barY = cy - r - (enemy.maxShield > 0 ? 14 : 10);

  ctx.fillStyle = theme.surface;
  drawRoundedRect(ctx, barX - 1, barY - 1, barW + 2, barH + 2, 2);
  ctx.fill();
  ctx.strokeStyle = theme.borderStrong;
  ctx.lineWidth = 1;
  ctx.stroke();

  const hpPct = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));
  ctx.fillStyle = hpPct > 0.5 ? theme.success : hpPct > 0.25 ? theme.warning : theme.danger;
  ctx.fillRect(barX, barY, barW * hpPct, barH);

  if (enemy.maxShield > 0 && enemy.shield > 0) {
    const shY = barY + barH + 2.5;
    const shPct = Math.max(0, Math.min(1, enemy.shield / enemy.maxShield));
    ctx.fillStyle = theme.surface;
    ctx.fillRect(barX - 1, shY - 1, barW + 2, 4.5);
    ctx.strokeStyle = theme.borderStrong;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(barX - 1, shY - 1, barW + 2, 4.5);
    ctx.fillStyle = theme.infoInk;
    ctx.fillRect(barX, shY, barW * shPct, 2.5);
  }

  ctx.restore();
}
