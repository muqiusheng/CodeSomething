import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Link} from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Cpu,
  Database,
  Flame,
  Lightbulb,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Star,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react';
import {BrandMark} from '../../../components/layout/BrandMark';
import {PALETTES, useTheme, type PaletteId} from '../../../theme/theme';
import {GameAppearanceControls} from './GameAppearanceControls.tsx';
import {CAMPAIGN_LEVELS} from './levels.ts';
import {
  calculateStars,
  createPlayableBoard,
  evaluateBoard,
  findNextHint,
  generateProceduralLevel,
  hashString,
  rotateTileAt,
  tileKey,
} from './engine.ts';
import {
  getTodayDateKey,
  loadEndlessStats,
  loadLocalMotionOverride,
  loadLocalPaletteOverride,
  loadLocalThemeOverride,
  loadProgress,
  readSiteReducedMotion,
  recordEndlessClear,
  resetEndlessStreak,
  saveLevelRecord,
  saveLocalMotionOverride,
  saveLocalPaletteOverride,
  saveLocalThemeOverride,
  type ProgressMap,
} from './storage.ts';
import {PipeTile} from './PipeTile.tsx';
import type {
  EndlessSize,
  EndlessStats,
  GameMode,
  HintSuggestion,
  LevelDefinition,
  LocalMotionOverride,
  LocalThemeOverride,
  TileState,
} from './types.ts';
import '../../../styles/game-pipes.css';

type Phase = 'playing' | 'deploying' | 'won' | 'timeout';

