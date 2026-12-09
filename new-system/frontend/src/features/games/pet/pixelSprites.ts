import type {DeskItemId, PetMoodAction, PetSpeciesId} from './types';

export interface ThemePixelPalette {
  bg: string;
  surface: string;
  surfaceMuted: string;
  deskTop: string;
  deskEdge: string;
  grid: string;
  text: string;
  muted: string;
  primary: string;
  primarySprite: string;
  primarySoft: string;
  primaryInk: string;
  onPrimary: string;
  secondary: string;
  secondarySoft: string;
  secondaryInk: string;
  accent: string;
  accentSprite: string;
  accentSoft: string;
  accentInk: string;
  info: string;
  success: string;
  warning: string;
  danger: string;
  codeBg: string;
  codeText: string;
  outline: string;
  arenaOutline: string;
  isDark: boolean;
}

type RgbTuple = [number, number, number];

let sampleCanvas: HTMLCanvasElement | null = null;
let sampleCtx: CanvasRenderingContext2D | null = null;

/**
 * 借助 1x1 离屏 Canvas 将浏览器任意 CSS 颜色（含 oklch/oklab/color-mix）精准采样为 sRGB 字节。
 */
export function colorToRgb(color: string, fallback: RgbTuple = [24, 24, 27]): RgbTuple {
  if (typeof document === 'undefined') return fallback;
  try {
    if (!sampleCanvas) {
      sampleCanvas = document.createElement('canvas');
      sampleCanvas.width = 1;
      sampleCanvas.height = 1;
      sampleCtx = sampleCanvas.getContext('2d', {willReadFrequently: true});
    }
    if (!sampleCtx) return fallback;
    sampleCtx.clearRect(0, 0, 1, 1);
    sampleCtx.fillStyle = '#000000';
    sampleCtx.fillStyle = color;
    sampleCtx.fillRect(0, 0, 1, 1);
    const data = sampleCtx.getImageData(0, 0, 1, 1).data;
    return [data[0], data[1], data[2]];
  } catch {
    return fallback;
  }
}

