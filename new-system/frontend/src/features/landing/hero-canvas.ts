export interface HeroCanvasController {
  refreshTheme: () => void;
  syncMotion: () => void;
}

interface Pulse {
  horizontal: boolean;
  lane: number;
  pos: number;
  speed: number;
  length: number;
  colorIndex: 0 | 1 | 2;
  alpha: number;
}

function parseColorToRgb(cssColor: string, fallback: string): string {
  const probe = document.createElement('canvas').getContext('2d');
  if (!probe) return fallback;
  probe.fillStyle = fallback;
  probe.fillStyle = cssColor || fallback;
  const resolved = probe.fillStyle;
  if (resolved.startsWith('#')) {
    const hex = resolved.slice(1);
    const full = hex.length === 3 ? hex.split('').map(c => c + c).join('') : hex;
    const n = Number.parseInt(full.slice(0, 6), 16);
    if (!Number.isNaN(n)) return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
  }
  const match = resolved.match(/\d+(\.\d+)?/g);
  if (match && match.length >= 3) {
    return `${Math.round(Number(match[0]))}, ${Math.round(Number(match[1]))}, ${Math.round(Number(match[2]))}`;
  }
  return fallback;
}

export function initHeroCanvas(
  canvas: HTMLCanvasElement,
  reduceMotion: () => boolean,
): HeroCanvasController {
  const maybeCtx = canvas.getContext('2d');
  if (!maybeCtx) return {refreshTheme: () => {}, syncMotion: () => {}};
  const ctx: CanvasRenderingContext2D = maybeCtx;

  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const step = 36;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let rafId = 0;
  let lastTime = 0;
  let visible = true;
  let pointerX = -9999;
  let pointerY = -9999;
  let smoothX = -9999;
  let smoothY = -9999;

  let colors: [string, string, string] = ['7, 111, 84', '79, 70, 229', '217, 119, 6'];
  let isDark = false;

  const pulses: Pulse[] = [];

  function readThemeColors() {
    const rootStyle = getComputedStyle(document.documentElement);
    isDark = document.documentElement.dataset.theme === 'dark';
    const primary = rootStyle.getPropertyValue('--primary').trim();
    const secondary = rootStyle.getPropertyValue('--secondary').trim();
    const accent = rootStyle.getPropertyValue('--accent').trim();
    colors = [
      parseColorToRgb(primary, '16, 185, 129'),
      parseColorToRgb(secondary, '56, 189, 248'),
      parseColorToRgb(accent, '251, 191, 36'),
    ];
  }

  function createPulse(randomStart: boolean): Pulse {
    const horizontal = Math.random() > 0.42;
    const cols = Math.max(4, Math.floor(width / step));
    const rows = Math.max(4, Math.floor(height / step));
    const lane = horizontal
      ? Math.floor(Math.random() * rows) * step
      : Math.floor(Math.random() * cols) * step;
    const span = horizontal ? width : height;
    const length = 48 + Math.random() * 88;
    const dir = Math.random() > 0.25 ? 1 : -1;
    const pos = randomStart
      ? Math.random() * span
      : dir > 0
        ? -length
        : span + length;
    return {
      horizontal,
      lane,
      pos,
      speed: dir * (75 + Math.random() * 115),
      length,
      colorIndex: (Math.floor(Math.random() * 3) as 0 | 1 | 2),
      alpha: 0.4 + Math.random() * 0.45,
    };
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (pulses.length === 0) {
      for (let i = 0; i < 18; i++) pulses.push(createPulse(true));
    }
  }

  function drawStaticGrid() {
    ctx.clearRect(0, 0, width, height);
    const gridAlpha = isDark ? 0.08 : 0.065;
    const dotAlpha = isDark ? 0.2 : 0.16;

    ctx.strokeStyle = `rgba(${colors[0]}, ${gridAlpha})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= width; x += step) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
    }
    for (let y = 0; y <= height; y += step) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();

    const activePointer = finePointer.matches && smoothX > -1000 && !reduceMotion();
    for (let x = 0; x <= width; x += step) {
      for (let y = 0; y <= height; y += step) {
        let boost = 0;
        if (activePointer) {
          const dist = Math.hypot(x - smoothX, y - smoothY);
          if (dist < 170) boost = (1 - dist / 170) * 0.55;
        }
        ctx.fillStyle = boost > 0.08
          ? `rgba(${colors[0]}, ${Math.min(0.85, dotAlpha + boost)})`
          : `rgba(${colors[0]}, ${dotAlpha})`;
        const r = boost > 0.08 ? 1.35 + boost * 1.4 : 1.15;
        ctx.beginPath();
        ctx.arc(x + 0.5, y + 0.5, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawFrame(now: number) {
    if (!lastTime) lastTime = now;
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    if (pointerX > -1000) {
      if (smoothX < -1000) {
        smoothX = pointerX;
        smoothY = pointerY;
      } else {
        smoothX += (pointerX - smoothX) * Math.min(1, dt * 10);
        smoothY += (pointerY - smoothY) * Math.min(1, dt * 10);
      }
    }

    drawStaticGrid();

    if (finePointer.matches && smoothX > -1000) {
      const glow = ctx.createRadialGradient(smoothX, smoothY, 0, smoothX, smoothY, 210);
      glow.addColorStop(0, `rgba(${colors[0]}, ${isDark ? 0.16 : 0.1})`);
      glow.addColorStop(0.55, `rgba(${colors[1]}, ${isDark ? 0.07 : 0.04})`);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
    }

    for (let i = 0; i < pulses.length; i++) {
      const p = pulses[i];
      p.pos += p.speed * dt;
      const span = p.horizontal ? width : height;
      if ((p.speed > 0 && p.pos - p.length > span) || (p.speed < 0 && p.pos + p.length < 0)) {
        pulses[i] = createPulse(false);
        continue;
      }

      const rgb = colors[p.colorIndex];
      const forward = p.speed > 0;
      const x1 = p.horizontal ? (forward ? p.pos - p.length : p.pos + p.length) : p.lane + 0.5;
      const y1 = p.horizontal ? p.lane + 0.5 : (forward ? p.pos - p.length : p.pos + p.length);
      const x2 = p.horizontal ? p.pos : p.lane + 0.5;
      const y2 = p.horizontal ? p.lane + 0.5 : p.pos;

      const grad = ctx.createLinearGradient(x1, y1, x2, y2);
      grad.addColorStop(0, `rgba(${rgb}, 0)`);
      grad.addColorStop(0.7, `rgba(${rgb}, ${p.alpha * 0.6})`);
      grad.addColorStop(1, `rgba(${rgb}, ${p.alpha})`);

      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.fillStyle = `rgba(${rgb}, ${Math.min(1, p.alpha + 0.2)})`;
      ctx.beginPath();
      ctx.arc(x2, y2, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (visible && !reduceMotion() && !document.hidden) {
      rafId = requestAnimationFrame(drawFrame);
    } else {
      rafId = 0;
    }
  }

  function start() {
    if (rafId || reduceMotion() || !visible || document.hidden) return;
    lastTime = 0;
    rafId = requestAnimationFrame(drawFrame);
  }

  function stop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function syncMotion() {
    if (reduceMotion()) {
      stop();
      drawStaticGrid();
    } else {
      start();
    }
  }

  function refreshTheme() {
    readThemeColors();
    if (reduceMotion() || !rafId) drawStaticGrid();
  }

  const host = canvas.closest('.landing-hero-shell') || canvas.parentElement;
  if (host && finePointer.matches) {
    host.addEventListener('pointermove', event => {
      if (!(event instanceof PointerEvent)) return;
      const rect = canvas.getBoundingClientRect();
      pointerX = event.clientX - rect.left;
      pointerY = event.clientY - rect.top;
    }, {passive: true});
    host.addEventListener('pointerleave', () => {
      pointerX = -9999;
      pointerY = -9999;
      smoothX = -9999;
      smoothY = -9999;
    }, {passive: true});
  }

  if ('ResizeObserver' in window) {
    new ResizeObserver(() => {
      resize();
      if (reduceMotion()) drawStaticGrid();
    }).observe(canvas);
  } else {
    addEventListener('resize', () => {
      resize();
      if (reduceMotion()) drawStaticGrid();
    });
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting);
      if (visible) syncMotion();
      else stop();
    }, {threshold: 0.05}).observe(canvas);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else syncMotion();
  });

  readThemeColors();
  resize();
  syncMotion();

  return {refreshTheme, syncMotion};
}
