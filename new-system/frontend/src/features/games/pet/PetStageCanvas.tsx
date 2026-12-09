import {useEffect, useRef, type RefObject} from 'react';
import {
  PET_SPRITES,
  drawDeskDecorations,
  drawMatrix,
  drawMatrixHalo,
  drawPetMoodOverlay,
  pickContrastInk,
  resolveThemePixelPalette,
  type ThemePixelPalette,
} from './pixelSprites';
import type {DeskItemId, PetMoodAction, PetSpeciesId} from './types';

interface FloatingParticle {
  x: number;
  y: number;
  vy: number;
  vx: number;
  text: string;
  colorKey: 'primary' | 'secondary' | 'accent' | 'danger' | 'success';
  life: number;
  maxLife: number;
}

export interface StageBurstSignal {
  id: number;
  text: string;
  colorKey: FloatingParticle['colorKey'];
}

interface PetStageCanvasProps {
  scopeRef: RefObject<HTMLElement | null>;
  species: PetSpeciesId;
  action: PetMoodAction;
  equippedItems: readonly DeskItemId[];
  themeSignature: string;
  reducedMotion: boolean;
  burst: StageBurstSignal | null;
  petName: string;
  onPetTap: () => void;
}

const LOGICAL_WIDTH = 480;
const LOGICAL_HEIGHT = 270;