function relativeLuminance([r, g, b]: RgbTuple): number {
  const toLinear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function contrastRatio(colorA: string, colorB: string): number {
  const lumA = relativeLuminance(colorToRgb(colorA));
  const lumB = relativeLuminance(colorToRgb(colorB));
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * 从深色与浅色候选中自动挑选满足 WCAG 高对比度（优先 >= 4.5:1）的文字/前景颜色。
 */
export function pickContrastInk(
  background: string,
  candidates: readonly string[] = ['#090b10', '#ffffff'],
): string {
  let best = candidates[0] ?? '#090b10';
  let bestRatio = -1;
  for (const cand of candidates) {
    const ratio = contrastRatio(background, cand);
    if (ratio > bestRatio) {
      bestRatio = ratio;
      best = cand;
    }
  }
  // 若给定候选都不够高对比，回退纯黑或纯白
  if (bestRatio < 4.5) {
    const blackRatio = contrastRatio(background, '#090b10');
    const whiteRatio = contrastRatio(background, '#ffffff');
    return blackRatio >= whiteRatio ? '#090b10' : '#ffffff';
  }
  return best;
}

/**
 * 确保前景填充块在指定底色上至少达到目标对比度，否则自动切换到高对比备选色。
 */
export function ensureContrastingFill(
  preferred: string,
  adjacentBg: string,
  fallbacks: readonly string[],
  minRatio = 3.0,
): string {
  if (contrastRatio(preferred, adjacentBg) >= minRatio) {
    return preferred;
  }
  let best = preferred;
  let bestRatio = contrastRatio(preferred, adjacentBg);
  for (const fb of fallbacks) {
    const r = contrastRatio(fb, adjacentBg);
    if (r >= minRatio) return fb;
    if (r > bestRatio) {
      bestRatio = r;
      best = fb;
    }
  }
  return best;
}

/**
 * 从宠物页局部作用域容器（或回退到 document.documentElement）动态读取站内 CSS 变量色板。
 */
export function resolveThemePixelPalette(scopeEl?: HTMLElement | null): ThemePixelPalette {
  const host = scopeEl ?? document.documentElement;
  const isDark = (host.dataset.theme || document.documentElement.dataset.theme) === 'dark';

  const probe = document.createElement('span');
  probe.style.position = 'fixed';
  probe.style.visibility = 'hidden';
  probe.style.pointerEvents = 'none';
  probe.style.width = '0';
  probe.style.height = '0';
  host.appendChild(probe);

  const resolveColor = (cssExpr: string, fallback: string): string => {
    probe.style.color = '';
    probe.style.color = cssExpr;
    const computed = getComputedStyle(probe).color;
    return computed || fallback;
  };

  const bg = resolveColor('var(--canvas)', isDark ? '#0d1317' : '#f4f7f5');
  const surface = resolveColor('var(--surface)', isDark ? '#141d23' : '#ffffff');
  const surfaceMuted = resolveColor('var(--surface-muted)', isDark ? '#1f2c35' : '#eef4f1');
  const text = resolveColor('var(--text)', isDark ? '#e2ece9' : '#14221d');
  const muted = resolveColor('var(--muted)', isDark ? '#9fb2ab' : '#586a63');
  const primary = resolveColor('var(--primary)', '#076f54');
  const primarySoft = resolveColor('var(--primary-soft)', '#dcece6');
  const primaryInk = resolveColor('var(--primary-ink)', '#07523f');
  const onPrimary = resolveColor('var(--on-primary)', '#ffffff');
  const secondary = resolveColor('var(--secondary)', '#4f46e5');
  const secondarySoft = resolveColor('var(--secondary-soft)', '#e0e7ff');
  const secondaryInk = resolveColor('var(--secondary-ink)', '#3730a3');
  const accent = resolveColor('var(--accent)', '#d97706');
  const accentSoft = resolveColor('var(--accent-soft)', '#fef3c7');
  const accentInk = resolveColor('var(--accent-ink)', '#92400e');
  const info = resolveColor('var(--info)', '#075985');
  const success = resolveColor('var(--success)', '#246451');
  const warning = resolveColor('var(--warning)', '#854818');
  const danger = resolveColor('var(--danger)', '#ae294b');
  const codeBg = resolveColor('var(--code-bg)', '#162420');
  const codeText = resolveColor('var(--code-text)', '#f2f5f7');
  const deskTop = resolveColor(
    'color-mix(in srgb, var(--surface-elevated) 82%, var(--primary-soft))',
    surfaceMuted,
  );
  const deskEdge = resolveColor('var(--border-strong)', muted);
  const grid = resolveColor('var(--border)', 'rgba(128,128,128,0.12)');

  // 舞台描边：确保在浅色和深色背景上都与邻近背景保持强辨识度（>= 7:1）
  const rawOutline = isDark
    ? resolveColor('color-mix(in srgb, var(--code-bg) 82%, black)', '#06090b')
    : resolveColor('color-mix(in srgb, var(--text) 90%, black)', '#11181c');
  const outline = pickContrastInk(surfaceMuted, [rawOutline, text, '#090b10', '#f8fafc']);

  // 接代码块暗底竞技场的清晰高对比描边（防止浅色 graphite 深黑描边隐身）
  const arenaOutline = pickContrastInk(codeBg, [codeText, '#f8fafc', '#090b10']);

  // 针对浅色 cupcake-synthwave 等柔和主题：若主色/点缀色与舞台底色对比度低于 2.4，改用更深沉的 ink 色提升辨识度
  const primarySprite = ensureContrastingFill(
    primary,
    surfaceMuted,
    [primaryInk, secondaryInk, text],
    2.4,
  );
  const accentSprite = ensureContrastingFill(
    accent,
    surfaceMuted,
    [accentInk, primaryInk, secondaryInk],
    2.4,
  );

  probe.remove();

  return {
    bg,
    surface,
    surfaceMuted,
    deskTop,
    deskEdge,
    grid,
    text,
    muted,
    primary,
    primarySprite,
    primarySoft,
    primaryInk,
    onPrimary,
    secondary,
    secondarySoft,
    secondaryInk,
    accent,
    accentSprite,
    accentSoft,
    accentInk,
    info,
    success,
    warning,
    danger,
    codeBg,
    codeText,
    outline,
    arenaOutline,
    isDark,
  };
}

/**
 * 16x16 像素矩阵字符映射：
 * '.' 透明
 * 'O' 高对比描边 (outline)
 * 'P' 主色 (primarySprite，针对低对比浅色主题自动增强)
 * 'p' 主浅色 (primarySoft)
 * 'S' 次色 (secondary)
 * 's' 次浅色 (secondarySoft)
 * 'A' 点缀色 (accentSprite，针对低对比浅色主题自动增强)
 * 'a' 点缀浅色 (accentSoft)
 * 'W' 亮白/高光 (surface / text)
 * 'E' 眼睛/暗点 (outline)
 * 'D' 危险红/脸红 (danger)
 * 'G' 成功绿 (success)
 * 'C' 代码屏背景 (codeBg)
 * 'T' 代码字色 (codeText)
 */
const BITCAT_FRAME_0 = [
  '................',
  '..OO........OO..',
  '.OAPO......OPAO.',
  '.OPPOO....OOPPO.',
  '.OPPPPOOOOPPPPO.',
  '.OPPPPPPPPPPPPO.',
  '.OPPPWPPPPWPPPO.',
  '.OPPPOEPPOEPPPO.',
  '.OPPPDPPPPDppPO.',
  '.OOPPPPWWPPPPOO.',
  '..OPPPpPPpPPPO..',
  '..OPPPpPPpPPPO..',
  '..OPPPPPPPPPPO.O',
  '...OOPPPPPPOO.OO',
  '...OOpOOOOOpOO..',
  '....OO....OO....',
];

const BITCAT_FRAME_1 = [
  '................',
  '..OO........OO..',
  '.OAPO......OPAO.',
  '.OPPOO....OOPPO.',
  '.OPPPPOOOOPPPPO.',
  '.OPPPPPPPPPPPPO.',
  '.OPPPWPPPPWPPPO.',
  '.OPPPOEPPOEPPPO.',
  '.OPPPDPPPPDppPO.',
  '.OOPPPPWWPPPPOO.',
  '..OPPPpPPpPPPO.O',
  '..OPPPpPPpPPPO.O',
  '..OPPPPPPPPPPOO.',
  '...OOPPPPPPOO...',
  '...OOpOOOOOpO...',
  '....OO....OO....',
];

const RUBBERDUCK_FRAME_0 = [
  '................',
  '......OOOO......',
  '....OOAAAAOO....',
  '...OAAAAAAAAO...',
  '..OAAAWAAAAAO...',
  '..OAAAOEAAAAO...',
  '..OAAAAAAAOOAA..',
  '..OAAAAAAOAAAAO.',
  '...OOAAAAOOAAO..',
  '..OOAAAAAAAAOO..',
  '.OAAAPPPAAAAAAO.',
  '.OAAAPpPAAAAAAO.',
  '.OAAAAAAAAAAAAO.',
  '..OAAAAAAAAAAO..',
  '...OOOOOOOOOO...',
  '....OO....OO....',
];

const RUBBERDUCK_FRAME_1 = [
  '................',
  '.......OO.......',
  '....OOAAAAOO....',
  '...OAAAAAAAAO...',
  '..OAAAWAAAAAO...',
  '..OAAAOEAAAAO...',
  '..OAAAAAAAOOAA..',
  '..OAAAAAAOAAAAO.',
  '...OOAAAAOOAAO..',
  '.OOOAAAAAAAAOO..',
  'OAAAAPPPAAAAAAO.',
  '.OAAAPpPAAAAAAO.',
  '.OAAAAAAAAAAAAO.',
  '..OAAAAAAAAAAO..',
  '...OOOOOOOOOO...',
  '.....OO..OO.....',
];

const SHELLBOT_FRAME_0 = [
  '................',
  '......OOOO......',
  '....OOSPPSSO....',
  '...OSPPPPPPPO...',
  '..OSOOOOOOOOOO..',
  '..OSCCCCCCCCOO..',
  '..OSCGCCCCGCOO..',
  '..OSCGCCCCGCOO..',
  '..OSCCGGGGCCOO..',
  '..OSCCCCCCCCOO..',
  '..OSOOOOOOOOOO..',
  '..OSPPPPPPPPPO..',
  '..OSPPPAAPPPPO..',
  '..OSPPPOOPPPPO..',
  '..OO..O..O..OO..',
  '................',
];

const SHELLBOT_FRAME_1 = [
  '......OOOO......',
  '....OOSPPSSO....',
  '...OSPPPPPPPO...',
  '..OSOOOOOOOOOO..',
  '..OSCCCCCCCCOO..',
  '..OSCGCCCCGCOO..',
  '..OSCGCCCCGCOO..',
  '..OSCCGGGGCCOO..',
  '..OSCCCCCCCCOO..',
  '..OSOOOOOOOOOO..',
  '..OSPPPPPPPPPO..',
  '..OSPPPAAPPPPO..',
  '..OSPPPOOPPPPO..',
  '...OO.O..O.OO...',
  '................',
  '................',
];

export const PET_SPRITES: Record<PetSpeciesId, [string[], string[]]> = {
  bitcat: [BITCAT_FRAME_0, BITCAT_FRAME_1],
  rubberduck: [RUBBERDUCK_FRAME_0, RUBBERDUCK_FRAME_1],
  shellbot: [SHELLBOT_FRAME_0, SHELLBOT_FRAME_1],
};

export function resolvePixelToken(ch: string, palette: ThemePixelPalette): string | null {
  switch (ch) {
    case '.':
      return null;
    case 'O':
      return palette.outline;
    case 'E':
      return palette.outline;
    case 'P':
      return palette.primarySprite;
    case 'p':
      return palette.primarySoft;
    case 'S':
      return palette.secondary;
    case 's':
      return palette.secondarySoft;
    case 'A':
      return palette.accentSprite;
    case 'a':
      return palette.accentSoft;
    case 'W':
      return palette.isDark ? palette.text : palette.surface;
    case 'D':
      return palette.danger;
    case 'G':
      return palette.success;
    case 'C':
      return palette.codeBg;
    case 'T':
      return palette.codeText;
    default:
      return null;
  }
}

export function drawMatrix(
  ctx: CanvasRenderingContext2D,
  matrix: string[],
  x: number,
  y: number,
  pixelSize: number,
  palette: ThemePixelPalette,
  overrides?: Partial<Record<string, string>>,
) {
  for (let row = 0; row < matrix.length; row++) {
    const line = matrix[row];
    for (let col = 0; col < line.length; col++) {
      const ch = line[col];
      if (ch === '.') continue;
      const color = overrides?.[ch] ?? resolvePixelToken(ch, palette);
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(
        Math.round(x + col * pixelSize),
        Math.round(y + row * pixelSize),
        pixelSize,
        pixelSize,
      );
    }
  }
}

/**
 * 为像素精灵自动绘制 1 像素高对比外描边光晕（确保深色主题下深描边或浅色主题下柔和色体都清晰突出）
 */
export function drawMatrixHalo(
  ctx: CanvasRenderingContext2D,
  matrix: string[],
  x: number,
  y: number,
  pixelSize: number,
  haloColor: string,
) {
  ctx.fillStyle = haloColor;
  const rows = matrix.length;
  for (let row = 0; row < rows; row++) {
    const line = matrix[row];
    for (let col = 0; col < line.length; col++) {
      if (line[col] === '.') continue;
      const rx = Math.round(x + col * pixelSize);
      const ry = Math.round(y + row * pixelSize);
      ctx.fillRect(rx - 1, ry - 1, pixelSize + 2, pixelSize + 2);
    }
  }
}

/**
 * 在宠物头顶/身侧绘制动作与表情像素叠加层
 */
export function drawPetMoodOverlay(
  ctx: CanvasRenderingContext2D,
  action: PetMoodAction,
  centerX: number,
  topY: number,
  px: number,
  tick: number,
  reducedMotion: boolean,
  palette: ThemePixelPalette,
) {
  const bob = reducedMotion ? 0 : Math.round(Math.sin(tick * 0.25) * px);

  if (action === 'shy' || action === 'happy') {
    const heart = [
      '.DD.DD.',
      'DDDDDDD',
      'DDDDDDD',
      '.DDDDD.',
      '..DDD..',
      '...D...',
    ];
    drawMatrix(
      ctx,
      heart,
      centerX + px * 5,
      topY - px * 4 + bob,
      Math.max(2, Math.floor(px * 0.65)),
      palette,
    );
  } else if (action === 'coffee') {
    const cup = [
      '..W.W..',
      '.OOOOO.',
      '.OWWWOO',
      '.OAAAO.',
      '.OAAAO.',
      '.OOOOO.',
    ];
    drawMatrix(
      ctx,
      cup,
      centerX + px * 6,
      topY + px * 4,
      Math.max(2, Math.floor(px * 0.7)),
      palette,
    );
  } else if (action === 'sleep') {
    const zzz = [
      'SSSS...',
      '..S....',
      '.S.....',
      'SSSS...',
      '....SSS',
      '.....S.',
      '....SSS',
    ];
    drawMatrix(
      ctx,
      zzz,
      centerX + px * 5,
      topY - px * 5 + bob,
      Math.max(2, Math.floor(px * 0.65)),
      palette,
    );
  } else if (action === 'bug') {
    const alert = [
      '..DD..',
      '.DDDD.',
      '.DDDD.',
      '..DD..',
      '......',
      '..DD..',
    ];
    drawMatrix(
      ctx,
      alert,
      centerX + px * 6,
      topY - px * 5 + bob,
      Math.max(2, Math.floor(px * 0.7)),
      palette,
    );
  } else if (action === 'coding') {
    const codeBadge = ['.O...O.', 'O..S..O', '.O...O.'];
    drawMatrix(
      ctx,
      codeBadge,
      centerX + px * 6,
      topY - px * 3 + bob,
      Math.max(2, Math.floor(px * 0.75)),
      palette,
    );
  }
}

/**
 * 绘制已装备的工位像素摆件
 */
export function drawDeskDecorations(
  ctx: CanvasRenderingContext2D,
  equipped: readonly DeskItemId[],
  width: number,
  height: number,
  px: number,
  tick: number,
  reducedMotion: boolean,
  palette: ThemePixelPalette,
) {
  const deskY = Math.round(height * 0.68);
  const pulseOn = reducedMotion ? true : Math.floor(tick / 12) % 2 === 0;

  // 1. 背景墙像素灯牌
  if (equipped.includes('pixel-sign')) {
    const sx = Math.round(width * 0.08);
    const sy = Math.round(height * 0.14);
    const sw = px * 17;
    const sh = px * 7;
    ctx.fillStyle = palette.codeBg;
    ctx.fillRect(sx, sy, sw, sh);
    ctx.strokeStyle = pulseOn ? palette.primarySprite : palette.secondary;
    ctx.lineWidth = Math.max(2, px * 0.5);
    ctx.strokeRect(sx + 1, sy + 1, sw - 2, sh - 2);
    ctx.fillStyle = ensureContrastingFill(
      pulseOn ? palette.success : palette.accent,
      palette.codeBg,
      [palette.codeText, '#ffffff'],
      4.5,
    );
    ctx.font = `700 ${Math.round(px * 2.7)}px "JetBrains Mono", Consolas, monospace`;
    ctx.textBaseline = 'middle';
    ctx.fillText('200 OK', sx + px * 2.2, sy + sh / 2 + 1);
  }

  // 2. 双屏代码显示器（背景桌面后排）
  if (equipped.includes('dual-monitor')) {
    const mx = Math.round(width * 0.63);
    const my = deskY - px * 14;
    const mw = px * 20;
    const mh = px * 11;
    ctx.fillStyle = palette.outline;
    ctx.fillRect(mx + mw / 2 - px * 2, my + mh, px * 4, px * 3);
    ctx.fillRect(mx + mw / 2 - px * 4, my + mh + px * 2, px * 8, px);
    ctx.fillStyle = palette.outline;
    ctx.fillRect(mx, my, mw, mh);
    ctx.fillStyle = palette.codeBg;
    ctx.fillRect(mx + px, my + px, mw - px * 2, mh - px * 2);
    ctx.fillStyle = ensureContrastingFill(palette.primary, palette.codeBg, [palette.codeText], 3.2);
    ctx.fillRect(mx + px * 2.5, my + px * 2.5, px * 6, px);
    ctx.fillStyle = ensureContrastingFill(palette.accent, palette.codeBg, [palette.codeText], 3.2);
    ctx.fillRect(mx + px * 2.5, my + px * 4.5, px * 10, px);
    ctx.fillStyle = ensureContrastingFill(palette.secondary, palette.codeBg, [palette.codeText], 3.2);
    ctx.fillRect(mx + px * 2.5, my + px * 6.5, px * 7, px);
    if (pulseOn) {
      ctx.fillStyle = ensureContrastingFill(palette.success, palette.codeBg, [palette.codeText], 3.5);
      ctx.fillRect(mx + px * 10.5, my + px * 6.5, px * 2, px);
    }
  }

  // 3. 桌面像素绿植（左侧）
  if (equipped.includes('desk-plant')) {
    const plant = [
      '...GG...',
      '..GGGG..',
      '.GGPGGG.',
      '..GGGG..',
      '.OOOOOO.',
      '.OAAAAO.',
      '..OAAO..',
      '..OOOO..',
    ];
    drawMatrix(ctx, plant, Math.round(width * 0.09), deskY - px * 7, px, palette);
  }

  // 4. 复古护眼台灯（右侧）
  if (equipped.includes('desk-lamp')) {
    const lx = Math.round(width * 0.85);
    const ly = deskY - px * 12;
    ctx.fillStyle = palette.outline;
    ctx.fillRect(lx + px * 2, ly + px * 4, px, px * 8);
    ctx.fillRect(lx, ly + px * 11, px * 5, px * 1.5);
    ctx.fillStyle = palette.accentSprite;
    ctx.fillRect(lx - px, ly, px * 6, px * 4);
    ctx.fillStyle = palette.accentSoft;
    ctx.fillRect(lx, ly + px * 4, px * 4, px * 1.5);
  }

  // 5. 桌前客制化机械键盘
  if (equipped.includes('mech-keyboard')) {
    const kx = Math.round(width * 0.34);
    const ky = deskY + px * 3;
    const kw = px * 22;
    const kh = px * 5;
    ctx.fillStyle = palette.outline;
    ctx.fillRect(kx, ky, kw, kh);
    ctx.fillStyle = palette.surface;
    ctx.fillRect(kx + px, ky + px, kw - px * 2, kh - px * 2);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle =
        i % 3 === 0 ? palette.primarySprite : i % 3 === 1 ? palette.secondary : palette.accentSprite;
      ctx.fillRect(kx + px * (1.8 + i * 2.3), ky + px * 1.8, px * 1.5, px * 1.5);
    }
  }

  // 6. 保温代码马克杯（桌前右侧）
  if (equipped.includes('coffee-mug')) {
    const mug = ['..W.W.', 'OOOOO.', 'OSSSOO', 'OSPSOO', 'OSSSO.', 'OOOOO.'];
    const steamShift = reducedMotion ? 0 : (Math.floor(tick / 10) % 2) * px * 0.5;
    drawMatrix(ctx, mug, Math.round(width * 0.77), deskY + px * 1 - steamShift, px, palette);
  }
}