const VALID_PALETTE_IDS: readonly PaletteId[] = PALETTES.map(p => p.id);

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function DataPipesPage() {
  // Read-only inheritance of site theme & palette (never calls site setters).
  const siteAppearance = useTheme();

  const [themeOverride, setThemeOverride] = useState<LocalThemeOverride>(() =>
    loadLocalThemeOverride(),
  );
  const [paletteOverride, setPaletteOverride] = useState<'inherit' | PaletteId>(() =>
    loadLocalPaletteOverride(VALID_PALETTE_IDS),
  );

  // Read-only inheritance of OS & site reduced-motion preferences + game-local override.
  const [localMotionOverride, setLocalMotionOverride] = useState<LocalMotionOverride>(() =>
    loadLocalMotionOverride(),
  );
  const [systemReducedMotion, setSystemReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );
  const [siteReducedMotion, setSiteReducedMotion] = useState<boolean>(() =>
    readSiteReducedMotion(),
  );

  const effectiveTheme = themeOverride === 'inherit' ? siteAppearance.resolved : themeOverride;
  const effectivePalette = paletteOverride === 'inherit' ? siteAppearance.palette : paletteOverride;
  const effectiveReducedMotion =
    systemReducedMotion || siteReducedMotion || localMotionOverride === 'reduce';

  const [mode, setMode] = useState<GameMode>('campaign');
  const [campaignIdx, setCampaignIdx] = useState<number>(0);
  const [endlessSize, setEndlessSize] = useState<EndlessSize>(5);
  const [endlessTimed, setEndlessTimed] = useState<boolean>(false);
  const [endlessSeed, setEndlessSeed] = useState<number>(
    () => (Date.now() & 0xfffffff) || 20261209,
  );
  const [timerDisabledForRun, setTimerDisabledForRun] = useState<boolean>(false);

  const todayKey = useMemo(() => getTodayDateKey(), []);

  const currentLevel: LevelDefinition = useMemo(() => {
    if (mode === 'campaign') {
      return CAMPAIGN_LEVELS[campaignIdx] ?? CAMPAIGN_LEVELS[0];
    }
    if (mode === 'daily') {
      return generateProceduralLevel({
        size: 5,
        seed: hashString(`cs-game-pipes-daily-${todayKey}`),
        mode: 'daily',
        labelText: todayKey,
        timed: false,
      });
    }
    return generateProceduralLevel({
      size: endlessSize,
      seed: endlessSeed,
      mode: 'endless',
      timed: endlessTimed,
    });
  }, [mode, campaignIdx, todayKey, endlessSize, endlessSeed, endlessTimed]);

  const initialBoard = useMemo(() => createPlayableBoard(currentLevel), [currentLevel]);

  const [tiles, setTiles] = useState<TileState[][]>(() => initialBoard.tiles);
  const [optimalMoves, setOptimalMoves] = useState<number>(() => initialBoard.optimalMoves);
  const [moves, setMoves] = useState<number>(0);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [hintsUsed, setHintsUsed] = useState<number>(0);
  const [activeHint, setActiveHint] = useState<HintSuggestion | null>(null);
  const [selectedCell, setSelectedCell] = useState<{row: number; col: number}>({row: 0, col: 0});
  const [phase, setPhase] = useState<Phase>('playing');
  const [deployStep, setDeployStep] = useState<number>(-1);
  const [wonStars, setWonStars] = useState<1 | 2 | 3>(3);

  const [progress, setProgress] = useState<ProgressMap>(() => loadProgress());
  const [endlessStats, setEndlessStats] = useState<EndlessStats>(() => loadEndlessStats());

  const tilesRef = useRef<TileState[][]>(tiles);
  tilesRef.current = tiles;

  const tileButtonsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const modalPrimaryBtnRef = useRef<HTMLButtonElement | null>(null);
  const wasModalOpenRef = useRef<boolean>(false);

  // Monotonic visible-only clock refs.
  const visibleAccumMsRef = useRef<number>(0);
  const segmentStartRef = useRef<number | null>(null);
  const runSettledRef = useRef<boolean>(false);
  const timeoutHandledRef = useRef<boolean>(false);

  // Deploy animation handles + snapshot of run metrics at solve moment.
  const deployRafRef = useRef<number | null>(null);
  const deployTimeoutRef = useRef<number | null>(null);
  const pendingWinMetricsRef = useRef<{moves: number; seconds: number; hints: number} | null>(null);

  const registerTileButton = useCallback(
    (row: number, col: number, el: HTMLButtonElement | null) => {
      const key = tileKey(row, col);
      if (el) tileButtonsRef.current.set(key, el);
      else tileButtonsRef.current.delete(key);
    },
    [],
  );

  const focusTile = useCallback((row: number, col: number) => {
    const el = tileButtonsRef.current.get(tileKey(row, col));
    el?.focus({preventScroll: false});
  }, []);

  // Sync document title cleanly.
  useEffect(() => {
    const prevTitle = document.title;
    document.title = '码起步 · 数据包大冒险（赛博接水管）';
    return () => {
      document.title = prevTitle;
    };
  }, []);

  // Listen to OS prefers-reduced-motion changes (read-only).
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setSystemReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Read-only watch of site-level html[data-motion] and cs-motion storage changes.
  useEffect(() => {
    const syncSiteMotion = () => setSiteReducedMotion(readSiteReducedMotion());
    syncSiteMotion();

    const observer = new MutationObserver(syncSiteMotion);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-motion'],
    });
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === 'cs-motion') {
        syncSiteMotion();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      observer.disconnect();
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const clearDeployAnimation = useCallback(() => {
    if (deployRafRef.current !== null) {
      cancelAnimationFrame(deployRafRef.current);
      deployRafRef.current = null;
    }
    if (deployTimeoutRef.current !== null) {
      window.clearTimeout(deployTimeoutRef.current);
      deployTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => () => clearDeployAnimation(), [clearDeployAnimation]);

  const resetRunClock = useCallback(() => {
    visibleAccumMsRef.current = 0;
    segmentStartRef.current =
      typeof document !== 'undefined' && document.visibilityState === 'hidden'
        ? null
        : performance.now();
    timeoutHandledRef.current = false;
    runSettledRef.current = false;
    pendingWinMetricsRef.current = null;
  }, []);

  const getCurrentVisibleSeconds = useCallback((): number => {
    let totalMs = visibleAccumMsRef.current;
    if (segmentStartRef.current !== null) {
      totalMs += Math.max(0, performance.now() - segmentStartRef.current);
    }
    return Math.floor(totalMs / 1000);
  }, []);

  // Reset board state whenever level changes.
  useEffect(() => {
    clearDeployAnimation();
    resetRunClock();
    setTiles(initialBoard.tiles);
    setOptimalMoves(initialBoard.optimalMoves);
    setMoves(0);
    setElapsedSec(0);
    setHintsUsed(0);
    setActiveHint(null);
    setPhase('playing');
    setDeployStep(-1);
    setTimerDisabledForRun(false);

    let focusPos = {row: 0, col: 0};
    outer: for (let r = 0; r < initialBoard.tiles.length; r++) {
      for (let c = 0; c < initialBoard.tiles[r].length; c++) {
        if (!initialBoard.tiles[r][c].locked) {
          focusPos = {row: r, col: c};
          break outer;
        }
      }
    }
    setSelectedCell(focusPos);
  }, [initialBoard, clearDeployAnimation, resetRunClock]);

  const effectiveTimeLimit = timerDisabledForRun ? undefined : currentLevel.timeLimitSec;

  // Monotonic visible-only timer & pure timeout transition (no side effects inside state updaters).
  useEffect(() => {
    if (phase !== 'playing') {
      if (segmentStartRef.current !== null) {
        visibleAccumMsRef.current += Math.max(0, performance.now() - segmentStartRef.current);
        segmentStartRef.current = null;
      }
      return;
    }

    if (document.visibilityState === 'visible' && segmentStartRef.current === null) {
      segmentStartRef.current = performance.now();
    }

    const syncClock = () => {
      let totalMs = visibleAccumMsRef.current;
      if (segmentStartRef.current !== null) {
        totalMs += Math.max(0, performance.now() - segmentStartRef.current);
      }

      if (effectiveTimeLimit && totalMs >= effectiveTimeLimit * 1000) {
        if (!timeoutHandledRef.current && !runSettledRef.current) {
          timeoutHandledRef.current = true;
          visibleAccumMsRef.current = effectiveTimeLimit * 1000;
          segmentStartRef.current = null;
          setElapsedSec(effectiveTimeLimit);
          setPhase('timeout');
          if (mode === 'endless') {
            setEndlessStats(resetEndlessStreak());
          }
        }
        return;
      }

      const nextSec = Math.floor(totalMs / 1000);
      setElapsedSec(prev => (prev === nextSec ? prev : nextSec));
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (segmentStartRef.current !== null) {
          visibleAccumMsRef.current += Math.max(0, performance.now() - segmentStartRef.current);
          segmentStartRef.current = null;
        }
      } else {
        segmentStartRef.current = performance.now();
        syncClock();
      }
    };

    const intervalId = window.setInterval(syncClock, 200);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [phase, effectiveTimeLimit, mode]);

  const evaluation = useMemo(() => evaluateBoard(tiles), [tiles]);

  const settleVictoryOnce = useCallback(
    (finalMoves: number, finalSeconds: number, finalHints: number) => {
      if (runSettledRef.current) return;
      runSettledRef.current = true;
      pendingWinMetricsRef.current = null;

      const stars = calculateStars(finalMoves, optimalMoves, finalHints);
      setWonStars(stars);
      setPhase('won');

      if (mode === 'campaign') {
        setProgress(saveLevelRecord(currentLevel.id, stars, finalMoves, finalSeconds));
      } else {
        setEndlessStats(recordEndlessClear(mode === 'daily' ? todayKey : undefined));
      }
    },
    [optimalMoves, mode, currentLevel.id, todayKey],
  );

  // Trigger packet deploy sequence when board becomes solved.
  useEffect(() => {
    if (phase !== 'playing' || !evaluation.isSolved || runSettledRef.current) return;

    clearDeployAnimation();
    setActiveHint(null);

    // Freeze visible clock at exact solve instant.
    const finalSeconds = getCurrentVisibleSeconds();
    setElapsedSec(finalSeconds);
    pendingWinMetricsRef.current = {moves, seconds: finalSeconds, hints: hintsUsed};

    if (effectiveReducedMotion) {
      setDeployStep(evaluation.maxHop + 1);
      settleVictoryOnce(moves, finalSeconds, hintsUsed);
      return;
    }

    setPhase('deploying');
    const maxHop = Math.max(1, evaluation.maxHop);
    const totalMs = Math.min(900, Math.max(460, maxHop * 72));
    const startTs = performance.now();

    const stepFrame = (now: number) => {
      const progressRatio = Math.min(1, (now - startTs) / totalMs);
      const currentHop = Math.floor(progressRatio * (maxHop + 1));
      setDeployStep(currentHop);
      if (progressRatio < 1) {
        deployRafRef.current = requestAnimationFrame(stepFrame);
      } else {
        deployRafRef.current = null;
        deployTimeoutRef.current = window.setTimeout(() => {
          deployTimeoutRef.current = null;
          const metrics = pendingWinMetricsRef.current;
          if (metrics) {
            settleVictoryOnce(metrics.moves, metrics.seconds, metrics.hints);
          }
        }, 160);
      }
    };

    deployRafRef.current = requestAnimationFrame(stepFrame);
  }, [
    phase,
    evaluation.isSolved,
    evaluation.maxHop,
    effectiveReducedMotion,
    moves,
    hintsUsed,
    clearDeployAnimation,
    getCurrentVisibleSeconds,
    settleVictoryOnce,
  ]);

  // If reduced motion is enabled mid-deploy, cancel animation immediately and settle exactly once.
  useEffect(() => {
    if (phase === 'deploying' && effectiveReducedMotion) {
      clearDeployAnimation();
      setDeployStep(evaluation.maxHop + 1);
      const metrics = pendingWinMetricsRef.current;
      if (metrics) {
        settleVictoryOnce(metrics.moves, metrics.seconds, metrics.hints);
      }
    }
  }, [phase, effectiveReducedMotion, evaluation.maxHop, clearDeployAnimation, settleVictoryOnce]);

  // Manage focus cleanly when Victory / Timeout dialogs open and close.
  useEffect(() => {
    const modalOpen = phase === 'won' || phase === 'timeout';
    if (modalOpen) {
      wasModalOpenRef.current = true;
      const rafId = requestAnimationFrame(() => {
        modalPrimaryBtnRef.current?.focus({preventScroll: true});
      });
      return () => cancelAnimationFrame(rafId);
    }
    if (wasModalOpenRef.current) {
      wasModalOpenRef.current = false;
      const rafId = requestAnimationFrame(() => {
        focusTile(selectedCell.row, selectedCell.col);
      });
      return () => cancelAnimationFrame(rafId);
    }
    return undefined;
  }, [phase, focusTile, selectedCell.row, selectedCell.col]);

  // Rotate only unlocked tiles; locked tiles NEVER increment move count.
  const handleRotate = useCallback(
    (row: number, col: number, delta: 1 | -1 = 1) => {
      if (phase !== 'playing') return;
      const target = tilesRef.current[row]?.[col];
      if (!target || target.locked) return;
      setTiles(prev => rotateTileAt(prev, row, col, delta));
      setMoves(m => m + 1);
      setActiveHint(prev => (prev && prev.row === row && prev.col === col ? null : prev));
    },
    [phase],
  );

  const handleSelectCell = useCallback((row: number, col: number) => {
    setSelectedCell(prev => (prev.row === row && prev.col === col ? prev : {row, col}));
  }, []);

  const handleReset = useCallback(() => {
    clearDeployAnimation();
    resetRunClock();
    const fresh = createPlayableBoard(currentLevel);
    setTiles(fresh.tiles);
    setOptimalMoves(fresh.optimalMoves);
    setMoves(0);
    setElapsedSec(0);
    setHintsUsed(0);
    setActiveHint(null);
    setPhase('playing');
    setDeployStep(-1);
    setTimerDisabledForRun(false);
  }, [currentLevel, clearDeployAnimation, resetRunClock]);

  const handleHint = useCallback(() => {
    if (phase !== 'playing') return;
    const suggestion = findNextHint(tilesRef.current, evaluation);
    if (!suggestion) return;
    setActiveHint(suggestion);
    setSelectedCell({row: suggestion.row, col: suggestion.col});
    setHintsUsed(h => h + 1);
    focusTile(suggestion.row, suggestion.col);
  }, [phase, evaluation, focusTile]);

  const handleNextEndless = useCallback(() => {
    setEndlessSeed(prev => (((prev * 1664525 + 1013904223) >>> 0) % 999983) + 17);
  }, []);

  // Pure event handlers for game-local persistence (never inside state updaters).
  const handleToggleLocalMotion = useCallback(() => {
    const next: LocalMotionOverride = localMotionOverride === 'reduce' ? 'inherit' : 'reduce';
    saveLocalMotionOverride(next);
    setLocalMotionOverride(next);
  }, [localMotionOverride]);

  const handleThemeOverrideChange = useCallback((next: LocalThemeOverride) => {
    saveLocalThemeOverride(next);
    setThemeOverride(next);
  }, []);

  const handlePaletteOverrideChange = useCallback((next: 'inherit' | PaletteId) => {
    saveLocalPaletteOverride(next);
    setPaletteOverride(next);
  }, []);

  // Board-scoped keyboard navigation: roving tabIndex + real DOM focus, ignores Ctrl/Meta/Alt.
  const handleBoardKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const size = tilesRef.current.length;
      if (size === 0) return;

      let nextRow = selectedCell.row;
      let nextCol = selectedCell.col;
      let moved = false;

      if (event.key === 'ArrowUp' || event.key === 'w' || event.key === 'W') {
        nextRow = (selectedCell.row - 1 + size) % size;
        moved = true;
      } else if (event.key === 'ArrowDown' || event.key === 's' || event.key === 'S') {
        nextRow = (selectedCell.row + 1) % size;
        moved = true;
      } else if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
        nextCol = (selectedCell.col - 1 + size) % size;
        moved = true;
      } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
        nextCol = (selectedCell.col + 1) % size;
        moved = true;
      } else if (event.key === 'Home') {
        nextCol = 0;
        moved = true;
      } else if (event.key === 'End') {
        nextCol = size - 1;
        moved = true;
      } else if ((event.key === ' ' || event.key === 'Enter') && phase === 'playing') {
        event.preventDefault();
        handleRotate(selectedCell.row, selectedCell.col, event.shiftKey ? -1 : 1);
        return;
      } else if ((event.key === 'q' || event.key === 'Q') && phase === 'playing') {
        event.preventDefault();
        handleRotate(selectedCell.row, selectedCell.col, -1);
        return;
      }

      if (moved) {
        event.preventDefault();
        setSelectedCell({row: nextRow, col: nextCol});
        focusTile(nextRow, nextCol);
      }
    },
    [selectedCell, phase, handleRotate, focusTile],
  );

  // Lightweight H (hint) / R (reset) shortcuts only when no modifier key & not typing in inputs.
  useEffect(() => {
    const onWindowKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((event.key === 'h' || event.key === 'H') && phase === 'playing') {
        event.preventDefault();
        handleHint();
      } else if ((event.key === 'r' || event.key === 'R') && (phase === 'playing' || phase === 'timeout')) {
        event.preventDefault();
        handleReset();
      }
    };
    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [phase, handleHint, handleReset]);

  const totalCampaignStars = useMemo(
    () => CAMPAIGN_LEVELS.reduce((sum, lvl) => sum + (progress[lvl.id]?.stars ?? 0), 0),
    [progress],
  );
  const clearedCampaignCount = useMemo(
    () => CAMPAIGN_LEVELS.filter(lvl => Boolean(progress[lvl.id])).length,
    [progress],
  );
  const dailyClearedToday = endlessStats.dailyClearedDates.includes(todayKey);

  const remainingSec = effectiveTimeLimit ? Math.max(0, effectiveTimeLimit - elapsedSec) : null;
  const lowTime = remainingSec !== null && remainingSec <= 15 && phase === 'playing';
  const threeStarTarget = optimalMoves + Math.max(3, Math.ceil(optimalMoves * 0.25));
  const hasNextCampaign = mode === 'campaign' && campaignIdx < CAMPAIGN_LEVELS.length - 1;
  const inheritedReducedMotion = (systemReducedMotion || siteReducedMotion) && localMotionOverride !== 'reduce';

  return (
    <div
      className="pipes-page"
      data-theme={effectiveTheme}
      data-palette={effectivePalette}
      data-game-motion={effectiveReducedMotion ? 'reduce' : 'normal'}
    >
      {/* Top Toolbar */}
      <header className="pipes-topbar">
        <div className="pipes-topbar-main">
          <div className="pipes-topbar-left">
            <Link to="/learn" className="pipes-back-link" aria-label="返回码起步首页">
              <ArrowLeft size={16} aria-hidden="true" />
              <span>返回</span>
            </Link>
            <div className="pipes-brand">
              <BrandMark />
              <div className="pipes-brand-copy">
                <h1>数据包大冒险</h1>
                <span className="pipes-brand-sub">赛博接水管益智 · 路由连通挑战</span>
              </div>
            </div>
          </div>

          <div className="pipes-topbar-utilities">
            <button
              type="button"
              className={`pipes-motion-toggle ${effectiveReducedMotion ? 'is-active' : ''}`}
              aria-pressed={effectiveReducedMotion}
              title={
                inheritedReducedMotion
                  ? '已继承系统或站点的减少动效设置（可点击切换本页独立锁定）'
                  : localMotionOverride === 'reduce'
                    ? '本页已开启减少动效，点击恢复跟随系统/站点'
                    : '在本游戏内开启减少动效（不修改站点全局设置）'
              }
              onClick={handleToggleLocalMotion}
            >
              <Sparkles size={15} aria-hidden="true" />
              <span>
                {localMotionOverride === 'reduce'
                  ? '动效已减'
                  : inheritedReducedMotion
                    ? '跟随减动效'
                    : '减少动效'}
              </span>
            </button>

            <GameAppearanceControls
              themeOverride={themeOverride}
              paletteOverride={paletteOverride}
              effectiveTheme={effectiveTheme}
              effectivePalette={effectivePalette}
              siteTheme={siteAppearance.resolved}
              sitePalette={siteAppearance.palette}
              onThemeChange={handleThemeOverrideChange}
              onPaletteChange={handlePaletteOverrideChange}
            />
          </div>
        </div>

        <div className="pipes-mode-tabs" role="tablist" aria-label="游戏模式">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'campaign'}
            className={mode === 'campaign' ? 'is-active' : ''}
            onClick={() => setMode('campaign')}
          >
            <Trophy size={14} aria-hidden="true" />
            <span>闯关</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'daily'}
            className={mode === 'daily' ? 'is-active' : ''}
            onClick={() => setMode('daily')}
          >
            <Flame size={14} aria-hidden="true" />
            <span>每日</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'endless'}
            className={mode === 'endless' ? 'is-active' : ''}
            onClick={() => setMode('endless')}
          >
            <Shuffle size={14} aria-hidden="true" />
            <span>无尽</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="pipes-workspace">
        {/* Left: Playable Board & HUD */}
        <section className="pipes-stage-card" aria-label="管道拓扑棋盘">
          <div className="pipes-stage-header">
            <div className="pipes-level-heading">
              <div className="pipes-level-badges">
                <span className="pipes-badge pipes-badge--primary">
                  {mode === 'campaign'
                    ? `LEVEL ${String(currentLevel.index).padStart(2, '0')}`
                    : mode === 'daily'
                      ? 'DAILY'
                      : 'ENDLESS'}
                </span>
                <span className="pipes-badge">{currentLevel.difficulty}</span>
                {currentLevel.tags.map(tag => (
                  <span key={tag} className="pipes-badge pipes-badge--muted">
                    {tag}
                  </span>
                ))}
              </div>
              <h2>{currentLevel.title}</h2>
              <p>{currentLevel.subtitle}</p>
            </div>

            <div className="pipes-hud-metrics" aria-label="当前局状态">
              <div className="pipes-metric">
                <span className="pipes-metric-label">步数（双向最优 {optimalMoves}）</span>
                <strong className="pipes-metric-value">
                  {moves}
                  <small> / ≤{threeStarTarget} 三星</small>
                </strong>
              </div>
              <div className={`pipes-metric ${lowTime ? 'is-danger' : ''}`}>
                <span className="pipes-metric-label">
                  {remainingSec !== null ? (
                    <>
                      <Timer size={12} aria-hidden="true" /> 倒计时
                    </>
                  ) : (
                    <>
                      <Clock3 size={12} aria-hidden="true" /> 用时
                    </>
                  )}
                </span>
                <strong className="pipes-metric-value">
                  {formatClock(remainingSec !== null ? remainingSec : elapsedSec)}
                </strong>
              </div>
            </div>
          </div>

          {/* Real-time Link Telemetry Strip */}
          <div className="pipes-telemetry" role="status" aria-live="polite">
            <span
              className={`pipes-telemetry-pill ${
                evaluation.connectedSinks === evaluation.totalSinks ? 'is-ok' : ''
              }`}
            >
              <Cpu size={14} aria-hidden="true" />
              目标服务器 {evaluation.connectedSinks}/{evaluation.totalSinks}
            </span>
            {evaluation.totalCaches > 0 && (
              <span
                className={`pipes-telemetry-pill pipes-telemetry-pill--cache ${
                  evaluation.connectedCaches === evaluation.totalCaches ? 'is-ok' : ''
                }`}
              >
                <Database size={14} aria-hidden="true" />
                串联缓存 {evaluation.connectedCaches}/{evaluation.totalCaches}
              </span>
            )}
            {evaluation.totalGateways > 0 && (
              <span
                className={`pipes-telemetry-pill pipes-telemetry-pill--gateway ${
                  evaluation.connectedGateways === evaluation.totalGateways ? 'is-ok' : ''
                }`}
              >
                <Lock size={14} aria-hidden="true" />
                串联网关 {evaluation.connectedGateways}/{evaluation.totalGateways}
              </span>
            )}
            <span className="pipes-telemetry-pill pipes-telemetry-pill--nodes">
              <Zap size={14} aria-hidden="true" />
              已通电 {evaluation.poweredKeys.size} 节点
            </span>
          </div>

          {/* Board Viewport */}
          <div className={`pipes-board-shell ${phase === 'deploying' ? 'is-deploying' : ''}`}>
            <div
              className="pipes-board"
              role="grid"
              aria-label={`${currentLevel.size} 乘 ${currentLevel.size} 数据管道棋盘`}
              style={{
                gridTemplateColumns: `repeat(${currentLevel.size}, minmax(0, 1fr))`,
              }}
              onKeyDown={handleBoardKeyDown}
            >
              {tiles.map((rowTiles, r) =>
                rowTiles.map((tile, c) => {
                  const key = tileKey(r, c);
                  const powered = evaluation.poweredKeys.has(key);
                  const featureVerified = evaluation.verifiedFeatureKeys.has(key);
                  const hop = evaluation.hopDistance.get(key);
                  const deployPulse =
                    (phase === 'deploying' || phase === 'won') &&
                    hop !== undefined &&
                    deployStep >= hop;
                  const hinted =
                    activeHint !== null && activeHint.row === r && activeHint.col === c;
                  const selected = selectedCell.row === r && selectedCell.col === c;

                  return (
                    <PipeTile
                      key={key}
                      tile={tile}
                      powered={powered}
                      featureVerified={featureVerified}
                      selected={selected}
                      hinted={hinted}
                      deployPulse={deployPulse}
                      compact={currentLevel.size >= 6}
                      tabIndex={selected ? 0 : -1}
                      registerButton={registerTileButton}
                      onRotate={handleRotate}
                      onSelect={handleSelectCell}
                    />
                  );
                }),
              )}
            </div>

            {phase === 'deploying' && (
              <div className="pipes-deploy-toast" role="status" aria-live="polite">
                <Zap size={16} aria-hidden="true" />
                <span>链路已闭合，正在发包验证（Deploy Packet）…</span>
              </div>
            )}

            {phase === 'won' && (
              <div className="pipes-overlay" role="dialog" aria-modal="true" aria-label="发包验证通过">
                <div className="pipes-modal-card">
                  <div className="pipes-modal-icon is-success">
                    <CheckCircle2 size={28} aria-hidden="true" />
                  </div>
                  <h3>200 OK · 数据包稳定送达！</h3>
                  <p className="pipes-modal-sub">所有目标服务器与必经检查点均已串联通过</p>

                  <div className="pipes-stars-row" aria-label={`获得 ${wonStars} 颗星`}>
                    {[1, 2, 3].map(idx => (
                      <Star
                        key={idx}
                        size={28}
                        aria-hidden="true"
                        className={idx <= wonStars ? 'is-earned' : 'is-empty'}
                        fill={idx <= wonStars ? 'currentColor' : 'none'}
                      />
                    ))}
                  </div>

                  <dl className="pipes-result-stats">
                    <div>
                      <dt>本局步数</dt>
                      <dd>{moves} 步</dd>
                    </div>
                    <div>
                      <dt>双向最优</dt>
                      <dd>{optimalMoves} 步</dd>
                    </div>
                    <div>
                      <dt>通关用时</dt>
                      <dd>{formatClock(elapsedSec)}</dd>
                    </div>
                  </dl>

                  <div className="pipes-modal-actions">
                    {hasNextCampaign && (
                      <button
                        ref={modalPrimaryBtnRef}
                        type="button"
                        className="button primary"
                        onClick={() =>
                          setCampaignIdx(i => Math.min(CAMPAIGN_LEVELS.length - 1, i + 1))
                        }
                      >
                        <Play size={15} aria-hidden="true" />
                        <span>下一关</span>
                      </button>
                    )}
                    {mode === 'endless' && (
                      <button
                        ref={modalPrimaryBtnRef}
                        type="button"
                        className="button primary"
                        onClick={handleNextEndless}
                      >
                        <Shuffle size={15} aria-hidden="true" />
                        <span>挑战下一局</span>
                      </button>
                    )}
                    {mode === 'daily' && (
                      <button
                        ref={modalPrimaryBtnRef}
                        type="button"
                        className="button primary"
                        onClick={() => {
                          setMode('endless');
                          handleNextEndless();
                        }}
                      >
                        <Shuffle size={15} aria-hidden="true" />
                        <span>去无尽模式继续</span>
                      </button>
                    )}
                    <button
                      ref={!hasNextCampaign && mode === 'campaign' ? modalPrimaryBtnRef : undefined}
                      type="button"
                      className="button secondary"
                      onClick={handleReset}
                    >
                      <RotateCcw size={15} aria-hidden="true" />
                      <span>再刷一次</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {phase === 'timeout' && (
              <div className="pipes-overlay" role="dialog" aria-modal="true" aria-label="链路超时">
                <div className="pipes-modal-card">
                  <div className="pipes-modal-icon is-danger">
                    <ShieldAlert size={28} aria-hidden="true" />
                  </div>
                  <h3>504 Timeout · 发包超时</h3>
                  <p className="pipes-modal-sub">
                    倒计时已归零，你可以立即重试冲星，或关闭本局倒计时轻松练手。
                  </p>
                  <div className="pipes-modal-actions">
                    <button
                      ref={modalPrimaryBtnRef}
                      type="button"
                      className="button primary"
                      onClick={handleReset}
                    >
                      <RotateCcw size={15} aria-hidden="true" />
                      <span>立即重试</span>
                    </button>
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => {
                        timeoutHandledRef.current = false;
                        segmentStartRef.current =
                          document.visibilityState === 'visible' ? performance.now() : null;
                        setTimerDisabledForRun(true);
                        setPhase('playing');
                      }}
                    >
                      <Play size={15} aria-hidden="true" />
                      <span>不限时继续</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Action Toolbar */}
          <div className="pipes-actions-bar">
            <button
              type="button"
              className="button secondary"
              disabled={phase !== 'playing'}
              onClick={handleHint}
            >
              <Lightbulb size={15} aria-hidden="true" />
              <span>提示下一步</span>
              <kbd>H</kbd>
            </button>
            <button type="button" className="button secondary" onClick={handleReset}>
              <RotateCcw size={15} aria-hidden="true" />
              <span>重置本关</span>
              <kbd>R</kbd>
            </button>
            {mode === 'endless' && (
              <button type="button" className="button primary" onClick={handleNextEndless}>
                <RefreshCw size={15} aria-hidden="true" />
                <span>换一局拓扑</span>
              </button>
            )}
          </div>

          {activeHint && (
            <div className="pipes-hint-banner" role="status" aria-live="polite">
              <Lightbulb size={15} aria-hidden="true" />
              <span>{activeHint.reason}</span>
            </div>
          )}
        </section>

        {/* Right: Level Selector / Endless Config & Legend */}
        <aside className="pipes-sidebar-col">
          {mode === 'campaign' && (
            <section className="pipes-panel" aria-labelledby="pipes-levels-heading">
              <div className="pipes-panel-head">
                <h2 id="pipes-levels-heading">关卡进度</h2>
                <span className="pipes-panel-stat">
                  <Star size={14} aria-hidden="true" fill="currentColor" />
                  {totalCampaignStars} / {CAMPAIGN_LEVELS.length * 3}（已通 {clearedCampaignCount}/
                  {CAMPAIGN_LEVELS.length}）
                </span>
              </div>
              <div className="pipes-level-grid">
                {CAMPAIGN_LEVELS.map((lvl, idx) => {
                  const rec = progress[lvl.id];
                  const active = idx === campaignIdx;
                  return (
                    <button
                      key={lvl.id}
                      type="button"
                      className={`pipes-level-card ${active ? 'is-current' : ''} ${
                        rec ? 'is-cleared' : ''
                      }`}
                      aria-current={active ? 'true' : undefined}
                      onClick={() => setCampaignIdx(idx)}
                    >
                      <div className="pipes-level-card-top">
                        <span className="pipes-level-num">{String(lvl.index).padStart(2, '0')}</span>
                        <span className="pipes-level-size">
                          {lvl.size}×{lvl.size}
                        </span>
                      </div>
                      <strong className="pipes-level-name">{lvl.title}</strong>
                      <div
                        className="pipes-level-stars"
                        aria-label={rec ? `已获 ${rec.stars} 星` : '未通关'}
                      >
                        {[1, 2, 3].map(s => (
                          <Star
                            key={s}
                            size={12}
                            aria-hidden="true"
                            className={rec && s <= rec.stars ? 'is-earned' : 'is-empty'}
                            fill={rec && s <= rec.stars ? 'currentColor' : 'none'}
                          />
                        ))}
                        {lvl.timeLimitSec && (
                          <Timer size={11} aria-hidden="true" className="pipes-level-timer-icon" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {mode === 'daily' && (
            <section className="pipes-panel" aria-labelledby="pipes-daily-heading">
              <div className="pipes-panel-head">
                <h2 id="pipes-daily-heading">每日固定拓扑</h2>
                <span className={`pipes-badge ${dailyClearedToday ? 'pipes-badge--success' : ''}`}>
                  {dailyClearedToday ? '今日已通关' : '待挑战'}
                </span>
              </div>
              <p className="pipes-panel-desc">
                基于日期种子 <code>{todayKey}</code> 自动生成 5×5
                双终点拓扑，先建必达连通树再填充防火墙与干扰管网，保证 100% 可解。
              </p>
              <dl className="pipes-mini-stats">
                <div>
                  <dt>每日打卡天数</dt>
                  <dd>{endlessStats.dailyClearedDates.length} 天</dd>
                </div>
                <div>
                  <dt>随机局总通关</dt>
                  <dd>{endlessStats.totalCleared} 局</dd>
                </div>
              </dl>
            </section>
          )}

          {mode === 'endless' && (
            <section className="pipes-panel" aria-labelledby="pipes-endless-heading">
              <div className="pipes-panel-head">
                <h2 id="pipes-endless-heading">无尽随机拓扑</h2>
                <span className="pipes-panel-stat">连胜 {endlessStats.currentStreak}</span>
              </div>
              <p className="pipes-panel-desc">
                每局动态构建源→目标连通树并校验可解性，再补充防火墙与干扰管网，绝无死局。
              </p>

              <div className="pipes-control-group">
                <span className="pipes-control-label">棋盘规模</span>
                <div className="pipes-size-pills">
                  {([4, 5, 6] as const).map(sz => (
                    <button
                      key={sz}
                      type="button"
                      className={endlessSize === sz ? 'is-active' : ''}
                      onClick={() => {
                        setEndlessSize(sz);
                        handleNextEndless();
                      }}
                    >
                      {sz}×{sz} {sz === 4 ? '轻量' : sz === 5 ? '标准' : '高难'}
                    </button>
                  ))}
                </div>
              </div>

              <label className="pipes-switch-row">
                <input
                  type="checkbox"
                  checked={endlessTimed}
                  onChange={e => setEndlessTimed(e.target.checked)}
                />
                <span>开启极速倒计时模式</span>
              </label>

              <dl className="pipes-mini-stats">
                <div>
                  <dt>累计通关</dt>
                  <dd>{endlessStats.totalCleared} 局</dd>
                </div>
                <div>
                  <dt>最高连胜</dt>
                  <dd>{endlessStats.bestStreak} 局</dd>
                </div>
              </dl>
            </section>
          )}

          {/* Legend & Controls Guide */}
          <section className="pipes-panel" aria-labelledby="pipes-legend-heading">
            <div className="pipes-panel-head">
              <h2 id="pipes-legend-heading">节点图例与操作</h2>
              <ShieldCheck size={16} aria-hidden="true" className="pipes-panel-icon" />
            </div>
            <ul className="pipes-legend-list">
              <li>
                <span className="pipes-legend-swatch is-source">SRC</span>
                <div>
                  <strong>数据源 Producer</strong>
                  <span>发出赛博数据流，固定不可旋转</span>
                </div>
              </li>
              <li>
                <span className="pipes-legend-swatch is-sink">SRV</span>
                <div>
                  <strong>目标服务器 Consumer</strong>
                  <span>所有终点服务器均需导通点亮</span>
                </div>
              </li>
              <li>
                <span className="pipes-legend-swatch is-cache">C</span>
                <div>
                  <strong>必经缓存节点 Cache</strong>
                  <span>必须串联在源→目标有效通路上（死胡同旁支无效）</span>
                </div>
              </li>
              <li>
                <span className="pipes-legend-swatch is-gateway">GW</span>
                <div>
                  <strong>加密网关 Gateway</strong>
                  <span>必须串联在源→目标有效通路上完成路由加密</span>
                </div>
              </li>
              <li>
                <span className="pipes-legend-swatch is-firewall">×</span>
                <div>
                  <strong>防火墙 Firewall</strong>
                  <span>固定屏障，不可旋转且阻断数据流</span>
                </div>
              </li>
            </ul>
            <p className="pipes-controls-hint">
              左键点击顺时针旋转、右键逆时针旋转；聚焦棋盘后支持方向键 / WASD 移动真实焦点，空格 /
              回车旋转（Shift+空格 / Q 逆转），H 提示，R 重置。
            </p>
          </section>
        </aside>
      </main>
    </div>
  );
}