export function PetStageCanvas({
  scopeRef,
  species,
  action,
  equippedItems,
  themeSignature,
  reducedMotion,
  burst,
  petName,
  onPetTap,
}: PetStageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const paletteRef = useRef<ThemePixelPalette | null>(null);
  const particlesRef = useRef<FloatingParticle[]>([]);
  const tickRef = useRef(0);

  // 局部主题或明暗切换时重新从宠物页根容器解析 CSS 变量色板
  useEffect(() => {
    paletteRef.current = resolveThemePixelPalette(scopeRef.current);
  }, [themeSignature, scopeRef]);

  // 触发飘字粒子（减少动效模式下不产生漂浮动画，改由页面状态栏呈现）
  useEffect(() => {
    if (!burst || reducedMotion) {
      particlesRef.current = [];
      return;
    }
    const baseCount = 3;
    for (let i = 0; i < baseCount; i++) {
      particlesRef.current.push({
        x: LOGICAL_WIDTH * 0.5 + (i - 1) * 26 + (Math.random() * 14 - 7),
        y: LOGICAL_HEIGHT * 0.42 - i * 8,
        vx: (Math.random() - 0.5) * 0.65,
        vy: -0.9 - Math.random() * 0.55,
        text: i === 1 ? burst.text : burst.colorKey === 'danger' ? '!' : '★',
        colorKey: burst.colorKey,
        life: 0,
        maxLife: 34 + i * 6,
      });
    }
  }, [burst, reducedMotion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    paletteRef.current = resolveThemePixelPalette(scopeRef.current);

    const drawFrame = () => {
      const palette = paletteRef.current ?? resolveThemePixelPalette(scopeRef.current);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(LOGICAL_WIDTH * dpr);
      const targetH = Math.round(LOGICAL_HEIGHT * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.imageSmoothingEnabled = false;

      // 1. 终端工位背景
      ctx.fillStyle = palette.surfaceMuted;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      // 细像素网格
      ctx.strokeStyle = palette.grid;
      ctx.lineWidth = 1;
      for (let x = 24; x < LOGICAL_WIDTH; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, LOGICAL_HEIGHT * 0.68);
        ctx.stroke();
      }
      for (let y = 24; y < LOGICAL_HEIGHT * 0.68; y += 24) {
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(LOGICAL_WIDTH, y + 0.5);
        ctx.stroke();
      }

      // 2. 像素工位桌面
      const deskY = Math.round(LOGICAL_HEIGHT * 0.68);
      ctx.fillStyle = palette.deskTop;
      ctx.fillRect(0, deskY, LOGICAL_WIDTH, LOGICAL_HEIGHT - deskY);
      ctx.fillStyle = palette.deskEdge;
      ctx.fillRect(0, deskY, LOGICAL_WIDTH, 3);

      // 桌面中景软阴影垫
      ctx.fillStyle = palette.surface;
      ctx.fillRect(
        Math.round(LOGICAL_WIDTH * 0.22),
        deskY + 8,
        Math.round(LOGICAL_WIDTH * 0.56),
        60,
      );
      ctx.strokeStyle = palette.grid;
      ctx.strokeRect(
        Math.round(LOGICAL_WIDTH * 0.22) + 0.5,
        deskY + 8.5,
        Math.round(LOGICAL_WIDTH * 0.56) - 1,
        59,
      );

      const px = 4;
      const tick = tickRef.current;

      // 3. 工位后排/桌面像素摆件
      drawDeskDecorations(
        ctx,
        equippedItems,
        LOGICAL_WIDTH,
        LOGICAL_HEIGHT,
        px,
        tick,
        reducedMotion,
        palette,
      );

      // 4. 绘制主角像素宠物
      const spriteFrames = PET_SPRITES[species];
      const frameIndex = reducedMotion ? 0 : Math.floor(tick / 10) % 2;
      const spriteSize = 16 * 5; // 80x80
      const baseX = Math.round(LOGICAL_WIDTH / 2 - spriteSize / 2);
      const baseY = deskY - spriteSize + 10;

      let offsetY = 0;
      let offsetX = 0;
      if (!reducedMotion) {
        if (action === 'happy' || action === 'shy') {
          offsetY = -Math.abs(Math.round(Math.sin(tick * 0.35) * 8));
        } else if (action === 'bug') {
          offsetX = Math.round(Math.sin(tick * 0.85) * 4);
        } else if (action === 'coding') {
          offsetY = tick % 6 < 3 ? -2 : 0;
        } else if (action === 'sleep') {
          offsetY = Math.round(Math.sin(tick * 0.12) * 1.5);
        } else {
          offsetY = Math.round(Math.sin(tick * 0.16) * 2.5);
        }
      }

      // 脚底像素投影
      ctx.fillStyle = palette.grid;
      const shadowW = reducedMotion ? 56 : 56 - Math.min(10, Math.abs(offsetY));
      ctx.fillRect(Math.round(LOGICAL_WIDTH / 2 - shadowW / 2), deskY + 2, shadowW, 7);

      // 状态色覆写
      const overrides: Partial<Record<string, string>> = {};
      if (action === 'bug' && (!reducedMotion ? Math.floor(tick / 4) % 2 === 0 : true)) {
        overrides.G = palette.danger;
      } else if (action === 'sleep') {
        overrides.G = palette.muted;
      }

      // 统一绘制高对比外描边光晕，确保 18 套主题组合下宠物主体清晰可辨
      const haloColor = palette.isDark ? palette.surface : palette.outline;
      drawMatrixHalo(ctx, spriteFrames[frameIndex], baseX + offsetX, baseY + offsetY, 5, haloColor);
      drawMatrix(
        ctx,
        spriteFrames[frameIndex],
        baseX + offsetX,
        baseY + offsetY,
        5,
        palette,
        overrides,
      );

      // 5. 状态/表情小叠加像素
      drawPetMoodOverlay(
        ctx,
        action,
        LOGICAL_WIDTH / 2 + offsetX,
        baseY + offsetY,
        5,
        tick,
        reducedMotion,
        palette,
      );

      // 6. 漂浮互动粒子（文字自动保证与背景的对比度）
      if (!reducedMotion && particlesRef.current.length > 0) {
        ctx.font = '700 13px "JetBrains Mono", Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const nextParticles: FloatingParticle[] = [];
        for (const p of particlesRef.current) {
          p.life += 1;
          p.x += p.vx;
          p.y += p.vy;
          if (p.life < p.maxLife) {
            const alpha = Math.max(0, 1 - p.life / p.maxLife);
            ctx.globalAlpha = alpha;
            const preferred =
              p.colorKey === 'primary'
                ? palette.primaryInk
                : p.colorKey === 'secondary'
                  ? palette.secondaryInk
                  : p.colorKey === 'accent'
                    ? palette.accentInk
                    : palette[p.colorKey];
            ctx.fillStyle = pickContrastInk(palette.surfaceMuted, [preferred, palette.text]);
            ctx.fillText(p.text, Math.round(p.x), Math.round(p.y));
            nextParticles.push(p);
          }
        }
        ctx.globalAlpha = 1;
        particlesRef.current = nextParticles;
      }

      ctx.restore();
    };

    // 减少动效时仅绘制单帧静态清爽像素画，绝不空跑 RAF
    if (reducedMotion) {
      drawFrame();
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();
    const frameInterval = 1000 / 16; // 16 FPS 复古像素律动

    const loop = (now: number) => {
      if (now - lastTime >= frameInterval) {
        lastTime = now;
        tickRef.current += 1;
        drawFrame();
      }
      rafId = window.requestAnimationFrame(loop);
    };

    drawFrame();
    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [scopeRef, species, action, equippedItems, themeSignature, reducedMotion]);

  return (
    <div className="pet-stage-shell">
      <canvas
        ref={canvasRef}
        className="pet-stage-canvas"
        width={LOGICAL_WIDTH}
        height={LOGICAL_HEIGHT}
        aria-hidden="true"
      />
      <button
        type="button"
        className="pet-stage-hitbox"
        onClick={onPetTap}
        aria-label={`抚摸 ${petName}，触发互动吐槽`}
      >
        <span className="sr-only">点击抚摸宠物</span>
      </button>
      <span className="pet-stage-hint" aria-hidden="true">
        点小家伙摸头
      </span>
    </div>
  );
}
