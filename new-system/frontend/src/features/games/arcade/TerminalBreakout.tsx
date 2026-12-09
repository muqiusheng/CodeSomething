import {useCallback, useEffect, useRef, useState} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Terminal,
  Trophy,
  Zap,
} from 'lucide-react';
import {type PaletteId, type ResolvedTheme} from '../../../theme/theme';
import {
  ARCADE_STORAGE_KEYS,
  isInteractiveKeyTarget,
  readNumberRecord,
  saveBestNumber,
} from './arcadeStorage';

type BreakoutPhase = 'ready' | 'playing' | 'paused' | 'stage-clear' | 'victory' | 'gameover';
type BrickKind = 'todo' | 'legacy' | 'debt' | 'alert';
type PowerUpKind = 'wide' | 'slow' | 'life';
type Rgb = [number, number, number];

type PairedColor = {
  fill: string;
  text: string;
  stroke: string;
};

type Brick = {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  kind: BrickKind;
  label: string;
  compactLabel: string;
  points: number;
};

type PowerUp = {
  x: number;
  y: number;
  vy: number;
  kind: PowerUpKind;
  label: string;
};

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  colorKey: 'mint' | 'accent' | 'danger' | 'secondary';
};

type CanvasPalette = {
  bg: string;
  gridLine: string;
  text: string;
  muted: string;
  mint: string;
  secondary: string;
  accent: string;
  danger: string;
  paddleNormal: PairedColor;
  paddleWide: PairedColor;
  bricks: {
    todo: PairedColor;
    legacy: PairedColor;
    debtFull: PairedColor;
    debtCracked: PairedColor;
    alert: PairedColor;
  };
  powerUps: Record<PowerUpKind, PairedColor>;
};

type HudState = {
  phase: BreakoutPhase;
  level: number;
  levelName: string;
  score: number;
  bestScore: number;
  lives: number;
  wideRemaining: number;
  slowRemaining: number;
  bricksLeft: number;
};

const CANVAS_W = 640;
const CANVAS_H = 420;
const PADDLE_BASE_W = 108;
const PADDLE_H = 14;
const PADDLE_Y = CANVAS_H - 30;
const BALL_R = 7;
const MAX_LIVES = 5;

const LEVELS: readonly {name: string; speed: number; layout: readonly string[]}[] = [
  {
    name: 'Lv.1 Legacy Monolith',
    speed: 315,
    layout: [
      'A.LLLL.A',
      'LTTTTTTL',
      'TTATATTT',
      'TTTTTTTT',
    ],
  },
  {
    name: 'Lv.2 Microservice Maze',
    speed: 350,
    layout: [
      'DADADADA',
      'LDTTTTDL',
      'AL.DD.LA',
      'TTLLLLTT',
      'T.TATT.T',
    ],
  },
  {
    name: 'Lv.3 Prod Incident Night',
    speed: 385,
    layout: [
      'DDAADDAA',
      'ADLLLLDA',
      'LADDADAL',
      'TLAALTLA',
      'DTTTTTTD',
    ],
  },
];

function buildBricks(levelIndex: number): Brick[] {
  const def = LEVELS[levelIndex % LEVELS.length];
  const rows = def.layout.map(line => line.split(''));
  const cols = rows[0]?.length ?? 8;
  const padX = 20;
  const topY = 46;
  const gap = 7;
  const totalW = CANVAS_W - padX * 2;
  const brickW = (totalW - gap * (cols - 1)) / cols;
  const brickH = 26;

  const bricks: Brick[] = [];
  rows.forEach((cells, r) => {
    cells.forEach((code, c) => {
      if (code === '.' || code === ' ') return;
      let kind: BrickKind = 'todo';
      let hp = 1;
      let label = 'TODO';
      let compactLabel = 'TODO';
      let points = 100;

      if (code === 'L') {
        kind = 'legacy';
        hp = 1;
        label = 'LEGACY';
        compactLabel = 'OLD';
        points = 140;
      } else if (code === 'D') {
        kind = 'debt';
        hp = 2;
        label = 'DEBT';
        compactLabel = 'DBT';
        points = 220;
      } else if (code === 'A') {
        kind = 'alert';
        hp = 1;
        label = 'P0!';
        compactLabel = 'P0';
        points = 260;
      }

      bricks.push({
        x: padX + c * (brickW + gap),
        y: topY + r * (brickH + gap),
        w: brickW,
        h: brickH,
        hp,
        maxHp: hp,
        kind,
        label,
        compactLabel,
        points,
      });
    });
  });

  return bricks;
}

// Color sampling & WCAG contrast guarantee across all 18 (9 palettes x light/dark) combinations.
let samplerCtx: CanvasRenderingContext2D | null = null;
function getSamplerCtx(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!samplerCtx) {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    samplerCtx = c.getContext('2d', {willReadFrequently: true});
  }
  return samplerCtx;
}

function cssColorToRgb(color: string, fallback: Rgb): Rgb {
  const ctx = getSamplerCtx();
  if (!ctx) return fallback;
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = `rgb(${fallback[0]}, ${fallback[1]}, ${fallback[2]})`;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const data = ctx.getImageData(0, 0, 1, 1).data;
  return [data[0], data[1], data[2]];
}

