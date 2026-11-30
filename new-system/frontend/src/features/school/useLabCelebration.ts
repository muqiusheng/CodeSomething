import { useEffect, useRef, useState } from 'react';
import {celebrationBurst} from './celebration-motion.mjs';
import { localState } from '../../api/browser-state.mjs';

export const celebrations = {
  classic: '经典多彩纸屑',
  double: '暖橙冰蓝',
  stars: '星光几何彩带',
  green: '清新绿金',
  off: '关闭彩带',
} as const;
export type CelebrationStyle = keyof typeof celebrations;
type EffectStyle = Exclude<CelebrationStyle, 'off'>;
const key = 'cs-lab-celebration';
export const celebrationPalettes: Record<EffectStyle, string[]> = {
  classic: ['#ff5478', '#59b9ff', '#ffcb55', '#69e4a8', '#ad8bff'],
  double: ['#ff6c57', '#ffb84d', '#55dbff', '#638aff'],
  stars: ['#ffcd62', '#d2a0ff', '#7f96ff', '#75e0ed'],
  green: ['#27946e', '#55cf9a', '#afe4b6', '#ffc456', '#fce094'],
};

function readPreference(): CelebrationStyle {
  try {
    const saved = localState.getItem(key);
    if (saved && Object.hasOwn(celebrations, saved)) return saved as CelebrationStyle;
  } catch {
    /* Fall back to the default in this tab. */
  }
  return 'classic';
}

function animate(style: EffectStyle, preview: boolean, onStop: () => void) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return;
  const width = window.innerWidth;
  const height = window.innerHeight;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = width * scale;
  canvas.height = height * scale;
  canvas.className = 'lab-celebration';
  canvas.setAttribute('aria-hidden', 'true');
  context.scale(scale, scale);
  document.body.append(canvas);

  const colors = celebrationPalettes[style];
  const {particles, gravity, drag} = celebrationBurst(width, height, preview);
  const duration = 2950;
  const star = new Path2D();
  for (let point = 0; point < 10; point++) {
    const angle = point * Math.PI / 5;
    const radius = point % 2 ? .21 : .5;
    star.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  star.closePath();
  const start = performance.now();
  let frame = 0;

  function stop() {
    cancelAnimationFrame(frame);
    canvas.remove();
    canvas.width = 0;
    canvas.height = 0;
    onStop();
  }
  function draw(now: number) {
    const elapsed = now - start;
    if (elapsed >= duration) {
      stop();
      return;
    }
    context!.clearRect(0, 0, width, height);
    context!.globalAlpha = Math.min(1, (duration - elapsed) / 700);
    for (let index = 0; index < particles.length; index++) {
      const particle = particles[index];
      const t = elapsed / 1000 - particle.delay;
      if (t < 0) continue;
      const y = height + 5 + particle.vy * t + gravity * t * t / 2;
      if (y > height + 20) continue;
      const distance = particle.vx * -Math.expm1(-drag * t) / drag;
      context!.save();
      context!.translate(particle.x + distance + Math.sin(t * 5 + particle.angle) * 13, y);
      context!.rotate(particle.angle + particle.spin * t);
      const flip = .16 + .84 * Math.abs(Math.cos(particle.angle + t * particle.flip));
      context!.scale(flip, 1);
      context!.fillStyle = colors[(index + Math.floor(index / 5)) % colors.length];
      const size = particle.size;
      const shape = index % (style === 'stars' ? 3 : 7);
      if (shape === 1) {
        context!.scale(size, size);
        context!.fill(star);
      } else if (shape === 2) {
        context!.beginPath();
        context!.ellipse(0, 0, size * .5, size * .26, 0, 0, Math.PI * 2);
        context!.fill();
      } else {
        context!.fillRect(-size / 2, -size * .19, size, size * .38);
      }
      context!.restore();
    }
    frame = requestAnimationFrame(draw);
  }
  frame = requestAnimationFrame(draw);
  return stop;
}

export function useLabCelebration() {
  const [style, setStyle] = useState(readPreference);
  const stop = useRef<() => void>(undefined);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const cancel = () => {
      if (reduced.matches || document.documentElement.dataset.motion === 'reduce') stop.current?.();
    };
    const observer = new MutationObserver(cancel);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
    reduced.addEventListener('change', cancel);
    return () => {
      mounted.current = false;
      stop.current?.();
      observer.disconnect();
      reduced.removeEventListener('change', cancel);
    };
  }, []);

  function play(next = readPreference(), preview = false) {
    stop.current?.();
    if (
      !mounted.current ||
      next === 'off' ||
      document.documentElement.dataset.motion === 'reduce' ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    stop.current = animate(next, preview, () => {
      stop.current = undefined;
    });
  }
  function choose(next: CelebrationStyle) {
    setStyle(next);
    try {
      localState.setItem(key, next);
    } catch {
      /* The selection still works in this tab. */
    }
    play(next, true);
  }
  return { style, play, choose };
}
