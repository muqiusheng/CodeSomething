import React, {useCallback, useEffect, useId, useRef, useState} from 'react';
import {Link} from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import {
  Accessibility,
  AlertTriangle,
  ArrowLeft,
  ArrowUpCircle,
  Check,
  CheckCircle2,
  Cpu,
  Crosshair,
  FastForward,
  HeartPulse,
  Moon,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Server,
  Shield,
  Snowflake,
  Split,
  Sun,
  Trash2,
  Trophy,
  Waves,
  Zap,
} from 'lucide-react';
import {BrandMark} from '../../../components/layout/BrandMark';
import {useTheme, type PaletteId, type ResolvedTheme} from '../../../theme/theme';
import {
  ENEMY_DEFINITIONS,
  ENEMY_ORDER,
  GRID_COLS,
  GRID_ROWS,
  STORAGE_KEYS,
  TOWER_DEFINITIONS,
  TOWER_ORDER,
} from './config';
import {TowerDefenseEngine} from './engine';
import {renderTowerDefenseCanvas} from './renderer';
import {readCanvasTheme} from './themeColors';
import type {CanvasThemePalette, GameHudSnapshot, TargetPriority, TowerType} from './types';
import '../../../styles/game-tower-defense.css';

type ScopedThemePreference = 'inherit' | ResolvedTheme;
type ScopedPalettePreference = 'inherit' | PaletteId;
type ScopedMotionPreference = 'inherit' | 'reduce';

const TAP_MAX_DISPLACEMENT_PX = 10;

const PRIORITY_LABELS: Record<TargetPriority, string> = {
  first: '优先最靠前',
  strong: '优先高血量',
  close: '优先最近',
};

function TowerIcon({type, size = 18}: {type: TowerType; size?: number}) {
  switch (type) {
    case 'waf':
      return <Shield size={size} aria-hidden="true" />;
    case 'cdn':
      return <Snowflake size={size} aria-hidden="true" />;
    case 'nginx':
      return <Split size={size} aria-hidden="true" />;
    case 'breaker':
      return <Zap size={size} aria-hidden="true" />;
  }
}

function readSiteMotionReduced(): boolean {
  try {
    if (document.documentElement.dataset.motion === 'reduce') return true;
    return localStorage.getItem('cs-motion') === 'reduce';
  } catch {
    return document.documentElement.dataset.motion === 'reduce';
  }
}

function readScopedThemePref(): ScopedThemePreference {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.themeOverride);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Ignore storage read errors.
  }
  return 'inherit';
}

function readScopedPalettePref(validIds: readonly PaletteId[]): ScopedPalettePreference {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.paletteOverride) as PaletteId | null;
    if (saved && validIds.includes(saved)) return saved;
  } catch {
    // Ignore storage read errors.
  }
  return 'inherit';
}

function readScopedMotionPref(): ScopedMotionPreference {
  try {
    return localStorage.getItem(STORAGE_KEYS.motionOverride) === 'reduce' ? 'reduce' : 'inherit';
  } catch {
    return 'inherit';
  }
}