function rgbToCss([r, g, b]: Rgb): string {
  return `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
}

function mixRgb(a: Rgb, b: Rgb, ratio: number): Rgb {
  const t = Math.max(0, Math.min(1, ratio));
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function relativeLuminance([r, g, b]: Rgb): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrastRatio(a: Rgb, b: Rgb): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

const DARK_INK: Rgb = [9, 13, 18];
const LIGHT_INK: Rgb = [250, 252, 255];

/**
 * Guarantees a fill color has >= minBgRatio contrast against the dark terminal canvas,
 * and pairs it with a crisp ink color having >= 5.0:1 WCAG AA/AAA text contrast.
 */
function buildAccessiblePair(baseRgb: Rgb, bgRgb: Rgb, minBgRatio = 4.6): PairedColor {
  let fill = baseRgb;

  // Step 1: lift luminance against dark terminal bg so brick/paddle/powerup silhouette pops (>= 4.6:1).
  for (let step = 1; step <= 16 && contrastRatio(fill, bgRgb) < minBgRatio; step++) {
    fill = mixRgb(baseRgb, LIGHT_INK, step * 0.06);
  }

  // Step 2: choose the higher-contrast text color (dark ink vs light ink).
  let darkRatio = contrastRatio(fill, DARK_INK);
  let lightRatio = contrastRatio(fill, LIGHT_INK);

  // If the fill sits in the mid-luminance dead zone where neither ink hits 5.0:1,
  // nudge it upward toward light pastel (since dark terminal bg stays high contrast) so dark ink hits >= 5.2:1.
  if (Math.max(darkRatio, lightRatio) < 5.0) {
    let candidate = fill;
    for (let step = 1; step <= 16; step++) {
      candidate = mixRgb(fill, LIGHT_INK, step * 0.06);
      if (contrastRatio(candidate, DARK_INK) >= 5.2 && contrastRatio(candidate, bgRgb) >= minBgRatio) {
        fill = candidate;
        break;
      }
    }
    darkRatio = contrastRatio(fill, DARK_INK);
    lightRatio = contrastRatio(fill, LIGHT_INK);
  }

  const textRgb = darkRatio >= lightRatio ? DARK_INK : LIGHT_INK;
  const strokeRgb = contrastRatio(LIGHT_INK, fill) >= 2.2 ? mixRgb(fill, LIGHT_INK, 0.55) : mixRgb(fill, DARK_INK, 0.45);

  return {
    fill: rgbToCss(fill),
    text: rgbToCss(textRgb),
    stroke: rgbToCss(strokeRgb),
  };
}

function readCanvasPalette(probe: HTMLElement | null): CanvasPalette {
  const resolveRgb = (cssExpr: string, fallback: Rgb): Rgb => {
    if (!probe) return fallback;
    probe.style.color = '';
    probe.style.color = cssExpr;
    const computed = getComputedStyle(probe).color;
    if (!computed || computed === 'rgba(0, 0, 0, 0)') return fallback;
    return cssColorToRgb(computed, fallback);
  };

  let bgRgb = resolveRgb('var(--code-bg)', [22, 36, 32]);
  // Ensure terminal canvas stays unmistakably dark enough for luminous terminal readability.
  if (relativeLuminance(bgRgb) > 0.12) {
    bgRgb = mixRgb(bgRgb, DARK_INK, 0.65);
  }

  const rawText = resolveRgb('var(--code-text)', [242, 245, 247]);
  const textRgb = contrastRatio(rawText, bgRgb) >= 7 ? rawText : LIGHT_INK;
  const rawMuted = resolveRgb('var(--code-muted)', [180, 194, 203]);
  const mutedRgb = contrastRatio(rawMuted, bgRgb) >= 4.8 ? rawMuted : mixRgb(rawMuted, LIGHT_INK, 0.45);

  const primaryRgb = resolveRgb('var(--primary)', [16, 185, 129]);
  const secondaryRgb = resolveRgb('var(--secondary)', [56, 189, 248]);
  const accentRgb = resolveRgb('var(--accent)', [251, 191, 36]);
  const warningRgb = resolveRgb('var(--warning)', [253, 224, 71]);
  const dangerRgb = resolveRgb('var(--danger)', [248, 113, 113]);
  const mintRgb = resolveRgb('var(--code-mint)', [142, 233, 205]);

  const todoPair = buildAccessiblePair(primaryRgb, bgRgb, 4.8);
  const legacyPair = buildAccessiblePair(secondaryRgb, bgRgb, 4.8);
  const debtFullPair = buildAccessiblePair(accentRgb, bgRgb, 5.0);
  const debtCrackedPair = buildAccessiblePair(mixRgb(warningRgb, LIGHT_INK, 0.3), bgRgb, 6.2);
  const alertPair = buildAccessiblePair(dangerRgb, bgRgb, 5.0);

  const paddleNormal = buildAccessiblePair(mintRgb, bgRgb, 6.0);
  const paddleWide = buildAccessiblePair(accentRgb, bgRgb, 5.5);

  const widePowerUp = buildAccessiblePair(mintRgb, bgRgb, 5.5);
  const slowPowerUp = buildAccessiblePair(secondaryRgb, bgRgb, 5.2);
  const lifePowerUp = buildAccessiblePair(dangerRgb, bgRgb, 5.2);

  const gridRgb = mixRgb(bgRgb, LIGHT_INK, 0.1);

  return {
    bg: rgbToCss(bgRgb),
    gridLine: rgbToCss(gridRgb),
    text: rgbToCss(textRgb),
    muted: rgbToCss(mutedRgb),
    mint: paddleNormal.fill,
    secondary: legacyPair.fill,
    accent: debtFullPair.fill,
    danger: alertPair.fill,
    paddleNormal,
    paddleWide,
    bricks: {
      todo: todoPair,
      legacy: legacyPair,
      debtFull: debtFullPair,
      debtCracked: debtCrackedPair,
      alert: alertPair,
    },
    powerUps: {
      wide: widePowerUp,
      slow: slowPowerUp,
      life: lifePowerUp,
    },
  };
}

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

export function TerminalBreakout({
  theme,
  paletteId,
  reducedMotion,
  resetVersion = 0,
  onRecordChange,
}: {
  theme: ResolvedTheme;
  paletteId: PaletteId;
  reducedMotion: boolean;
  resetVersion?: number;
  onRecordChange?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const probeRef = useRef<HTMLSpanElement | null>(null);
  const paletteRef = useRef<CanvasPalette>(readCanvasPalette(null));
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;

  const onRecordChangeRef = useRef(onRecordChange);
  onRecordChangeRef.current = onRecordChange;

  const [hud, setHud] = useState<HudState>(() => ({
    phase: 'ready',
    level: 1,
    levelName: LEVELS[0].name,
    score: 0,
    bestScore: readNumberRecord(ARCADE_STORAGE_KEYS.breakoutBest),
    lives: 3,
    wideRemaining: 0,
    slowRemaining: 0,
    bricksLeft: buildBricks(0).length,
  }));

  const stateRef = useRef({
    phase: 'ready' as BreakoutPhase,
    levelIndex: 0,
    loopCount: 0,
    score: 0,
    bestScore: readNumberRecord(ARCADE_STORAGE_KEYS.breakoutBest),
    lives: 3,
    paddleX: (CANVAS_W - PADDLE_BASE_W) / 2,
    paddleW: PADDLE_BASE_W,
    ballX: CANVAS_W / 2,
    ballY: PADDLE_Y - BALL_R - 1,
    ballVx: 0,
    ballVy: 0,
    bricks: buildBricks(0),
    powerUps: [] as PowerUp[],
    particles: [] as Particle[],
    trail: [] as {x: number; y: number}[],
    wideTimer: 0,
    slowTimer: 0,
    shakeTime: 0,
    moveLeft: false,
    moveRight: false,
    pointerActive: false,
    activePointerId: null as number | null,
    lastHudSync: 0,
  });

  const syncHud = useCallback((force = false) => {
    const s = stateRef.current;
    const now = performance.now();
    if (!force && now - s.lastHudSync < 120) return;
    s.lastHudSync = now;
    const baseName = LEVELS[s.levelIndex % LEVELS.length].name;
    const levelName = s.loopCount > 0 ? `${baseName} (周目 ${s.loopCount + 1})` : baseName;
    setHud({
      phase: s.phase,
      level: s.levelIndex + 1 + s.loopCount * LEVELS.length,
      levelName,
      score: s.score,
      bestScore: s.bestScore,
      lives: s.lives,
      wideRemaining: Math.ceil(s.wideTimer),
      slowRemaining: Math.ceil(s.slowTimer),
      bricksLeft: s.bricks.length,
    });
  }, []);

  const clearInputControls = useCallback(() => {
    const s = stateRef.current;
    s.moveLeft = false;
    s.moveRight = false;
    s.pointerActive = false;
    const pointerId = s.activePointerId;
    s.activePointerId = null;
    if (pointerId !== null) {
      const canvas = canvasRef.current;
      try {
        if (canvas?.hasPointerCapture?.(pointerId)) {
          canvas.releasePointerCapture(pointerId);
        }
      } catch {
        // Ignore if capture was already released by the browser.
      }
    }
  }, []);

  const currentBaseSpeed = () => {
    const s = stateRef.current;
    const base = LEVELS[s.levelIndex % LEVELS.length].speed + s.loopCount * 28;
    return s.slowTimer > 0 ? base * 0.72 : base;
  };

  const resetBallOnPaddle = useCallback(() => {
    const s = stateRef.current;
    s.paddleW = s.wideTimer > 0 ? Math.round(PADDLE_BASE_W * 1.45) : PADDLE_BASE_W;
    s.paddleX = Math.max(8, Math.min(CANVAS_W - s.paddleW - 8, s.paddleX));
    s.ballX = s.paddleX + s.paddleW / 2;
    s.ballY = PADDLE_Y - BALL_R - 1;
    s.ballVx = 0;
    s.ballVy = 0;
    s.trail = [];
  }, []);

  const loadLevel = useCallback((levelIdx: number, loopCount: number, keepScore: boolean) => {
    clearInputControls();
    const s = stateRef.current;
    s.levelIndex = levelIdx;
    s.loopCount = loopCount;
    if (!keepScore) {
      s.score = 0;
      s.lives = 3;
    }
    s.wideTimer = 0;
    s.slowTimer = 0;
    s.paddleW = PADDLE_BASE_W;
    s.paddleX = (CANVAS_W - PADDLE_BASE_W) / 2;
    s.bricks = buildBricks(levelIdx);
    s.powerUps = [];
    s.particles = [];
    s.trail = [];
    s.shakeTime = 0;
    s.phase = 'ready';
    resetBallOnPaddle();
    syncHud(true);
  }, [clearInputControls, resetBallOnPaddle, syncHud]);

  const launchBall = useCallback(() => {
    const s = stateRef.current;
    if (s.phase !== 'ready') return;
    const speed = currentBaseSpeed();
    let offset = Math.random() * 0.56 - 0.28;
    if (Math.abs(offset) < 0.12) offset = offset < 0 ? -0.16 : 0.16;
    const angle = -Math.PI / 2 + offset;
    s.ballVx = Math.cos(angle) * speed;
    s.ballVy = Math.sin(angle) * speed;
    s.phase = 'playing';
    syncHud(true);
  }, [syncHud]);

  const togglePauseOrLaunch = useCallback(() => {
    const s = stateRef.current;
    if (s.phase === 'ready') {
      launchBall();
    } else if (s.phase === 'playing') {
      s.phase = 'paused';
      clearInputControls();
      syncHud(true);
    } else if (s.phase === 'paused') {
      s.phase = 'playing';
      syncHud(true);
    } else if (s.phase === 'stage-clear') {
      loadLevel(s.levelIndex + 1, s.loopCount, true);
    } else if (s.phase === 'victory') {
      loadLevel(0, s.loopCount + 1, true);
    } else if (s.phase === 'gameover') {
      loadLevel(0, 0, false);
    }
  }, [clearInputControls, launchBall, loadLevel, syncHud]);

  const restartFullGame = useCallback(() => {
    loadLevel(0, 0, false);
  }, [loadLevel]);

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const s = stateRef.current;
    const pal = paletteRef.current;
    const reduced = reducedMotionRef.current;
    const compactCanvas = canvas.getBoundingClientRect().width > 0 && canvas.getBoundingClientRect().width < 460;

    ctx.save();

    if (!reduced && s.shakeTime > 0) {
      const mag = Math.min(5, s.shakeTime * 30);
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    // Terminal background.
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle terminal coordinate grid.
    ctx.strokeStyle = pal.gridLine;
    ctx.lineWidth = 1;
    for (let x = 32; x < CANVAS_W; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, CANVAS_H);
      ctx.stroke();
    }
    for (let y = 32; y < CANVAS_H; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(CANVAS_W, y + 0.5);
      ctx.stroke();
    }

    // Top prompt line inside canvas.
    ctx.font = compactCanvas
      ? '700 13px "JetBrains Mono", Consolas, monospace'
      : '600 12px "JetBrains Mono", Consolas, monospace';
    ctx.fillStyle = pal.muted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`$ stage=${s.levelIndex + 1} left=${s.bricks.length}`, 16, 22);
    ctx.textAlign = 'right';
    ctx.fillStyle = pal.mint;
    ctx.fillText(`SCORE ${String(s.score).padStart(5, '0')}`, CANVAS_W - 16, 22);

    // Bricks with guaranteed accessible color pairs & readable labels.
    for (const brick of s.bricks) {
      let pair = pal.bricks.todo;
      if (brick.kind === 'legacy') pair = pal.bricks.legacy;
      else if (brick.kind === 'debt') pair = brick.hp > 1 ? pal.bricks.debtFull : pal.bricks.debtCracked;
      else if (brick.kind === 'alert') pair = pal.bricks.alert;

      drawRoundedRect(ctx, brick.x, brick.y, brick.w, brick.h, 5);
      ctx.fillStyle = pair.fill;
      ctx.fill();
      ctx.lineWidth = brick.hp > 1 ? 2.2 : 1.2;
      ctx.strokeStyle = pair.stroke;
      ctx.stroke();

      // Crack glyph on damaged armored bricks.
      if (brick.maxHp > 1 && brick.hp === 1) {
        ctx.strokeStyle = pair.text;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(brick.x + 8, brick.y + 4);
        ctx.lineTo(brick.x + 14, brick.y + brick.h * 0.52);
        ctx.lineTo(brick.x + 10, brick.y + brick.h - 4);
        ctx.stroke();
      }

      ctx.fillStyle = pair.text;
      ctx.font = compactCanvas
        ? '700 14px "JetBrains Mono", Consolas, monospace'
        : '700 12px "JetBrains Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const baseText = compactCanvas ? brick.compactLabel : brick.label;
      const brickText = brick.hp > 1 ? `${baseText}2` : baseText;
      ctx.fillText(brickText, brick.x + brick.w / 2, brick.y + brick.h / 2 + 0.5);
    }

    // Power-ups.
    for (const item of s.powerUps) {
      const pillW = 66;
      const pillH = 24;
      const pair = pal.powerUps[item.kind];
      drawRoundedRect(ctx, item.x - pillW / 2, item.y - pillH / 2, pillW, pillH, 12);
      ctx.fillStyle = pair.fill;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = pair.stroke;
      ctx.stroke();

      ctx.fillStyle = pair.text;
      ctx.font = '700 12px "JetBrains Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.label, item.x, item.y + 0.5);
    }

    // Particles (skipped under reduced motion).
    if (!reduced) {
      for (const p of s.particles) {
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle =
          p.colorKey === 'danger'
            ? pal.danger
            : p.colorKey === 'accent'
              ? pal.accent
              : p.colorKey === 'secondary'
                ? pal.secondary
                : pal.mint;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        ctx.restore();
      }
    }

    // Ball trail (skipped under reduced motion).
    if (!reduced && s.trail.length > 0) {
      s.trail.forEach((pt, idx) => {
        const ratio = (idx + 1) / (s.trail.length + 1);
        ctx.save();
        ctx.globalAlpha = ratio * 0.35;
        ctx.fillStyle = pal.mint;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, BALL_R * (0.55 + ratio * 0.4), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    }

    // Paddle.
    const paddlePair = s.wideTimer > 0 ? pal.paddleWide : pal.paddleNormal;
    drawRoundedRect(ctx, s.paddleX, PADDLE_Y, s.paddleW, PADDLE_H, 7);
    ctx.fillStyle = paddlePair.fill;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = paddlePair.stroke;
    ctx.stroke();

    // Paddle center indicator.
    ctx.fillStyle = paddlePair.text;
    ctx.fillRect(s.paddleX + s.paddleW / 2 - 10, PADDLE_Y + 4, 20, 6);

    // Ball.
    ctx.beginPath();
    ctx.arc(s.ballX, s.ballY, BALL_R, 0, Math.PI * 2);
    ctx.fillStyle = pal.text;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = s.slowTimer > 0 ? pal.secondary : pal.mint;
    ctx.stroke();

    // Inline prompt when ready / paused.
    if (s.phase === 'ready') {
      ctx.fillStyle = pal.text;
      ctx.font = compactCanvas
        ? '700 15px "JetBrains Mono", Consolas, monospace'
        : '600 13px "JetBrains Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        compactCanvas ? '[ 点击画布或下方按钮发球 ]' : '[ 按空格或点击画布发球 · 拖动/方向键移动挡板 ]',
        CANVAS_W / 2,
        CANVAS_H - 76,
      );
    } else if (s.phase === 'paused') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.fillStyle = pal.text;
      ctx.font = '700 22px "JetBrains Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED // 已暂停', CANVAS_W / 2, CANVAS_H / 2 - 10);
      ctx.fillStyle = pal.mint;
      ctx.font = '600 13px "JetBrains Mono", Consolas, monospace';
      ctx.fillText('按空格 / 点击继续按钮恢复进程', CANVAS_W / 2, CANVAS_H / 2 + 20);
    }

    ctx.restore();
  }, []);

  // Synchronize bestScore when user clears records from hub footer.
  useEffect(() => {
    const freshBest = readNumberRecord(ARCADE_STORAGE_KEYS.breakoutBest);
    stateRef.current.bestScore = freshBest;
    syncHud(true);
  }, [resetVersion, syncHud]);

  // Immediately purge active motion effects when reducedMotion toggles on.
  useEffect(() => {
    if (reducedMotion) {
      const s = stateRef.current;
      s.particles = [];
      s.trail = [];
      s.shakeTime = 0;
      drawFrame();
    }
  }, [reducedMotion, drawFrame]);

  // Re-sample scoped CSS variables whenever local theme or palette changes.
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      paletteRef.current = readCanvasPalette(probeRef.current);
      drawFrame();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [theme, paletteId, drawFrame]);

  // Auto-pause & clear inputs on tab hide or window blur.
  useEffect(() => {
    const pauseIfPlaying = () => {
      clearInputControls();
      const s = stateRef.current;
      if (s.phase === 'playing') {
        s.phase = 'paused';
        syncHud(true);
        drawFrame();
      }
    };
    const onVisibility = () => {
      if (document.hidden) pauseIfPlaying();
    };
    window.addEventListener('blur', pauseIfPlaying);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', pauseIfPlaying);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [clearInputControls, drawFrame, syncHud]);

  // Keyboard bindings with native interactive element isolation & repeat guard.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isInteractiveKeyTarget(event.target, canvasRef.current)) {
        return;
      }
      const s = stateRef.current;
      if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
        event.preventDefault();
        s.moveLeft = true;
      } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
        event.preventDefault();
        s.moveRight = true;
      } else if (event.key === ' ') {
        event.preventDefault();
        if (event.repeat) return;
        togglePauseOrLaunch();
      } else if (event.key === 'p' || event.key === 'P') {
        event.preventDefault();
        if (event.repeat) return;
        if (s.phase === 'playing' || s.phase === 'paused') {
          togglePauseOrLaunch();
        }
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const s = stateRef.current;
      if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
        s.moveLeft = false;
      } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
        s.moveRight = false;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [togglePauseOrLaunch]);

  // Main requestAnimationFrame loop with sub-stepped collision physics & guaranteed teardown.
  useEffect(() => {
    paletteRef.current = readCanvasPalette(probeRef.current);
    let rafId = 0;
    let prevTime = performance.now();

    const spawnParticles = (x: number, y: number, kind: BrickKind) => {
      if (reducedMotionRef.current) return;
      const colorKey: Particle['colorKey'] =
        kind === 'alert' ? 'danger' : kind === 'debt' ? 'accent' : kind === 'legacy' ? 'secondary' : 'mint';
      const s = stateRef.current;
      for (let i = 0; i < 8; i++) {
        const angle = (Math.PI * 2 * i) / 8 + Math.random() * 0.4;
        const speed = 65 + Math.random() * 120;
        s.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0.35 + Math.random() * 0.2,
          maxLife: 0.55,
          size: 3 + Math.random() * 2.5,
          colorKey,
        });
      }
    };

    const maybeDropPowerUp = (brick: Brick) => {
      const chance = brick.kind === 'alert' ? 0.38 : 0.18;
      if (Math.random() > chance) return;
      const roll = Math.random();
      const kind: PowerUpKind = roll < 0.42 ? 'wide' : roll < 0.78 ? 'slow' : 'life';
      const label = kind === 'wide' ? '+WIDE' : kind === 'slow' ? 'SLOW' : '+1 HP';
      stateRef.current.powerUps.push({
        x: brick.x + brick.w / 2,
        y: brick.y + brick.h / 2,
        vy: 145,
        kind,
        label,
      });
    };

    const recordScore = (delta: number) => {
      const s = stateRef.current;
      s.score += delta;
      const updated = saveBestNumber(ARCADE_STORAGE_KEYS.breakoutBest, s.score);
      if (updated !== s.bestScore) {
        s.bestScore = updated;
        onRecordChangeRef.current?.();
      }
    };

    const step = (now: number) => {
      const dt = Math.min(0.033, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;

      const s = stateRef.current;

      if (s.phase === 'ready' || s.phase === 'playing') {
        const paddleSpeed = 440;
        if (s.moveLeft) s.paddleX -= paddleSpeed * dt;
        if (s.moveRight) s.paddleX += paddleSpeed * dt;
        s.paddleX = Math.max(8, Math.min(CANVAS_W - s.paddleW - 8, s.paddleX));
        if (s.phase === 'ready') {
          s.ballX = s.paddleX + s.paddleW / 2;
          s.ballY = PADDLE_Y - BALL_R - 1;
        }
      }

      if (s.phase === 'playing') {
        if (s.wideTimer > 0) {
          s.wideTimer = Math.max(0, s.wideTimer - dt);
          const targetW = s.wideTimer > 0 ? Math.round(PADDLE_BASE_W * 1.45) : PADDLE_BASE_W;
          if (targetW !== s.paddleW) {
            const center = s.paddleX + s.paddleW / 2;
            s.paddleW = targetW;
            s.paddleX = Math.max(8, Math.min(CANVAS_W - s.paddleW - 8, center - s.paddleW / 2));
          }
        }

        if (s.slowTimer > 0) {
          const wasSlow = s.slowTimer > 0;
          s.slowTimer = Math.max(0, s.slowTimer - dt);
          if (wasSlow && s.slowTimer === 0) {
            const cur = Math.hypot(s.ballVx, s.ballVy) || 1;
            const target = currentBaseSpeed();
            s.ballVx = (s.ballVx / cur) * target;
            s.ballVy = (s.ballVy / cur) * target;
          }
        }

        if (s.shakeTime > 0) {
          s.shakeTime = Math.max(0, s.shakeTime - dt);
        }

        if (!reducedMotionRef.current) {
          s.trail.push({x: s.ballX, y: s.ballY});
          if (s.trail.length > 7) s.trail.shift();
        } else if (s.trail.length > 0) {
          s.trail = [];
        }

        // Sub-stepped ball integration to guarantee first-contact accuracy and prevent double-hits.
        const speedMag = Math.hypot(s.ballVx, s.ballVy);
        const subSteps = Math.max(1, Math.ceil((speedMag * dt) / (BALL_R * 0.45)));
        const subDt = dt / subSteps;

        for (let stepIdx = 0; stepIdx < subSteps; stepIdx++) {
          const prevY = s.ballY;
          s.ballX += s.ballVx * subDt;
          s.ballY += s.ballVy * subDt;

          // Wall collisions with normal separation & inward velocity guard.
          if (s.ballX - BALL_R <= 0) {
            s.ballX = BALL_R + 0.2;
            if (s.ballVx < 0) s.ballVx = -s.ballVx;
          } else if (s.ballX + BALL_R >= CANVAS_W) {
            s.ballX = CANVAS_W - BALL_R - 0.2;
            if (s.ballVx > 0) s.ballVx = -s.ballVx;
          }
          if (s.ballY - BALL_R <= 34) {
            s.ballY = 34 + BALL_R + 0.2;
            if (s.ballVy < 0) s.ballVy = -s.ballVy;
          }

          // Top-crossing paddle collision with non-zero horizontal angle guarantee.
          if (
            s.ballVy > 0 &&
            prevY + BALL_R <= PADDLE_Y + 6 &&
            s.ballY + BALL_R >= PADDLE_Y &&
            s.ballX + BALL_R >= s.paddleX &&
            s.ballX - BALL_R <= s.paddleX + s.paddleW
          ) {
            const rawOffset = (s.ballX - (s.paddleX + s.paddleW / 2)) / (s.paddleW / 2);
            let clamped = Math.max(-0.92, Math.min(0.92, rawOffset));
            if (Math.abs(clamped) < 0.08) {
              const dirSign = s.ballVx !== 0 ? Math.sign(s.ballVx) : (Math.random() < 0.5 ? -1 : 1);
              clamped = dirSign * 0.14;
            }
            const bounceAngle = clamped * (Math.PI * 0.36);
            const targetSpeed = currentBaseSpeed();
            s.ballVx = Math.sin(bounceAngle) * targetSpeed;
            s.ballVy = -Math.cos(bounceAngle) * targetSpeed;
            s.ballY = PADDLE_Y - BALL_R - 0.5;
          }

          // First-contact brick collision with normal push-out & velocity-direction check.
          let hitIndex = -1;
          let bestDistSq = Infinity;
          for (let i = 0; i < s.bricks.length; i++) {
            const b = s.bricks[i];
            const closestX = Math.max(b.x, Math.min(s.ballX, b.x + b.w));
            const closestY = Math.max(b.y, Math.min(s.ballY, b.y + b.h));
            const dx = s.ballX - closestX;
            const dy = s.ballY - closestY;
            const distSq = dx * dx + dy * dy;
            if (distSq <= BALL_R * BALL_R && distSq < bestDistSq) {
              bestDistSq = distSq;
              hitIndex = i;
            }
          }

          if (hitIndex !== -1) {
            const b = s.bricks[hitIndex];
            const overlapLeft = s.ballX + BALL_R - b.x;
            const overlapRight = b.x + b.w - (s.ballX - BALL_R);
            const overlapTop = s.ballY + BALL_R - b.y;
            const overlapBottom = b.y + b.h - (s.ballY - BALL_R);
            const minX = Math.min(overlapLeft, overlapRight);
            const minY = Math.min(overlapTop, overlapBottom);

            if (minX < minY) {
              if (s.ballX < b.x + b.w / 2) {
                s.ballX = b.x - BALL_R - 0.5;
                if (s.ballVx > 0) s.ballVx = -s.ballVx;
              } else {
                s.ballX = b.x + b.w + BALL_R + 0.5;
                if (s.ballVx < 0) s.ballVx = -s.ballVx;
              }
            } else {
              if (s.ballY < b.y + b.h / 2) {
                s.ballY = b.y - BALL_R - 0.5;
                if (s.ballVy > 0) s.ballVy = -s.ballVy;
              } else {
                s.ballY = b.y + b.h + BALL_R + 0.5;
                if (s.ballVy < 0) s.ballVy = -s.ballVy;
              }
            }

            b.hp -= 1;
            if (b.hp <= 0) {
              recordScore(b.points);
              spawnParticles(b.x + b.w / 2, b.y + b.h / 2, b.kind);
              maybeDropPowerUp(b);
              if (!reducedMotionRef.current && b.kind === 'alert') {
                s.shakeTime = 0.14;
              }
              s.bricks.splice(hitIndex, 1);
            } else {
              recordScore(40);
            }
            // Stop further sub-steps on impact so the separated ball cannot hit twice in one frame.
            break;
          }
        }

        // Power-up updates.
        for (let i = s.powerUps.length - 1; i >= 0; i--) {
          const p = s.powerUps[i];
          p.y += p.vy * dt;
          const caught =
            p.y + 12 >= PADDLE_Y &&
            p.y - 12 <= PADDLE_Y + PADDLE_H &&
            p.x + 30 >= s.paddleX &&
            p.x - 30 <= s.paddleX + s.paddleW;

          if (caught) {
            if (p.kind === 'wide') {
              s.wideTimer = 12;
              const center = s.paddleX + s.paddleW / 2;
              s.paddleW = Math.round(PADDLE_BASE_W * 1.45);
              s.paddleX = Math.max(8, Math.min(CANVAS_W - s.paddleW - 8, center - s.paddleW / 2));
            } else if (p.kind === 'slow') {
              s.slowTimer = 10;
              const cur = Math.hypot(s.ballVx, s.ballVy) || 1;
              const target = currentBaseSpeed();
              s.ballVx = (s.ballVx / cur) * target;
              s.ballVy = (s.ballVy / cur) * target;
            } else if (p.kind === 'life') {
              s.lives = Math.min(MAX_LIVES, s.lives + 1);
            }
            recordScore(80);
            s.powerUps.splice(i, 1);
            syncHud(true);
          } else if (p.y > CANVAS_H + 20) {
            s.powerUps.splice(i, 1);
          }
        }

        // Particles update.
        for (let i = s.particles.length - 1; i >= 0; i--) {
          const p = s.particles[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.life -= dt;
          if (p.life <= 0) s.particles.splice(i, 1);
        }

        // Check stage clear or life loss.
        if (s.bricks.length === 0) {
          recordScore(300);
          clearInputControls();
          s.powerUps = [];
          if (s.levelIndex + 1 < LEVELS.length) {
            s.phase = 'stage-clear';
          } else {
            s.phase = 'victory';
          }
          syncHud(true);
        } else if (s.ballY - BALL_R > CANVAS_H) {
          s.lives -= 1;
          s.wideTimer = 0;
          s.slowTimer = 0;
          s.powerUps = [];
          s.particles = [];
          s.trail = [];
          clearInputControls();
          if (!reducedMotionRef.current) s.shakeTime = 0.16;
          if (s.lives <= 0) {
            s.phase = 'gameover';
          } else {
            s.phase = 'ready';
            resetBallOnPaddle();
          }
          syncHud(true);
        } else {
          syncHud(false);
        }
      }

      drawFrame();
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      clearInputControls();
    };
  }, [clearInputControls, drawFrame, resetBallOnPaddle, syncHud]);

  const movePaddleToClientX = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return;
    const logicalX = ((clientX - rect.left) / rect.width) * CANVAS_W;
    const s = stateRef.current;
    s.paddleX = Math.max(8, Math.min(CANVAS_W - s.paddleW - 8, logicalX - s.paddleW / 2));
    if (s.phase === 'ready') {
      s.ballX = s.paddleX + s.paddleW / 2;
    }
  };

  const handleCanvasPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    s.pointerActive = true;
    s.activePointerId = event.pointerId;
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // Ignore synthetic events without active pointer.
    }
    movePaddleToClientX(event.clientX);
    if (s.phase === 'ready') {
      launchBall();
    }
  };

  const handleCanvasPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (event.pointerType === 'mouse' || (s.pointerActive && s.activePointerId === event.pointerId)) {
      movePaddleToClientX(event.clientX);
    }
  };

  const handleCanvasPointerEnd = () => {
    clearInputControls();
  };

  return (
    <section className="arcade-panel breakout-stage" aria-label="终端打砖块">
      {/* Scoped hidden probe inside .arcade-shell resolves local palette/theme CSS variables for Canvas 2D. */}
      <span ref={probeRef} className="sr-only" aria-hidden="true"/>

      <div className="arcade-stage-header">
        <div>
          <h2 className="arcade-game-title">
            <Terminal size={20} aria-hidden="true"/>
            <span>终端打砖块</span>
            <span className="arcade-tag">Terminal Breakout</span>
          </h2>
          <p className="arcade-game-desc">击碎遗留代码与线上告警砖块，接住随机掉落道具！支持鼠标、方向键/AD、触摸拖动及下方触控按钮。</p>
        </div>
        <div className="breakout-top-actions">
          <button type="button" className="arcade-action-btn" onClick={togglePauseOrLaunch}>
            {hud.phase === 'playing' ? <Pause size={15} aria-hidden="true"/> : <Play size={15} aria-hidden="true"/>}
            <span>{hud.phase === 'playing' ? '暂停' : hud.phase === 'paused' ? '继续' : '发球 / 开始'}</span>
          </button>
          <button type="button" className="arcade-action-btn" onClick={restartFullGame}>
            <RotateCcw size={15} aria-hidden="true"/>
            <span>重开</span>
          </button>
        </div>
      </div>

      <div className="arcade-hud-row">
        <div className="arcade-stat-card">
          <span className="arcade-stat-label"><Terminal size={14} aria-hidden="true"/> 当前关卡</span>
          <strong className="arcade-stat-value breakout-level-val">{hud.levelName}</strong>
        </div>
        <div className="arcade-stat-card">
          <span className="arcade-stat-label"><Heart size={14} aria-hidden="true"/> 剩余生命</span>
          <strong className="arcade-stat-value">{'♥'.repeat(Math.max(0, hud.lives))} ({hud.lives})</strong>
        </div>
        <div className="arcade-stat-card">
          <span className="arcade-stat-label"><Trophy size={14} aria-hidden="true"/> 分数 / 最高</span>
          <strong className="arcade-stat-value">{hud.score} / {hud.bestScore}</strong>
        </div>
      </div>

      <div className="breakout-terminal-shell">
        <div className="breakout-terminal-bar">
          <div className="breakout-dots" aria-hidden="true">
            <i/><i/><i/>
          </div>
          <code className="breakout-cmd">~/prod-cluster/breakout.sh --theme={paletteId}:{theme}</code>
          <div className="breakout-buffs" aria-live="polite">
            {hud.wideRemaining > 0 && <span className="buff-badge"><Zap size={12} aria-hidden="true"/> 宽板 {hud.wideRemaining}s</span>}
            {hud.slowRemaining > 0 && <span className="buff-badge"><Zap size={12} aria-hidden="true"/> 缓速 {hud.slowRemaining}s</span>}
            {hud.wideRemaining === 0 && hud.slowRemaining === 0 && <span className="buff-idle">剩余砖块 {hud.bricksLeft}</span>}
          </div>
        </div>

        <div className="breakout-canvas-wrap">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            width={CANVAS_W}
            height={CANVAS_H}
            className="breakout-canvas"
            aria-label="终端打砖块游戏画布，可移动鼠标、触摸拖动或聚焦后用方向键控制挡板"
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerEnd}
            onPointerCancel={handleCanvasPointerEnd}
            onLostPointerCapture={handleCanvasPointerEnd}
          />

          {hud.phase === 'stage-clear' && (
            <div className="arcade-overlay-card breakout-dialog-card" role="dialog" aria-label="关卡通过">
              <Trophy size={26} aria-hidden="true"/>
              <h3>{hud.levelName} 清理完成！</h3>
              <p>当前得分 {hud.score}，准备进入下一阶段技术债清理。</p>
              <div className="arcade-overlay-actions">
                <button type="button" className="button primary" onClick={togglePauseOrLaunch}>进入下一关</button>
              </div>
            </div>
          )}

          {hud.phase === 'victory' && (
            <div className="arcade-overlay-card breakout-dialog-card" role="dialog" aria-label="全部通关">
              <Trophy size={28} aria-hidden="true"/>
              <h3>全集群告警清零！</h3>
              <p>3 个渐进关卡全部通关，当前总分 {hud.score}（最高 {hud.bestScore}）。</p>
              <div className="arcade-overlay-actions">
                <button type="button" className="button primary" onClick={togglePauseOrLaunch}>开启加速二周目</button>
                <button type="button" className="button secondary" onClick={restartFullGame}>从第 1 关重玩</button>
              </div>
            </div>
          )}

          {hud.phase === 'gameover' && (
            <div className="arcade-overlay-card breakout-dialog-card" role="dialog" aria-label="游戏结束">
              <h3>服务宕机 · 本局结束</h3>
              <p>最终得分 {hud.score}，历史最高 {hud.bestScore}。</p>
              <div className="arcade-overlay-actions">
                <button type="button" className="button primary" onClick={restartFullGame}>重新部署</button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="breakout-touch-bar" role="group" aria-label="移动端挡板触控按键">
        <button
          type="button"
          className="breakout-touch-btn"
          aria-label="向左移动挡板"
          onPointerDown={event => {
            event.preventDefault();
            stateRef.current.moveLeft = true;
          }}
          onPointerUp={() => { stateRef.current.moveLeft = false; }}
          onPointerLeave={() => { stateRef.current.moveLeft = false; }}
          onPointerCancel={() => { stateRef.current.moveLeft = false; }}
        >
          <ChevronLeft size={20} aria-hidden="true"/>
          <span>左移</span>
        </button>

        <button
          type="button"
          className="breakout-touch-btn is-primary"
          onClick={togglePauseOrLaunch}
        >
          {hud.phase === 'playing' ? <Pause size={18} aria-hidden="true"/> : <Play size={18} aria-hidden="true"/>}
          <span>{hud.phase === 'playing' ? '暂停' : hud.phase === 'paused' ? '继续' : '发球'}</span>
        </button>

        <button
          type="button"
          className="breakout-touch-btn"
          aria-label="向右移动挡板"
          onPointerDown={event => {
            event.preventDefault();
            stateRef.current.moveRight = true;
          }}
          onPointerUp={() => { stateRef.current.moveRight = false; }}
          onPointerLeave={() => { stateRef.current.moveRight = false; }}
          onPointerCancel={() => { stateRef.current.moveRight = false; }}
        >
          <span>右移</span>
          <ChevronRight size={20} aria-hidden="true"/>
        </button>
      </div>

      <p className="arcade-tip-line">
        掉落道具说明：<code>+WIDE</code> 加宽挡板 12 秒 · <code>SLOW</code> 减速 10 秒 · <code>+1 HP</code> 额外生命（上限 5）。切换游戏或失焦自动暂停。
      </p>
    </section>
  );
}