function writeScopedPref(key: string, value: string): void {
  try {
    if (value === 'inherit') {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage write errors.
  }
}

function GameAppearanceControls({
  themePref,
  effectiveTheme,
  palettePref,
  effectivePalette,
  palettes,
  onChangeTheme,
  onChangePalette,
}: {
  themePref: ScopedThemePreference;
  effectiveTheme: ResolvedTheme;
  palettePref: ScopedPalettePreference;
  effectivePalette: PaletteId;
  palettes: readonly {id: PaletteId; name: string; detail: string; badge?: string}[];
  onChangeTheme: (next: ScopedThemePreference) => void;
  onChangePalette: (next: ScopedPalettePreference) => void;
}) {
  const modeGroupName = useId();
  const paletteGroupName = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dark = effectiveTheme === 'dark';
  const toggleLabel = dark ? '切换到浅色模式（仅当前游戏）' : '切换到深色模式（仅当前游戏）';

  return (
    <div className="theme-controls">
      <button
        className="theme-toggle"
        type="button"
        aria-label={toggleLabel}
        title={toggleLabel}
        onClick={() => onChangeTheme(dark ? 'light' : 'dark')}
      >
        {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
      </button>

      <Dialog.Root modal={false}>
        <Dialog.Trigger
          ref={triggerRef}
          className="theme-toggle palette-toggle"
          aria-label="选择游戏配色方案"
          title="选择游戏配色方案（仅作用于本页）"
        >
          <Palette size={18} aria-hidden="true" />
        </Dialog.Trigger>
        <Dialog.Content
          className="palette-popover td-palette-popover"
          aria-describedby={undefined}
          onCloseAutoFocus={event => {
            event.preventDefault();
            triggerRef.current?.focus({preventScroll: true});
          }}
        >
          <Dialog.Title className="sr-only">游戏外观快捷设置（仅作用于本页）</Dialog.Title>
          <fieldset className="theme-options">
            <legend>明暗模式（本页局部）</legend>
            <div className="theme-mode-grid">
              {(
                [
                  {value: 'light', short: '浅色'},
                  {value: 'dark', short: '深色'},
                  {value: 'inherit', short: '跟随站点'},
                ] as const
              ).map(({value, short}) => (
                <label className="theme-option theme-mode" key={value}>
                  <input
                    type="radio"
                    name={modeGroupName}
                    value={value}
                    checked={themePref === value}
                    onChange={() => onChangeTheme(value)}
                  />
                  <span>{short}</span>
                  {themePref === value && (
                    <Check className="theme-check" size={14} aria-hidden="true" />
                  )}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="theme-options">
            <legend>配色方案（本页局部）</legend>
            <div className="palette-quick-list">
              <label className="theme-option palette-quick-option">
                <input
                  type="radio"
                  name={paletteGroupName}
                  value="inherit"
                  checked={palettePref === 'inherit'}
                  onChange={() => onChangePalette('inherit')}
                />
                <span>跟随站点配色</span>
                {palettePref === 'inherit' && (
                  <Check className="theme-check" size={16} aria-hidden="true" />
                )}
              </label>
              {palettes.map(({id, name: label}) => (
                <label className="theme-option palette-quick-option" key={id}>
                  <input
                    type="radio"
                    name={paletteGroupName}
                    value={id}
                    checked={palettePref === id}
                    onChange={() => onChangePalette(id)}
                  />
                  <span
                    className="palette-swatches"
                    data-palette={id}
                    data-theme={effectiveTheme}
                    aria-hidden="true"
                  >
                    <i />
                    <i />
                  </span>
                  <span>{label}</span>
                  {id === 'emerald' && <span className="palette-badge">主配色</span>}
                  {palettePref === id && (
                    <Check className="theme-check" size={16} aria-hidden="true" />
                  )}
                  {palettePref === 'inherit' && effectivePalette === id && (
                    <span className="palette-badge">当前</span>
                  )}
                </label>
              ))}
            </div>
          </fieldset>
        </Dialog.Content>
      </Dialog.Root>
    </div>
  );
}

interface PointerGesture {
  pointerId: number;
  startX: number;
  startY: number;
  moved: boolean;
}

export function TowerDefensePage() {
  const {resolved: siteResolved, palette: sitePalette, palettes} = useTheme();
  const shellRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TowerDefenseEngine | null>(null);
  const themePaletteRef = useRef<CanvasThemePalette | null>(null);
  const canvasSizeRef = useRef({width: 720, height: 480});
  const activeGestureRef = useRef<PointerGesture | null>(null);
  const activePointerIdsRef = useRef<Set<number>>(new Set());

  const [themePref, setThemePref] = useState<ScopedThemePreference>(readScopedThemePref);
  const [palettePref, setPalettePref] = useState<ScopedPalettePreference>(() =>
    readScopedPalettePref(palettes.map(item => item.id)),
  );
  const [localMotionPref, setLocalMotionPref] = useState<ScopedMotionPreference>(
    readScopedMotionPref,
  );
  const [siteMotionReduced, setSiteMotionReduced] = useState<boolean>(readSiteMotionReduced);
  const [systemMotionReduced, setSystemMotionReduced] = useState<boolean>(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  const effectiveTheme: ResolvedTheme = themePref === 'inherit' ? siteResolved : themePref;
  const effectivePalette: PaletteId = palettePref === 'inherit' ? sitePalette : palettePref;
  const siteOrSystemReduced = siteMotionReduced || systemMotionReduced;
  const effectiveReducedMotion = siteOrSystemReduced || localMotionPref === 'reduce';

  // Construct engine once and bind React state listener cleanly across StrictMode remounts
  if (!engineRef.current) {
    const initialEngine = new TowerDefenseEngine(() => {});
    initialEngine.setReducedMotion(effectiveReducedMotion);
    engineRef.current = initialEngine;
  }
  const [hud, setHud] = useState<GameHudSnapshot>(() => engineRef.current!.getSnapshot());

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setSnapshotListener(snapshot => {
      setHud(snapshot);
    });
    setHud(engine.getSnapshot());
    return () => {
      engine.setSnapshotListener(() => {});
    };
  }, []);

  // Document title
  useEffect(() => {
    const previousTitle = document.title;
    document.title = '服务器保卫战 · 极客塔防 · 码起步';
    return () => {
      document.title = previousTitle;
    };
  }, []);

  // Read-only observation of site/system motion and global theme changes (never mutates html)
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncSiteInputs = () => {
      setSiteMotionReduced(readSiteMotionReduced());
      setSystemMotionReduced(media.matches);
      if (shellRef.current) {
        themePaletteRef.current = readCanvasTheme(shellRef.current);
      }
    };

    syncSiteInputs();
    media.addEventListener('change', syncSiteInputs);
    window.addEventListener('storage', syncSiteInputs);

    const observer = new MutationObserver(syncSiteInputs);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-palette', 'data-motion'],
    });

    return () => {
      media.removeEventListener('change', syncSiteInputs);
      window.removeEventListener('storage', syncSiteInputs);
      observer.disconnect();
    };
  }, []);

  // Sync effective reduced motion into engine immediately (clears historical beams/rings/particles)
  useEffect(() => {
    engineRef.current?.setReducedMotion(effectiveReducedMotion);
  }, [effectiveReducedMotion]);

  // Re-read computed CSS variables from the scoped game container whenever theme/palette changes
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      themePaletteRef.current = readCanvasTheme(shellRef.current);
    });
    return () => cancelAnimationFrame(frame);
  }, [effectiveTheme, effectivePalette]);

  // Main Canvas ResizeObserver + requestAnimationFrame loop with strict cleanup
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    themePaletteRef.current = readCanvasTheme(shellRef.current);

    const syncCanvasSize = () => {
      const rect = stage.getBoundingClientRect();
      const cssWidth = Math.max(280, Math.floor(rect.width));
      const cssHeight = Math.max(186, Math.round((cssWidth * GRID_ROWS) / GRID_COLS));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.round(cssWidth * dpr);
      canvas.height = Math.round(cssHeight * dpr);
      canvas.style.width = `${cssWidth}px`;
      canvas.style.height = `${cssHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      canvasSizeRef.current = {width: cssWidth, height: cssHeight};
    };

    syncCanvasSize();
    const resizeObserver = new ResizeObserver(syncCanvasSize);
    resizeObserver.observe(stage);

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;

      const engine = engineRef.current;
      const paletteSnapshot = themePaletteRef.current ?? readCanvasTheme(shellRef.current);
      themePaletteRef.current = paletteSnapshot;

      if (engine) {
        engine.step(rawDt);
        const {width, height} = canvasSizeRef.current;
        renderTowerDefenseCanvas(ctx, width, height, engine, paletteSnapshot);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
    };
  }, []);

  // Keyboard shortcuts that never hijack native interactive controls or key repeats
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        target.closest(
          'button, a, summary, input, textarea, select, [role="button"], [contenteditable="true"]',
        )
      ) {
        return;
      }

      const engine = engineRef.current;
      if (!engine) return;

      if (event.key === ' ') {
        event.preventDefault();
        if (engine.status === 'playing' || engine.status === 'paused') {
          engine.togglePause();
        }
      } else if (event.key === 'Escape') {
        engine.clearSelection();
      } else if (event.key.toLowerCase() === 'n') {
        engine.startNextWave();
      } else if (['1', '2', '3', '4'].includes(event.key)) {
        const idx = Number(event.key) - 1;
        const type = TOWER_ORDER[idx];
        if (type) engine.setArmedTower(type);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleThemePrefChange = useCallback((next: ScopedThemePreference) => {
    setThemePref(next);
    writeScopedPref(STORAGE_KEYS.themeOverride, next);
  }, []);

  const handlePalettePrefChange = useCallback((next: ScopedPalettePreference) => {
    setPalettePref(next);
    writeScopedPref(STORAGE_KEYS.paletteOverride, next);
  }, []);

  const toggleReducedMotion = useCallback(() => {
    const next: ScopedMotionPreference = localMotionPref === 'reduce' ? 'inherit' : 'reduce';
    setLocalMotionPref(next);
    writeScopedPref(STORAGE_KEYS.motionOverride, next);
  }, [localMotionPref]);

  const getCellFromPointer = useCallback(
    (clientX: number, clientY: number): {col: number; row: number} | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const col = Math.floor(((clientX - rect.left) / rect.width) * GRID_COLS);
      const row = Math.floor(((clientY - rect.top) / rect.height) * GRID_ROWS);
      if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return null;
      return {col, row};
    },
    [],
  );

  // Touch-safe gesture commit: never deduct compute on pointerdown; commit only on matching pointerup within tap threshold
  const handleCanvasPointerDown = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    activePointerIdsRef.current.add(event.pointerId);
    // Multi-touch cancels any pending single-tap placement
    if (activePointerIdsRef.current.size > 1) {
      activeGestureRef.current = null;
      return;
    }

    activeGestureRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    };
  }, []);

  const handleCanvasPointerMove = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      const gesture = activeGestureRef.current;
      if (gesture && gesture.pointerId === event.pointerId && !gesture.moved) {
        const dist = Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY);
        if (dist > TAP_MAX_DISPLACEMENT_PX) {
          gesture.moved = true;
        }
      }

      if (event.pointerType === 'touch') return;
      const cell = getCellFromPointer(event.clientX, event.clientY);
      engineRef.current?.setHoverCell(cell);
    },
    [getCellFromPointer],
  );

  const handleCanvasPointerUp = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      activePointerIdsRef.current.delete(event.pointerId);
      const gesture = activeGestureRef.current;
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      activeGestureRef.current = null;

      if (gesture.moved) return;
      const dist = Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY);
      if (dist > TAP_MAX_DISPLACEMENT_PX) return;

      const cell = getCellFromPointer(event.clientX, event.clientY);
      if (!cell) return;
      engineRef.current?.handleCellTap(cell.col, cell.row);
    },
    [getCellFromPointer],
  );

  const handleCanvasPointerCancel = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    activePointerIdsRef.current.delete(event.pointerId);
    if (activeGestureRef.current?.pointerId === event.pointerId) {
      activeGestureRef.current = null;
    }
  }, []);

  const handleCanvasPointerLeave = useCallback(() => {
    engineRef.current?.setHoverCell(null);
  }, []);

  const handleBlueprintClick = useCallback((type: TowerType) => {
    const engine = engineRef.current;
    if (!engine) return;
    // If an empty buildable tile is already selected, immediately build there
    if (engine.selectedCell && engine.selectedTowerId === null) {
      const built = engine.buildTowerAt(engine.selectedCell.col, engine.selectedCell.row, type);
      if (built) {
        engine.setArmedTower(type);
        return;
      }
    }
    engine.setArmedTower(type);
  }, []);

  const hpTone = hud.hp <= 6 ? 'is-danger' : hud.hp <= 12 ? 'is-warning' : 'is-success';
  const isGameOver = hud.status === 'victory' || hud.status === 'defeat';
  const wavePreview = hud.waveActive
    ? hud.currentWaveInfo
    : hud.nextWaveInfo ?? hud.currentWaveInfo;
  const showWaveBanner = !isGameOver && Boolean(wavePreview);
  const canStartWave = !isGameOver && !hud.waveActive && hud.wave < hud.totalWaves;
  const canPause = hud.status === 'playing' || hud.status === 'paused';

  const motionButtonTitle = siteOrSystemReduced
    ? '当前已继承站点或系统的减少动效偏好（游戏内无需重复关闭）'
    : localMotionPref === 'reduce'
      ? '已开启游戏内减少动效，点击恢复跟随站点'
      : '开启游戏内减少动效（仅作用于本页，禁用光束、震动与粒子）';

  return (
    <div
      ref={shellRef}
      className="td-shell"
      data-theme={effectiveTheme}
      data-palette={effectivePalette}
      data-motion={effectiveReducedMotion ? 'reduce' : 'system'}
      data-reduced-motion={effectiveReducedMotion ? 'true' : 'false'}
    >
      <header className="td-topbar">
        <div className="td-topbar-left">
          <Link to="/learn" className="td-brand-link" aria-label="码起步首页">
            <BrandMark />
            <span className="td-brand-copy">
              <strong>服务器保卫战</strong>
              <small>极客塔防 · 离线试玩原型</small>
            </span>
          </Link>
        </div>

        <div className="td-topbar-right">
          <Link
            to="/learn"
            className="td-ghost-link"
            aria-label="返回首页"
            title="返回首页"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span>返回首页</span>
          </Link>

          <button
            type="button"
            className="td-motion-btn"
            aria-pressed={effectiveReducedMotion}
            aria-label={effectiveReducedMotion ? '减少动效已开启' : '开启减少动效'}
            title={motionButtonTitle}
            onClick={toggleReducedMotion}
          >
            <Accessibility size={16} aria-hidden="true" />
            <span>{effectiveReducedMotion ? '已减动效' : '减动效'}</span>
          </button>

          <GameAppearanceControls
            themePref={themePref}
            effectiveTheme={effectiveTheme}
            palettePref={palettePref}
            effectivePalette={effectivePalette}
            palettes={palettes}
            onChangeTheme={handleThemePrefChange}
            onChangePalette={handlePalettePrefChange}
          />
        </div>
      </header>

      <main className="td-main" id="main" tabIndex={-1}>
        <section className="td-hud-grid" aria-label="机房实时状态">
          <article className={`td-stat-card ${hpTone}`}>
            <span className="td-stat-label">
              <HeartPulse size={14} aria-hidden="true" />
              机房健康度
            </span>
            <strong className="td-stat-value">
              {hud.hp}
              <small>/{hud.maxHp}</small>
            </strong>
          </article>

          <article className="td-stat-card is-primary">
            <span className="td-stat-label">
              <Cpu size={14} aria-hidden="true" />
              可用算力
            </span>
            <strong className="td-stat-value">{hud.compute}</strong>
          </article>

          <article className="td-stat-card">
            <span className="td-stat-label">
              <Waves size={14} aria-hidden="true" />
              异常波次
            </span>
            <strong className="td-stat-value">
              {hud.wave}
              <small>/{hud.totalWaves}</small>
            </strong>
          </article>

          <article className="td-stat-card">
            <span className="td-stat-label">
              <Crosshair size={14} aria-hidden="true" />
              已拦截包
            </span>
            <strong className="td-stat-value">{hud.kills}</strong>
          </article>

          <article className="td-stat-card td-stat-score">
            <span className="td-stat-label">
              <Trophy size={14} aria-hidden="true" />
              当前得分
            </span>
            <strong className="td-stat-value">
              {hud.score}
              <small>最高 {hud.bestScore}</small>
            </strong>
          </article>
        </section>

        <div className="td-workspace">
          <section className="td-arena-column" aria-label="网络拓扑战场">
            {showWaveBanner && wavePreview && (
              <div className="td-wave-banner" aria-live="polite">
                <div className="td-wave-banner-head">
                  <span className="td-wave-pill">
                    {hud.waveActive
                      ? `第 ${wavePreview.wave} 波进行中 · 剩余 ${hud.remainingInWave}`
                      : `下一波预告 · 第 ${wavePreview.wave} 波`}
                  </span>
                  <strong>{wavePreview.title}</strong>
                </div>
                <p className="td-wave-summary">{wavePreview.summary}</p>
                <div className="td-wave-tags">
                  {wavePreview.tags.map(tag => (
                    <span key={tag} className="td-tag-chip">
                      {tag}
                    </span>
                  ))}
                  <span className="td-tag-chip is-bonus">
                    清场赏金 +{wavePreview.clearBonus} 算力
                  </span>
                </div>
              </div>
            )}

            <div className={`td-stage-card ${isGameOver ? 'is-game-over' : ''}`}>
              <div className="td-stage-visual">
                <div className="td-canvas-wrap" ref={stageRef}>
                  <canvas
                    ref={canvasRef}
                    className="td-canvas"
                    role="img"
                    aria-label="服务器保卫战网络拓扑战场，轻点空闲机柜建塔，轻点已有防御塔升级或拆除"
                    onPointerDown={handleCanvasPointerDown}
                    onPointerMove={handleCanvasPointerMove}
                    onPointerUp={handleCanvasPointerUp}
                    onPointerCancel={handleCanvasPointerCancel}
                    onPointerLeave={handleCanvasPointerLeave}
                  />
                </div>

                {isGameOver && (
                  <div
                    className="td-result-overlay"
                    role="dialog"
                    aria-modal="false"
                    aria-labelledby="td-result-title"
                  >
                    <div className="td-result-card">
                      <span
                        className={`td-result-badge ${
                          hud.status === 'victory' ? 'is-victory' : 'is-defeat'
                        }`}
                      >
                        {hud.status === 'victory' ? (
                          <CheckCircle2 size={18} aria-hidden="true" />
                        ) : (
                          <AlertTriangle size={18} aria-hidden="true" />
                        )}
                        {hud.status === 'victory' ? '防线全胜 · 机房稳健' : '服务过载 · 机房宕机'}
                      </span>
                      <h2 id="td-result-title">
                        {hud.status === 'victory'
                          ? '守住全部 10 波攻势！'
                          : `止步于第 ${hud.wave} 波攻势`}
                      </h2>
                      <p className="td-result-desc">{hud.statusBanner}</p>

                      <dl className="td-result-stats">
                        <div>
                          <dt>本局得分</dt>
                          <dd>
                            {hud.score}
                            {hud.isNewBest && <span className="td-new-best">新纪录</span>}
                          </dd>
                        </div>
                        <div>
                          <dt>历史最高</dt>
                          <dd>{hud.bestScore}</dd>
                        </div>
                        <div>
                          <dt>成功拦截</dt>
                          <dd>{hud.kills} 包</dd>
                        </div>
                        <div>
                          <dt>漏包数量</dt>
                          <dd>{hud.leaked} 包</dd>
                        </div>
                        <div className="td-result-stat-wide">
                          <dt>剩余机房健康度</dt>
                          <dd>
                            {hud.hp} / {hud.maxHp}
                          </dd>
                        </div>
                      </dl>

                      <button
                        type="button"
                        className="button primary td-result-restart"
                        onClick={() => engineRef.current?.reset()}
                      >
                        <RotateCcw size={16} aria-hidden="true" />
                        <span>重新布防再来一局</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {!isGameOver && (
                <div className="td-controls-bar">
                  <button
                    type="button"
                    className="button primary td-wave-start-btn"
                    disabled={!canStartWave}
                    onClick={() => engineRef.current?.startNextWave()}
                  >
                    <Play size={16} aria-hidden="true" />
                    <span>
                      {hud.waveActive
                        ? `第 ${hud.wave} 波拦截中…`
                        : `开始第 ${hud.wave + 1} 波`}
                    </span>
                  </button>

                  <div className="td-controls-secondary">
                    <button
                      type="button"
                      className="button secondary td-ctrl-btn"
                      disabled={!canPause}
                      onClick={() => engineRef.current?.togglePause()}
                    >
                      {hud.status === 'paused' ? (
                        <Play size={15} aria-hidden="true" />
                      ) : (
                        <Pause size={15} aria-hidden="true" />
                      )}
                      <span>{hud.status === 'paused' ? '继续' : '暂停'}</span>
                    </button>

                    <div className="td-speed-group" role="group" aria-label="推演倍速">
                      <button
                        type="button"
                        className={hud.speed === 1 ? 'is-active' : ''}
                        aria-pressed={hud.speed === 1}
                        onClick={() => engineRef.current?.setSpeed(1)}
                      >
                        1×
                      </button>
                      <button
                        type="button"
                        className={hud.speed === 2 ? 'is-active' : ''}
                        aria-pressed={hud.speed === 2}
                        onClick={() => engineRef.current?.setSpeed(2)}
                      >
                        <FastForward size={13} aria-hidden="true" />
                        2×
                      </button>
                    </div>

                    <button
                      type="button"
                      className="button secondary td-ctrl-btn"
                      onClick={() => engineRef.current?.reset()}
                    >
                      <RotateCcw size={15} aria-hidden="true" />
                      <span>重开</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="td-status-line" role="status" aria-live="polite">
                <Server size={14} aria-hidden="true" />
                <span>{hud.statusBanner}</span>
              </div>
            </div>
          </section>

          <aside className="td-command-column" aria-label="防御调度台">
            {hud.selectedTower ? (
              <section className="td-panel td-inspector" aria-labelledby="td-inspector-title">
                <div className="td-panel-head">
                  <div className="td-inspector-title-row">
                    <span
                      className={`td-tower-badge tone-${TOWER_DEFINITIONS[hud.selectedTower.type].colorToken}`}
                    >
                      <TowerIcon type={hud.selectedTower.type} size={17} />
                    </span>
                    <div>
                      <h2 id="td-inspector-title">
                        {TOWER_DEFINITIONS[hud.selectedTower.type].name}
                      </h2>
                      <span className="td-inspector-sub">
                        Lv.{hud.selectedTower.level} / {hud.selectedTower.maxLevel} · 坐标 (
                        {hud.selectedTower.col + 1}, {hud.selectedTower.row + 1})
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="td-text-btn"
                    onClick={() => engineRef.current?.clearSelection()}
                  >
                    取消选中
                  </button>
                </div>

                <dl className="td-metrics-mini">
                  <div>
                    <dt>单次伤害</dt>
                    <dd>
                      {hud.selectedTower.damage}
                      {hud.selectedTower.nextStats && (
                        <em> → {hud.selectedTower.nextStats.damage}</em>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>覆盖半径</dt>
                    <dd>
                      {hud.selectedTower.range.toFixed(1)} 格
                      {hud.selectedTower.nextStats && (
                        <em> → {hud.selectedTower.nextStats.range.toFixed(1)}</em>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>攻速频率</dt>
                    <dd>
                      {hud.selectedTower.fireRate.toFixed(2)}/s
                      {hud.selectedTower.nextStats && (
                        <em> → {hud.selectedTower.nextStats.fireRate.toFixed(2)}</em>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>累计战绩</dt>
                    <dd>
                      {hud.selectedTower.kills} 击杀 · {hud.selectedTower.damageDealt} 伤害
                    </dd>
                  </div>
                </dl>

                {hud.selectedTower.type !== 'cdn' && (
                  <div className="td-priority-row">
                    <span>索敌策略</span>
                    <button
                      type="button"
                      className="button secondary td-priority-btn"
                      onClick={() => engineRef.current?.cycleSelectedTowerPriority()}
                    >
                      <Crosshair size={14} aria-hidden="true" />
                      <span>{PRIORITY_LABELS[hud.selectedTower.priority]}</span>
                    </button>
                  </div>
                )}

                <div className="td-inspector-actions">
                  {hud.selectedTower.upgradeCost !== null ? (
                    <button
                      type="button"
                      className="button primary td-action-full"
                      disabled={isGameOver || hud.compute < hud.selectedTower.upgradeCost}
                      onClick={() => engineRef.current?.upgradeSelectedTower()}
                    >
                      <ArrowUpCircle size={16} aria-hidden="true" />
                      <span>
                        升级至 Lv.{hud.selectedTower.level + 1}（{hud.selectedTower.upgradeCost}{' '}
                        算力）
                      </span>
                    </button>
                  ) : (
                    <div className="td-max-level-pill">已升级至最高性能 Lv.3</div>
                  )}

                  <button
                    type="button"
                    className="button secondary td-sell-btn"
                    disabled={isGameOver}
                    onClick={() => engineRef.current?.sellSelectedTower()}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    <span>拆除返还 +{hud.selectedTower.sellRefund} 算力</span>
                  </button>
                </div>
              </section>
            ) : null}

            <section className="td-panel td-build-dock" aria-labelledby="td-dock-title">
              <div className="td-panel-head">
                <div>
                  <h2 id="td-dock-title">防御节点蓝图</h2>
                  <p className="td-panel-hint">
                    {hud.selectedCell && !hud.selectedTower
                      ? `已选空位 (${hud.selectedCell.col + 1}, ${hud.selectedCell.row + 1})，点击蓝图直接部署`
                      : '选中蓝图后轻点战场空位即可部署，轻点已有节点可升级'}
                  </p>
                </div>
                <span className="td-tower-count">在役 {hud.towerCount}</span>
              </div>

              <div className="td-blueprint-grid">
                {TOWER_ORDER.map((type, index) => {
                  const def = TOWER_DEFINITIONS[type];
                  const affordable = hud.compute >= def.cost;
                  const armed = hud.armedTowerType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      className={`td-blueprint-card tone-${def.colorToken} ${
                        armed ? 'is-armed' : ''
                      } ${!affordable ? 'is-short' : ''}`}
                      aria-pressed={armed}
                      onClick={() => handleBlueprintClick(type)}
                    >
                      <div className="td-blueprint-top">
                        <span className={`td-tower-badge tone-${def.colorToken}`}>
                          <TowerIcon type={type} size={16} />
                        </span>
                        <div className="td-blueprint-name">
                          <strong>{def.name}</strong>
                          <span>{def.roleTag}</span>
                        </div>
                        <span className="td-cost-pill">{def.cost}</span>
                      </div>
                      <p className="td-blueprint-desc">{def.description}</p>
                      <div className="td-blueprint-foot">
                        <span>伤害 {def.levels[0].damage}</span>
                        <span>射程 {def.levels[0].range} 格</span>
                        <kbd aria-hidden="true">{index + 1}</kbd>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <details className="td-panel td-intel">
              <summary className="td-intel-summary">
                <span>异常流量图鉴与快捷键</span>
                <small>4 类威胁</small>
              </summary>
              <ul className="td-enemy-list">
                {ENEMY_ORDER.map(type => {
                  const def = ENEMY_DEFINITIONS[type];
                  return (
                    <li key={type} className="td-enemy-item">
                      <span className={`td-enemy-code ${def.isBoss ? 'is-boss' : ''}`}>
                        {def.code}
                      </span>
                      <div>
                        <strong>
                          {def.name}
                          <small>
                            HP {def.maxHp}
                            {def.shield > 0 ? ` · 护盾 ${def.shield}` : ''} · 赏金 +{def.bounty}
                          </small>
                        </strong>
                        <p>{def.description}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="td-shortcut-note">
                桌面快捷键（焦点非按钮/输入框时）：<code>1-4</code> 切换蓝图 · <code>N</code>{' '}
                下一波 · <code>Space</code> 暂停/继续 · <code>Esc</code> 取消选中
              </p>
            </details>
          </aside>
        </div>
      </main>
    </div>
  );
}
