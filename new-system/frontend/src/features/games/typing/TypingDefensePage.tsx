import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Link} from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  Crosshair,
  Keyboard,
  Pause,
  Play,
  RotateCcw,
  Shield,
  ShieldAlert,
  Sparkles,
  Target,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {BrandMark} from '../../../components/layout/BrandMark';
import {ThemeToggle} from '../../../components/shared/ThemeControls';
import {
  clampPacketX,
  computeMetrics,
  computeSpawnInterval,
  computeWaveTarget,
  currentHintOf,
  currentWordOf,
  empGainForPacket,
  findAutoLockTarget,
  nextEntityId,
  pickNextCycleTarget,
  scoreForPacket,
  spawnEnemyPacket,
} from './engine';
import {TypingSoundEngine} from './soundEngine';
import {
  loadGameMotionOverride,
  loadHighScores,
  loadSettings,
  readSiteMotionPreference,
  saveGameMotionOverride,
  savePackHighScore,
  saveSettings,
} from './storage';
import type {
  ColorRole,
  DifficultyId,
  EmpRing,
  EnemyPacket,
  FloatingPopup,
  GameHudState,
  HighScoreMap,
  LaserBeam,
  SparkParticle,
  TypingSettings,
  WordPackId,
} from './types';
import {DIFFICULTIES, getDifficultyConfig, WORD_PACKS} from './wordBank';
import '../../../styles/game-typing.css';

interface ArenaSnapshot {
  packets: EnemyPacket[];
  lasers: LaserBeam[];
  particles: SparkParticle[];
  popups: FloatingPopup[];
  empRings: EmpRing[];
  hud: GameHudState;
  gameTimeMs: number;
}

const GATEWAY_Y = 89; // % height where packets breach the core gateway
const TURRET_X = 50;
const TURRET_Y = 93;

function readSiteReducedMotion(): boolean {
  if (typeof document !== 'undefined' && document.documentElement.dataset.motion === 'reduce') {
    return true;
  }
  return readSiteMotionPreference() === 'reduce';
}

function createInitialHud(difficulty: DifficultyId): GameHudState {
  const cfg = getDifficultyConfig(difficulty);
  return {
    phase: 'ready',
    score: 0,
    wave: 1,
    waveDefeated: 0,
    waveTarget: computeWaveTarget(1),
    integrity: cfg.maxIntegrity,
    maxIntegrity: cfg.maxIntegrity,
    combo: 0,
    maxCombo: 0,
    empCharge: 0,
    empUsed: 0,
    defeated: 0,
    correctChars: 0,
    totalChars: 0,
    elapsedMs: 0,
    wpm: 0,
    cpm: 0,
    accuracy: 100,
    isNewRecord: false,
    lockedId: null,
    gatewayAlertUntil: 0,
    screenShakeUntil: 0,
    waveBanner: null,
    statusMessage: '选择词库与难度后启动防卫，聚焦战场后敲击键盘即可锁定入侵节点。',
  };
}

function createInitialSnapshot(difficulty: DifficultyId): ArenaSnapshot {
  return {
    packets: [],
    lasers: [],
    particles: [],
    popups: [],
    empRings: [],
    hud: createInitialHud(difficulty),
    gameTimeMs: 0,
  };
}

function spawnParticles(
  x: number,
  y: number,
  colorRole: ColorRole,
  count: number,
  gameTimeMs: number,
): SparkParticle[] {
  const list: SparkParticle[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const dist = 26 + Math.random() * 42;
    list.push({
      id: nextEntityId('sp'),
      x,
      y,
      dx: Math.round(Math.cos(angle) * dist),
      dy: Math.round(Math.sin(angle) * dist),
      colorRole,
      createdAt: gameTimeMs,
    });
  }
  return list;
}

function isImeOrIgnoredKey(event: React.KeyboardEvent): boolean {
  if (event.defaultPrevented || event.repeat) return true;
  if (event.ctrlKey || event.metaKey || event.altKey) return true;
  const native = event.nativeEvent as KeyboardEvent & {keyCode?: number};
  if (native.isComposing || event.key === 'Process' || native.keyCode === 229) return true;
  return false;
}

export function TypingDefensePage() {
  const [settings, setSettings] = useState<TypingSettings>(() => loadSettings());
  const [highScores, setHighScores] = useState<HighScoreMap>(() => loadHighScores());
  const [osReduceMotion, setOsReduceMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );
  const [siteReduceMotion, setSiteReduceMotion] = useState<boolean>(() => readSiteReducedMotion());
  const [localReduceMotion, setLocalReduceMotion] = useState<boolean>(
    () => loadGameMotionOverride() === 'reduce',
  );
  const [mobileInputValue, setMobileInputValue] = useState('');
  const [inputNotice, setInputNotice] = useState('');
  const [arenaWidth, setArenaWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? Math.min(window.innerWidth - 24, 1120) : 760,
  );
  const [viewportMetrics, setViewportMetrics] = useState<{height: number; compact: boolean}>(() => {
    const h =
      typeof window !== 'undefined'
        ? Math.round(window.visualViewport?.height ?? window.innerHeight)
        : 800;
    return {height: h, compact: false};
  });

  // Inherited OS or site reduced-motion strictly constrains the game and cannot be overridden locally.
  const inheritedReducedMotion = osReduceMotion || siteReduceMotion;
  const reducedMotion = useMemo(
    () => inheritedReducedMotion || localReduceMotion,
    [inheritedReducedMotion, localReduceMotion],
  );

  const [frame, setFrame] = useState<ArenaSnapshot>(() =>
    createInitialSnapshot(settings.difficulty),
  );

  // Unified simulation store using monotonic active `gameTimeMs` (freezes cleanly when paused)
  const simRef = useRef<{
    packets: EnemyPacket[];
    lasers: LaserBeam[];
    particles: SparkParticle[];
    popups: FloatingPopup[];
    empRings: EmpRing[];
    hud: GameHudState;
    lastWallTickAt: number;
    gameTimeMs: number;
    lastSpawnAt: number;
  }>({
    packets: [],
    lasers: [],
    particles: [],
    popups: [],
    empRings: [],
    hud: createInitialHud(settings.difficulty),
    lastWallTickAt: 0,
    gameTimeMs: 0,
    lastSpawnAt: 0,
  });

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const lastNonZeroVolumeRef = useRef(settings.volume > 0 ? settings.volume : 0.6);
  if (settings.volume > 0) {
    lastNonZeroVolumeRef.current = settings.volume;
  }

  const highScoresRef = useRef(highScores);
  highScoresRef.current = highScores;

  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;

  const arenaWidthRef = useRef(arenaWidth);
  arenaWidthRef.current = arenaWidth;

  const soundRef = useRef<TypingSoundEngine | null>(null);
  const rafRef = useRef<number | null>(null);
  const timersRef = useRef<Set<number>>(new Set());
  const arenaRef = useRef<HTMLElement | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);
  const isComposingRef = useRef(false);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
    return id;
  }, []);

  const flashInputNotice = useCallback(
    (msg: string) => {
      setInputNotice(msg);
      scheduleTimer(() => {
        setInputNotice(prev => (prev === msg ? '' : prev));
      }, 2200);
    },
    [scheduleTimer],
  );

  // Page title & read-only inheritance of OS + site reduced-motion (never writes html[data-motion] or cs-motion)
  useEffect(() => {
    const prevTitle = document.title;
    document.title = '码起步 · 霓虹黑客打字防卫战';

    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncOsMotion = () => setOsReduceMotion(media.matches);
    const syncSiteMotion = () => setSiteReduceMotion(readSiteReducedMotion());

    syncOsMotion();
    syncSiteMotion();

    media.addEventListener('change', syncOsMotion);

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
      document.title = prevTitle;
      media.removeEventListener('change', syncOsMotion);
      observer.disconnect();
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // Track visualViewport height for mobile soft keyboard compact layout
  useEffect(() => {
    const vv = window.visualViewport;
    const syncViewport = () => {
      const visualHeight = Math.round(vv?.height ?? window.innerHeight);
      const layoutHeight = window.innerHeight;
      const keyboardLikelyOpen = layoutHeight - visualHeight > 110;
      const compact = keyboardLikelyOpen || (window.innerWidth <= 768 && visualHeight < 540);
      setViewportMetrics({height: visualHeight, compact});
    };

    syncViewport();
    vv?.addEventListener('resize', syncViewport);
    vv?.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);

    return () => {
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
    };
  }, []);

  // Initialize & dispose Web Audio synthesizer + cleanup timers/rAF
  useEffect(() => {
    const engine = new TypingSoundEngine(settingsRef.current.muted, settingsRef.current.volume);
    soundRef.current = engine;
    const activeTimers = timersRef.current;
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      activeTimers.forEach(id => window.clearTimeout(id));
      activeTimers.clear();
      engine.dispose();
      soundRef.current = null;
    };
  }, []);

  // Sync volume & mute to audio engine and persist settings under cs-game-typing-settings
  useEffect(() => {
    soundRef.current?.setMuted(settings.muted);
    soundRef.current?.setVolume(settings.volume);
    saveSettings(settings);
  }, [settings]);

  const commitFrame = useCallback(() => {
    const sim = simRef.current;
    setFrame({
      packets: [...sim.packets],
      lasers: [...sim.lasers],
      particles: [...sim.particles],
      popups: [...sim.popups],
      empRings: [...sim.empRings],
      hud: {...sim.hud},
      gameTimeMs: sim.gameTimeMs,
    });
  }, []);

  // Observe actual arena width and clamp active packets so narrow viewports never clip edges
  useEffect(() => {
    const el = arenaRef.current;
    if (!el) return;

    const updateWidth = (width: number) => {
      if (!Number.isFinite(width) || width <= 0) return;
      const rounded = Math.round(width);
      arenaWidthRef.current = rounded;
      setArenaWidth(rounded);

      const sim = simRef.current;
      let changed = false;
      for (const packet of sim.packets) {
        const clamped = clampPacketX(packet, rounded);
        if (clamped !== packet.x) {
          packet.x = clamped;
          changed = true;
        }
      }
      if (changed) {
        commitFrame();
      }
    };

    updateWidth(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;

    const ro = new ResizeObserver(entries => {
      const entry = entries[0];
      if (entry) {
        updateWidth(entry.contentRect.width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [commitFrame]);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const finalizeGameOver = useCallback(() => {
    const sim = simRef.current;
    if (sim.hud.phase === 'gameover') return;
    sim.hud.phase = 'gameover';
    sim.hud.lockedId = null;
    const metrics = computeMetrics(sim.hud.correctChars, sim.hud.totalChars, sim.gameTimeMs);
    sim.hud.wpm = metrics.wpm;
    sim.hud.cpm = metrics.cpm;
    sim.hud.accuracy = metrics.accuracy;
    sim.hud.elapsedMs = sim.gameTimeMs;

    const {nextMap, isNewRecord} = savePackHighScore(
      highScoresRef.current,
      settingsRef.current.pack,
      {
        score: sim.hud.score,
        wave: sim.hud.wave,
        wpm: metrics.wpm,
        maxCombo: sim.hud.maxCombo,
      },
    );
    sim.hud.isNewRecord = isNewRecord;
    sim.hud.statusMessage = isNewRecord
      ? '核心网关已离线，但你刷新了本词库最高纪录！'
      : '核心网关防线被突破，查看复盘数据并再次应战。';
    highScoresRef.current = nextMap;
    setHighScores(nextMap);

    soundRef.current?.playGameOver();
    stopLoop();
    commitFrame();
  }, [commitFrame, stopLoop]);

  const checkWaveAdvance = useCallback(() => {
    const sim = simRef.current;
    if (sim.hud.waveDefeated < sim.hud.waveTarget) return;

    const cfg = getDifficultyConfig(settingsRef.current.difficulty);
    let totalBonus = 0;

    // Carry overflow kills into subsequent waves (e.g., when EMP clears multiple threats at once)
    while (sim.hud.waveDefeated >= sim.hud.waveTarget) {
      sim.hud.waveDefeated -= sim.hud.waveTarget;
      sim.hud.wave += 1;
      sim.hud.waveTarget = computeWaveTarget(sim.hud.wave);
      const waveBonus = Math.round(sim.hud.wave * 120 * cfg.scoreMultiplier);
      totalBonus += waveBonus;
      sim.hud.score += waveBonus;
      if (sim.hud.wave % 2 === 1 && sim.hud.integrity < sim.hud.maxIntegrity) {
        sim.hud.integrity += 1;
      }
    }

    sim.hud.waveBanner = {wave: sim.hud.wave, until: sim.gameTimeMs + 2200};
    sim.hud.statusMessage = `第 ${sim.hud.wave} 波入侵开始，奖励 +${totalBonus} 分！`;
    sim.popups.push({
      id: nextEntityId('pop'),
      x: 50,
      y: 34,
      text: `WAVE ${sim.hud.wave} +${totalBonus}`,
      colorRole: 'secondary',
      createdAt: sim.gameTimeMs,
    });
    soundRef.current?.playWaveUp();
  }, []);

  const runTick = useCallback(
    (wallNow: number) => {
      const sim = simRef.current;
      if (sim.hud.phase !== 'playing') {
        rafRef.current = null;
        return;
      }

      const rawDt = sim.lastWallTickAt > 0 ? (wallNow - sim.lastWallTickAt) / 1000 : 0.016;
      const dt = Math.min(0.08, Math.max(0, rawDt));
      sim.lastWallTickAt = wallNow;
      sim.gameTimeMs += dt * 1000;
      const gNow = sim.gameTimeMs;

      const cfg = getDifficultyConfig(settingsRef.current.difficulty);
      const spawnInterval = computeSpawnInterval(cfg, sim.hud.wave);

      // Spawn new threat packets based on paused-safe active clock
      if (
        sim.packets.length < cfg.maxConcurrent &&
        (sim.packets.length === 0 || gNow - sim.lastSpawnAt >= spawnInterval)
      ) {
        const spawned = spawnEnemyPacket(
          settingsRef.current.pack,
          cfg,
          sim.hud.wave,
          sim.packets,
          gNow,
          arenaWidthRef.current,
        );
        sim.packets.push(spawned);
        sim.lastSpawnAt = gNow;
      }

      // Advance enemy packets downward and handle gateway breaches
      const survivors: EnemyPacket[] = [];
      let breachedCount = 0;

      for (const packet of sim.packets) {
        const speedFactor = packet.slowedUntil > gNow ? 0.38 : 1;
        packet.y += packet.baseSpeed * speedFactor * dt;

        if (packet.y >= GATEWAY_Y) {
          breachedCount += 1;
          if (sim.hud.lockedId === packet.id) {
            sim.hud.lockedId = null;
          }
          sim.popups.push({
            id: nextEntityId('pop'),
            x: packet.x,
            y: GATEWAY_Y - 4,
            text: 'BREACH -1',
            colorRole: 'danger',
            createdAt: gNow,
          });
          if (!reducedMotionRef.current) {
            sim.particles.push(...spawnParticles(packet.x, GATEWAY_Y - 2, 'danger', 10, gNow));
          }
        } else {
          survivors.push(packet);
        }
      }

      sim.packets = survivors;

      if (breachedCount > 0) {
        sim.hud.integrity = Math.max(0, sim.hud.integrity - breachedCount);
        sim.hud.combo = 0;
        sim.hud.gatewayAlertUntil = gNow + 520;
        if (!reducedMotionRef.current) {
          sim.hud.screenShakeUntil = gNow + 340;
        }
        sim.hud.statusMessage =
          sim.hud.integrity > 0
            ? `告警：数据包突破防线！网关完整度剩余 ${sim.hud.integrity}/${sim.hud.maxIntegrity}`
            : '告警：核心网关已被击穿！';
        soundRef.current?.playGatewayAlarm(sim.hud.integrity <= 1);

        if (sim.hud.integrity <= 0) {
          finalizeGameOver();
          return;
        }
      }

      // Prune expired transient visual effects using active game clock
      sim.lasers = sim.lasers.filter(l => gNow - l.createdAt < l.duration);
      sim.particles = sim.particles.filter(p => gNow - p.createdAt < 560);
      sim.popups = sim.popups.filter(p => gNow - p.createdAt < 820);
      sim.empRings = sim.empRings.filter(r => gNow - r.createdAt < r.duration);

      if (sim.hud.waveBanner && gNow > sim.hud.waveBanner.until) {
        sim.hud.waveBanner = null;
      }

      const metrics = computeMetrics(sim.hud.correctChars, sim.hud.totalChars, gNow);
      sim.hud.wpm = metrics.wpm;
      sim.hud.cpm = metrics.cpm;
      sim.hud.accuracy = metrics.accuracy;
      sim.hud.elapsedMs = gNow;

      commitFrame();
      rafRef.current = requestAnimationFrame(runTick);
    },
    [commitFrame, finalizeGameOver],
  );

  const startLoop = useCallback(() => {
    stopLoop();
    simRef.current.lastWallTickAt = performance.now();
    rafRef.current = requestAnimationFrame(runTick);
  }, [runTick, stopLoop]);

  const focusBattleSurface = useCallback(() => {
    if (document.activeElement === mobileInputRef.current) return;
    arenaRef.current?.focus({preventScroll: true});
  }, []);

  const pauseGame = useCallback(
    (reason = '已暂停防卫任务，点击继续或重新开始。') => {
      const sim = simRef.current;
      if (sim.hud.phase !== 'playing') return;
      sim.hud.phase = 'paused';
      sim.hud.statusMessage = reason;
      stopLoop();
      commitFrame();
    },
    [commitFrame, stopLoop],
  );

  const resumeGame = useCallback(() => {
    const sim = simRef.current;
    if (sim.hud.phase !== 'paused') return;
    soundRef.current?.unlock();
    sim.hud.phase = 'playing';
    sim.hud.statusMessage = '防卫任务已恢复。';
    sim.lastWallTickAt = performance.now();
    commitFrame();
    startLoop();
    focusBattleSurface();
  }, [commitFrame, focusBattleSurface, startLoop]);

  const startNewGame = useCallback(
    (overridePack?: WordPackId, overrideDiff?: DifficultyId) => {
      const pack = overridePack ?? settingsRef.current.pack;
      const difficulty = overrideDiff ?? settingsRef.current.difficulty;
      const cfg = getDifficultyConfig(difficulty);

      soundRef.current?.unlock();
      soundRef.current?.playStart();

      const freshHud = createInitialHud(difficulty);
      freshHud.phase = 'playing';
      freshHud.waveBanner = {wave: 1, until: 1800};
      freshHud.statusMessage = '防卫协议已上线，直接敲击首字母自动锁定最近目标！';

      const firstPacket = spawnEnemyPacket(pack, cfg, 1, [], 0, arenaWidthRef.current);

      simRef.current = {
        packets: [firstPacket],
        lasers: [],
        particles: [],
        popups: [],
        empRings: [],
        hud: freshHud,
        lastWallTickAt: performance.now(),
        gameTimeMs: 0,
        lastSpawnAt: -Math.floor(cfg.spawnIntervalMs * 0.45),
      };

      setMobileInputValue('');
      setInputNotice('');
      commitFrame();
      startLoop();
      focusBattleSurface();
    },
    [commitFrame, focusBattleSurface, startLoop],
  );

  const togglePause = useCallback(() => {
    if (simRef.current.hud.phase === 'playing') {
      pauseGame();
    } else if (simRef.current.hud.phase === 'paused') {
      resumeGame();
    }
  }, [pauseGame, resumeGame]);

  const returnToSetup = useCallback(() => {
    stopLoop();
    const fresh = createInitialSnapshot(settingsRef.current.difficulty);
    simRef.current = {
      packets: fresh.packets,
      lasers: fresh.lasers,
      particles: fresh.particles,
      popups: fresh.popups,
      empRings: fresh.empRings,
      hud: fresh.hud,
      lastWallTickAt: 0,
      gameTimeMs: 0,
      lastSpawnAt: 0,
    };
    setMobileInputValue('');
    setInputNotice('');
    commitFrame();
  }, [commitFrame, stopLoop]);

  // Unified pause on browser tab hidden
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        pauseGame('切换标签页已自动暂停，随时点击继续防卫。');
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [pauseGame]);

  const handleCancelLock = useCallback(() => {
    const sim = simRef.current;
    if (sim.hud.phase !== 'playing' || !sim.hud.lockedId) return;
    const target = sim.packets.find(p => p.id === sim.hud.lockedId);
    if (target) {
      target.typedIndex = 0;
    }
    sim.hud.lockedId = null;
    sim.hud.statusMessage = '已解除目标锁定。';
    commitFrame();
  }, [commitFrame]);

  /** Cycle lock only when a different target exists; never wipes prefix when only 1 target remains. */
  const handleCycleLock = useCallback(() => {
    const sim = simRef.current;
    if (sim.hud.phase !== 'playing' || sim.packets.length === 0) return;
    soundRef.current?.unlock();

    const next = pickNextCycleTarget(sim.packets, sim.hud.lockedId);
    if (!next) return;

    if (sim.hud.lockedId && next.id === sim.hud.lockedId) {
      sim.hud.statusMessage = `当前仅剩 1 个威胁节点，保持锁定：${currentWordOf(next)}`;
      commitFrame();
      return;
    }

    if (sim.hud.lockedId) {
      const prev = sim.packets.find(p => p.id === sim.hud.lockedId);
      if (prev) prev.typedIndex = 0;
    }

    sim.hud.lockedId = next.id;
    sim.hud.statusMessage = `已切换锁定：${currentWordOf(next)}（${currentHintOf(next)}）`;
    soundRef.current?.playKeyClick(Math.max(0, sim.hud.combo));
    commitFrame();
  }, [commitFrame]);

  const handleTriggerEmp = useCallback(() => {
    const sim = simRef.current;
    if (sim.hud.phase !== 'playing') return;
    if (sim.hud.empCharge < 100) {
      flashInputNotice(`EMP 能量未满（${Math.floor(sim.hud.empCharge)}%）`);
      return;
    }

    const gNow = sim.gameTimeMs;
    const cfg = getDifficultyConfig(settingsRef.current.difficulty);
    soundRef.current?.unlock();
    soundRef.current?.playEmpShockwave();

    sim.hud.empCharge = 0;
    sim.hud.empUsed += 1;
    if (!reducedMotionRef.current) {
      sim.empRings.push({id: nextEntityId('emp'), createdAt: gNow, duration: 640});
      sim.hud.screenShakeUntil = gNow + 260;
    }

    let cleared = 0;
    let damagedBoss = 0;
    const remaining: EnemyPacket[] = [];

    for (const packet of sim.packets) {
      if (packet.kind === 'boss' && packet.stageIndex < packet.stages.length - 1) {
        packet.stageIndex += 1;
        packet.typedIndex = 0;
        packet.slowedUntil = gNow + 4500;
        packet.hitFlashUntil = gNow + 260;
        damagedBoss += 1;
        const pts = scoreForPacket(packet, sim.hud.combo, cfg.scoreMultiplier, true);
        sim.hud.score += pts;
        sim.popups.push({
          id: nextEntityId('pop'),
          x: packet.x,
          y: packet.y,
          text: `破甲 +${pts}`,
          colorRole: 'secondary',
          createdAt: gNow,
        });
        if (!reducedMotionRef.current) {
          sim.particles.push(...spawnParticles(packet.x, packet.y, 'secondary', 10, gNow));
        }
        remaining.push(packet);
      } else {
        cleared += 1;
        sim.hud.defeated += 1;
        sim.hud.waveDefeated += 1;
        const pts = scoreForPacket(packet, sim.hud.combo, cfg.scoreMultiplier, false);
        sim.hud.score += pts;
        if (sim.hud.lockedId === packet.id) {
          sim.hud.lockedId = null;
        }
        sim.popups.push({
          id: nextEntityId('pop'),
          x: packet.x,
          y: packet.y,
          text: `EMP +${pts}`,
          colorRole: 'accent',
          createdAt: gNow,
        });
        if (!reducedMotionRef.current) {
          sim.particles.push(...spawnParticles(packet.x, packet.y, 'accent', 9, gNow));
        }
      }
    }

    sim.packets = remaining;
    sim.hud.statusMessage =
      cleared > 0 || damagedBoss > 0
        ? `EMP 净化脉冲释放：清除 ${cleared} 个入侵节点${damagedBoss > 0 ? `，破甲减速 ${damagedBoss} 个 Boss` : ''}！`
        : 'EMP 净化脉冲已释放！';

    checkWaveAdvance();
    commitFrame();
  }, [checkWaveAdvance, commitFrame, flashInputNotice]);

  const handleCharacterInput = useCallback(
    (rawChar: string) => {
      const sim = simRef.current;
      if (sim.hud.phase !== 'playing') return;
      const char = rawChar.toLowerCase();
      if (!/^[a-z0-9]$/.test(char)) return;

      const gNow = sim.gameTimeMs;
      const cfg = getDifficultyConfig(settingsRef.current.difficulty);
      soundRef.current?.unlock();

      let target: EnemyPacket | null = null;
      if (sim.hud.lockedId) {
        target = sim.packets.find(p => p.id === sim.hud.lockedId) ?? null;
        if (!target) {
          sim.hud.lockedId = null;
        }
      }

      if (!target) {
        target = findAutoLockTarget(sim.packets, char);
        if (!target) {
          sim.hud.totalChars += 1;
          sim.hud.combo = 0;
          soundRef.current?.playErrorBuzz();
          sim.hud.statusMessage = `未匹配以 "${char}" 开头的威胁节点，连击中断。`;
          commitFrame();
          return;
        }
        sim.hud.lockedId = target.id;
      }

      const activeWord = currentWordOf(target);
      const expected = activeWord[target.typedIndex]?.toLowerCase();
      sim.hud.totalChars += 1;

      if (char !== expected) {
        sim.hud.combo = 0;
        target.shakeUntil = gNow + 260;
        soundRef.current?.playErrorBuzz();
        sim.hud.statusMessage = `输入失误：期望 "${expected ?? ''}"，已重置连击。`;
        commitFrame();
        return;
      }

      // Correct keystroke
      sim.hud.correctChars += 1;
      sim.hud.combo += 1;
      if (sim.hud.combo > sim.hud.maxCombo) {
        sim.hud.maxCombo = sim.hud.combo;
      }
      target.typedIndex += 1;
      target.hitFlashUntil = gNow + 110;

      const beamColor: ColorRole =
        target.kind === 'boss'
          ? 'secondary'
          : target.kind === 'flash'
            ? 'accent'
            : 'primary';

      const isStageFinished = target.typedIndex >= activeWord.length;

      sim.lasers.push({
        id: nextEntityId('beam'),
        fromX: TURRET_X,
        fromY: TURRET_Y,
        toX: target.x,
        toY: target.y + 3,
        createdAt: gNow,
        duration: isStageFinished ? 210 : 120,
        colorRole: beamColor,
        heavy: isStageFinished,
      });

      soundRef.current?.playKeyClick(sim.hud.combo);

      if (isStageFinished) {
        const hasNextArmorStage = target.stageIndex < target.stages.length - 1;
        if (hasNextArmorStage) {
          target.stageIndex += 1;
          target.typedIndex = 0;
          target.slowedUntil = Math.max(target.slowedUntil, gNow + 1200);
          const pts = scoreForPacket(target, sim.hud.combo, cfg.scoreMultiplier, true);
          sim.hud.score += pts;
          sim.hud.empCharge = Math.min(100, sim.hud.empCharge + empGainForPacket(target, true));
          soundRef.current?.playKillExplosion(false, true);
          sim.popups.push({
            id: nextEntityId('pop'),
            x: target.x,
            y: target.y,
            text: `ARMOR CRACK +${pts}`,
            colorRole: 'secondary',
            createdAt: gNow,
          });
          if (!reducedMotionRef.current) {
            sim.particles.push(...spawnParticles(target.x, target.y, 'secondary', 10, gNow));
          }
          sim.hud.statusMessage = `Boss 装甲已击碎！继续输入核心词条：${currentWordOf(target)}`;
        } else {
          const pts = scoreForPacket(target, sim.hud.combo, cfg.scoreMultiplier, false);
          sim.hud.score += pts;
          sim.hud.defeated += 1;
          sim.hud.waveDefeated += 1;
          sim.hud.empCharge = Math.min(100, sim.hud.empCharge + empGainForPacket(target, false));
          sim.hud.lockedId = null;
          sim.packets = sim.packets.filter(p => p.id !== target!.id);

          soundRef.current?.playKillExplosion(target.kind === 'boss', false);
          if (sim.hud.combo > 0 && sim.hud.combo % 10 === 0) {
            soundRef.current?.playComboChord(sim.hud.combo);
          }

          sim.popups.push({
            id: nextEntityId('pop'),
            x: target.x,
            y: target.y,
            text: `+${pts}`,
            colorRole: beamColor,
            createdAt: gNow,
          });
          if (!reducedMotionRef.current) {
            sim.particles.push(
              ...spawnParticles(
                target.x,
                target.y,
                beamColor,
                target.kind === 'boss' ? 16 : 10,
                gNow,
              ),
            );
          }

          sim.hud.statusMessage =
            sim.hud.empCharge >= 100
              ? 'EMP 能量已满 100%！按 Enter 或点击 EMP 按钮释放清屏冲击波。'
              : `已击毁 ${activeWord}（+${pts} 分）`;

          checkWaveAdvance();
        }
      }

      commitFrame();
    },
    [checkWaveAdvance, commitFrame],
  );

  // Scoped combat shortcuts on focusable battle arena (never hijacks buttons or Shift+Tab)
  const handleArenaKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    const sim = simRef.current;
    if (sim.hud.phase !== 'playing') return;
    if (isImeOrIgnoredKey(event)) return;

    const targetEl = event.target as HTMLElement | null;
    const isArenaOrPacket =
      targetEl === arenaRef.current || Boolean(targetEl?.closest('.gt-packet'));
    if (!isArenaOrPacket) return;

    if (event.key === 'Tab') {
      if (event.shiftKey || sim.packets.length === 0) return;
      event.preventDefault();
      handleCycleLock();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      handleCancelLock();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      handleTriggerEmp();
      return;
    }
    if (event.key === ' ') {
      event.preventDefault();
      return;
    }
    if (event.key.length === 1 && /^[a-zA-Z0-9]$/.test(event.key)) {
      event.preventDefault();
      handleCharacterInput(event.key);
    }
  };

  // Scoped combat shortcuts on mobile/tactical input (Shift+Tab preserves backward focus navigation)
  const handleMobileKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    const sim = simRef.current;
    if (sim.hud.phase !== 'playing') return;
    if (isImeOrIgnoredKey(event)) return;

    if (event.key === 'Tab') {
      if (event.shiftKey || sim.packets.length === 0) return;
      event.preventDefault();
      handleCycleLock();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      handleCancelLock();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      handleTriggerEmp();
    }
  };

  // Strict single-character consumption for soft keyboard input; blocks pasted/dropped multi-char bursts
  const consumeSingleMobileCommit = useCallback(
    (raw: string) => {
      setMobileInputValue('');
      if (!raw) return;

      if (raw.length > 1) {
        flashInputNotice('请逐字输入单个字母，已拦截多字符粘贴或整词填入');
        return;
      }
      if (/^[a-zA-Z0-9]$/.test(raw)) {
        handleCharacterInput(raw);
      } else if (raw.trim().length > 0) {
        flashInputNotice('请切换为英文键盘输入命令字母');
      }
    },
    [flashInputNotice, handleCharacterInput],
  );

  const handleMobileBeforeInput = (event: React.FormEvent<HTMLInputElement>) => {
    const native = event.nativeEvent as InputEvent;
    const type = native.inputType || '';
    if (
      type === 'insertFromPaste' ||
      type === 'insertFromDrop' ||
      type === 'insertFromYank' ||
      type === 'insertReplacementText'
    ) {
      event.preventDefault();
      flashInputNotice('已拦截粘贴或替换填入，请逐字敲击输入');
    }
  };

  const handleMobileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const val = event.target.value;
    if (isComposingRef.current) {
      setMobileInputValue(val);
      return;
    }
    consumeSingleMobileCommit(val);
  };

  const handleMobileCompositionStart = () => {
    isComposingRef.current = true;
  };

  const handleMobileCompositionEnd = (event: React.CompositionEvent<HTMLInputElement>) => {
    isComposingRef.current = false;
    consumeSingleMobileCommit(event.data || mobileInputValue);
  };

  const wakeMobileKeyboard = useCallback(() => {
    soundRef.current?.unlock();
    mobileInputRef.current?.focus({preventScroll: false});
  }, []);

  const handleArenaClick = () => {
    if (simRef.current.hud.phase !== 'playing') return;
    soundRef.current?.unlock();
    const isTouchLike =
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 768;
    if (isTouchLike) {
      wakeMobileKeyboard();
    } else {
      arenaRef.current?.focus({preventScroll: true});
    }
  };

  const toggleReducedMotion = () => {
    if (inheritedReducedMotion) return;
    const next = !localReduceMotion;
    setLocalReduceMotion(next);
    saveGameMotionOverride(next ? 'reduce' : 'normal');
  };

  const toggleMute = () => {
    soundRef.current?.unlock();
    setSettings(prev => {
      const currentlySilent = prev.muted || prev.volume === 0;
      if (currentlySilent) {
        const restoredVolume = prev.volume > 0 ? prev.volume : lastNonZeroVolumeRef.current || 0.6;
        return {...prev, muted: false, volume: restoredVolume};
      }
      return {...prev, muted: true};
    });
  };

  const handleVolumeChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const volume = Number(event.target.value);
    soundRef.current?.unlock();
    if (volume > 0) {
      lastNonZeroVolumeRef.current = volume;
    }
    setSettings(prev => ({...prev, volume, muted: volume === 0}));
  };

  const selectPack = (pack: WordPackId) => {
    soundRef.current?.unlock();
    setSettings(prev => ({...prev, pack}));
  };

  const selectDifficulty = (difficulty: DifficultyId) => {
    soundRef.current?.unlock();
    setSettings(prev => ({...prev, difficulty}));
    if (simRef.current.hud.phase === 'ready') {
      const fresh = createInitialSnapshot(difficulty);
      simRef.current = {
        packets: fresh.packets,
        lasers: fresh.lasers,
        particles: fresh.particles,
        popups: fresh.popups,
        empRings: fresh.empRings,
        hud: fresh.hud,
        lastWallTickAt: 0,
        gameTimeMs: 0,
        lastSpawnAt: 0,
      };
      setFrame(fresh);
    }
  };

  const {hud, packets, lasers, particles, popups, empRings, gameTimeMs} = frame;
  const lockedPacket = hud.lockedId ? packets.find(p => p.id === hud.lockedId) ?? null : null;
  const activePackMeta = WORD_PACKS.find(p => p.id === settings.pack) ?? WORD_PACKS[0];
  const activeDiffCfg = getDifficultyConfig(settings.difficulty);
  const currentPackRecord = highScores[settings.pack];
  const empReady = hud.empCharge >= 100;
  const isShaking = !reducedMotion && hud.screenShakeUntil > gameTimeMs;
  const isGatewayAlert = hud.gatewayAlertUntil > gameTimeMs;
  const isSilent = settings.muted || settings.volume === 0;
  const compactPlayingViewport = viewportMetrics.compact && hud.phase === 'playing';

  return (
    <div
      className="gt-shell"
      data-game-motion={reducedMotion ? 'reduce' : 'normal'}
      data-compact-viewport={compactPlayingViewport ? 'true' : 'false'}
      style={{'--gt-vvh': `${viewportMetrics.height}px`} as React.CSSProperties}
    >
      <header className="gt-topbar">
        <div className="gt-topbar-left">
          <Link
            to="/learn"
            className="gt-back-link"
            aria-label="返回码起步首页"
            title="返回码起步首页"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span className="gt-back-text">返回</span>
          </Link>
          <div className="gt-brand">
            <BrandMark />
            <div className="gt-brand-copy">
              <h1>霓虹黑客打字防卫战</h1>
              <span>纯前端互动原型 · Web Audio 合成音效</span>
            </div>
          </div>
        </div>

        <div className="gt-topbar-right">
          <div className="gt-audio-group" role="group" aria-label="音效控制">
            <button
              type="button"
              className="gt-tool-btn"
              onClick={toggleMute}
              aria-pressed={isSilent}
              aria-label={isSilent ? '开启音效' : '静音'}
              title={isSilent ? '开启音效（恢复上次音量）' : '静音'}
            >
              {isSilent ? (
                <VolumeX size={16} aria-hidden="true" />
              ) : (
                <Volume2 size={16} aria-hidden="true" />
              )}
              <span className="gt-tool-label">{isSilent ? '已静音' : '音效'}</span>
            </button>
            <input
              type="range"
              className="gt-volume-slider"
              min={0}
              max={1}
              step={0.05}
              value={isSilent ? 0 : settings.volume}
              onChange={handleVolumeChange}
              aria-label="音效音量"
              title={`音量 ${Math.round((isSilent ? 0 : settings.volume) * 100)}%`}
            />
          </div>

          <button
            type="button"
            className={`gt-tool-btn ${reducedMotion ? 'is-active' : ''} ${inheritedReducedMotion ? 'is-inherited' : ''}`}
            onClick={toggleReducedMotion}
            disabled={inheritedReducedMotion}
            aria-pressed={reducedMotion}
            title={
              inheritedReducedMotion
                ? '已继承系统或站点的「减少动效」偏好，本页自动关闭震动、粒子与扫描滚动'
                : '切换本页减少动效模式（仅作用于当前游戏，不修改站点全局设置）'
            }
          >
            <Sparkles size={16} aria-hidden="true" />
            <span className="gt-tool-label">
              {inheritedReducedMotion
                ? '已继承减动效'
                : reducedMotion
                  ? '已减动效'
                  : '减少动效'}
            </span>
          </button>

          <ThemeToggle />
        </div>
      </header>

      <main className="gt-main" id="main">
        {/* Compact real-time telemetry HUD */}
        <section className="gt-hud" aria-label="实时战况面板">
          <div className="gt-hud-card gt-hud-score">
            <span className="gt-hud-label">当前得分</span>
            <strong className="gt-hud-value">{hud.score.toLocaleString()}</strong>
            <span className="gt-hud-sub">
              <Trophy size={12} aria-hidden="true" />
              最高 {Math.max(hud.score, currentPackRecord?.bestScore ?? 0).toLocaleString()}
            </span>
          </div>

          <div className="gt-hud-card gt-hud-wave">
            <span className="gt-hud-label">波次进度</span>
            <strong className="gt-hud-value">
              W{hud.wave}
              <small>
                {hud.waveDefeated}/{hud.waveTarget}
              </small>
            </strong>
            <span className="gt-hud-sub">
              {activePackMeta.label} · {activeDiffCfg.label}
            </span>
          </div>

          <div className="gt-hud-card gt-hud-speed">
            <span className="gt-hud-label">速度 / 准确</span>
            <strong className="gt-hud-value">
              {hud.wpm}
              <small>WPM</small>
            </strong>
            <span className="gt-hud-sub">
              {hud.cpm} CPM · 准确率 {hud.accuracy}%
            </span>
          </div>

          <div className="gt-hud-card gt-hud-combo">
            <span className="gt-hud-label">连击 Combo</span>
            <strong className={`gt-hud-value ${hud.combo >= 10 ? 'is-hot' : ''}`}>
              {hud.combo}x
            </strong>
            <span className="gt-hud-sub">本局最高 {hud.maxCombo}x</span>
          </div>

          <div className="gt-hud-card gt-hud-integrity">
            <span className="gt-hud-label">网关完整度</span>
            <div
              className="gt-shield-bar"
              role="meter"
              aria-label="核心网关完整度"
              aria-valuemin={0}
              aria-valuemax={hud.maxIntegrity}
              aria-valuenow={hud.integrity}
            >
              {Array.from({length: hud.maxIntegrity}).map((_, idx) => (
                <span
                  key={idx}
                  className={`gt-shield-pip ${idx < hud.integrity ? 'is-intact' : 'is-lost'}`}
                />
              ))}
            </div>
            <span className="gt-hud-sub">
              {hud.integrity <= 1 ? (
                <ShieldAlert size={12} aria-hidden="true" />
              ) : (
                <Shield size={12} aria-hidden="true" />
              )}
              {hud.integrity} / {hud.maxIntegrity} 节点在线
            </span>
          </div>

          <div className="gt-hud-actions">
            {hud.phase === 'playing' || hud.phase === 'paused' ? (
              <>
                <button
                  type="button"
                  className="gt-action-btn"
                  onClick={togglePause}
                  aria-label={hud.phase === 'paused' ? '继续游戏' : '暂停游戏'}
                >
                  {hud.phase === 'paused' ? (
                    <Play size={15} aria-hidden="true" />
                  ) : (
                    <Pause size={15} aria-hidden="true" />
                  )}
                  <span>{hud.phase === 'paused' ? '继续' : '暂停'}</span>
                </button>
                <button
                  type="button"
                  className="gt-action-btn"
                  onClick={() => startNewGame()}
                  aria-label="重新开始"
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  <span>重开</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                className="gt-action-btn is-primary"
                onClick={() => startNewGame()}
              >
                <Play size={15} aria-hidden="true" />
                <span>开始防卫</span>
              </button>
            )}
          </div>
        </section>

        {/* Focusable Cyber Battlefield Arena (scoped combat shortcuts live here) */}
        <section
          ref={arenaRef}
          tabIndex={0}
          className={`gt-arena ${isShaking ? 'is-shaking' : ''} ${isGatewayAlert ? 'is-alert' : ''}`}
          aria-label="霓虹网关防卫战场，聚焦后直接打字拦截入侵包"
          onKeyDown={handleArenaKeyDown}
          onClick={handleArenaClick}
        >
          <div className="gt-arena-grid" aria-hidden="true" />
          <div className="gt-arena-scanline" aria-hidden="true" />

          {/* SVG Laser beams & target guide line */}
          <svg
            className="gt-arena-svg"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {lockedPacket && hud.phase === 'playing' && (
              <line
                className="gt-lock-guide"
                x1={TURRET_X}
                y1={TURRET_Y}
                x2={clampPacketX(lockedPacket, arenaWidth)}
                y2={lockedPacket.y + 3}
              />
            )}
            {lasers.map(beam => (
              <line
                key={beam.id}
                className={`gt-laser gt-role-${beam.colorRole} ${beam.heavy ? 'is-heavy' : ''}`}
                x1={beam.fromX}
                y1={beam.fromY}
                x2={beam.toX}
                y2={beam.toY}
              />
            ))}
          </svg>

          {/* Expanding EMP shockwave rings */}
          {!reducedMotion &&
            empRings.map(ring => (
              <span key={ring.id} className="gt-emp-ring" aria-hidden="true" />
            ))}

          {/* Falling Enemy Threat Packets */}
          <div className="gt-packets-layer">
            {packets.map(packet => {
              const word = currentWordOf(packet);
              const hint = currentHintOf(packet);
              const isLocked = hud.lockedId === packet.id;
              const isErrorPacket = packet.shakeUntil > gameTimeMs;
              const isSlowed = packet.slowedUntil > gameTimeMs;
              const isHitFlash = packet.hitFlashUntil > gameTimeMs;
              const isDangerZone = packet.y > 68;
              const typedPart = word.slice(0, packet.typedIndex);
              const nextChar = word[packet.typedIndex] ?? '';
              const restPart = word.slice(packet.typedIndex + 1);
              const armorRemaining = packet.stages.length - packet.stageIndex;
              const safeX = clampPacketX(packet, arenaWidth);

              return (
                <div
                  key={packet.id}
                  className={[
                    'gt-packet',
                    `gt-kind-${packet.kind}`,
                    isLocked ? 'is-locked' : '',
                    isErrorPacket ? 'is-error' : '',
                    isSlowed ? 'is-slowed' : '',
                    isHitFlash ? 'is-hit' : '',
                    isDangerZone ? 'is-danger' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={{left: `${safeX}%`, top: `${packet.y}%`}}
                  onClick={event => {
                    event.stopPropagation();
                    if (hud.phase !== 'playing') return;
                    soundRef.current?.unlock();
                    const sim = simRef.current;
                    if (sim.hud.lockedId && sim.hud.lockedId !== packet.id) {
                      const prev = sim.packets.find(p => p.id === sim.hud.lockedId);
                      if (prev) prev.typedIndex = 0;
                    }
                    sim.hud.lockedId = packet.id;
                    sim.hud.statusMessage = `已手动锁定：${word}（${hint}）`;
                    commitFrame();
                    const isTouchLike =
                      window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 768;
                    if (isTouchLike) {
                      wakeMobileKeyboard();
                    } else {
                      arenaRef.current?.focus({preventScroll: true});
                    }
                  }}
                >
                  <div className="gt-packet-meta">
                    <span className="gt-packet-tag">{packet.tag}</span>
                    {packet.kind === 'flash' && <span className="gt-packet-badge">高速</span>}
                    {packet.kind === 'boss' && (
                      <span className="gt-packet-badge is-boss">
                        BOSS {armorRemaining}/{packet.stages.length}
                      </span>
                    )}
                    {isLocked && (
                      <span className="gt-lock-pill">
                        <Crosshair size={11} aria-hidden="true" />
                        LOCK
                      </span>
                    )}
                  </div>
                  <div className="gt-packet-word" aria-label={word}>
                    <span className="gt-char-typed">{typedPart}</span>
                    {nextChar && (
                      <span className={`gt-char-next ${isLocked ? 'is-active' : ''}`}>
                        {nextChar}
                      </span>
                    )}
                    <span className="gt-char-rest">{restPart}</span>
                  </div>
                  <div className="gt-packet-hint">{hint}</div>
                </div>
              );
            })}
          </div>

          {/* Spark explosion particles (disabled in reduced motion) */}
          {!reducedMotion && particles.length > 0 && (
            <div className="gt-particles-layer" aria-hidden="true">
              {particles.map(sp => (
                <span
                  key={sp.id}
                  className={`gt-spark gt-role-${sp.colorRole}`}
                  style={
                    {
                      left: `${sp.x}%`,
                      top: `${sp.y}%`,
                      '--gt-dx': `${sp.dx}px`,
                      '--gt-dy': `${sp.dy}px`,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}

          {/* Floating score popups */}
          {popups.length > 0 && (
            <div className="gt-popups-layer" aria-hidden="true">
              {popups.map(pop => (
                <span
                  key={pop.id}
                  className={`gt-popup gt-role-${pop.colorRole}`}
                  style={{left: `${pop.x}%`, top: `${pop.y}%`}}
                >
                  {pop.text}
                </span>
              ))}
            </div>
          )}

          {/* Wave announcement pill */}
          {hud.phase === 'playing' && hud.waveBanner && (
            <div className="gt-wave-banner" role="status" aria-live="polite">
              <span>WAVE {hud.waveBanner.wave}</span>
              <small>入侵波次升级</small>
            </div>
          )}

          {/* Bottom Core Gateway Line + EMP Gauge */}
          <div className="gt-gateway-deck">
            <div className="gt-gateway-line" aria-hidden="true" />
            <div className="gt-gateway-bar">
              <div className="gt-gateway-target">
                <Activity size={14} aria-hidden="true" />
                {lockedPacket ? (
                  <span>
                    锁定目标：<code>{currentWordOf(lockedPacket)}</code> ·{' '}
                    {currentHintOf(lockedPacket)}
                  </span>
                ) : (
                  <span>核心网关在线 · 聚焦战场后键入首字母自动锁定</span>
                )}
              </div>

              <div className="gt-turret-core" aria-hidden="true">
                <span className="gt-turret-pulse" />
                <span>GW-01</span>
              </div>

              <button
                type="button"
                className={`gt-emp-btn ${empReady ? 'is-ready' : ''}`}
                disabled={!empReady || hud.phase !== 'playing'}
                onClick={event => {
                  event.stopPropagation();
                  handleTriggerEmp();
                }}
              >
                <Zap size={14} aria-hidden="true" />
                <span>
                  {empReady ? '释放 EMP (Enter)' : `EMP 充能 ${Math.floor(hud.empCharge)}%`}
                </span>
                <span
                  className="gt-emp-fill"
                  style={{width: `${Math.min(100, Math.round(hud.empCharge))}%`}}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          {/* READY / SETUP OVERLAY */}
          {hud.phase === 'ready' && (
            <div className="gt-overlay" onClick={e => e.stopPropagation()}>
              <div className="gt-panel gt-setup-panel">
                <div className="gt-panel-head">
                  <span className="gt-eyebrow">NEON GATEWAY DEFENSE · 码起步打字实战</span>
                  <h2>守卫核心网关，用代码手速击落入侵包</h2>
                  <p>
                    快速精准敲出下落中的 Java、SQL 与 HTTP/Spring 关键词，累计连击与 EMP
                    净化能量，配以实时 Web Audio 机械键音。
                  </p>
                </div>

                <div className="gt-setup-section">
                  <span className="gt-setup-label">1. 选择主题词库</span>
                  <div
                    className="gt-option-grid gt-pack-grid"
                    role="radiogroup"
                    aria-label="选择主题词库"
                  >
                    {WORD_PACKS.map(pack => {
                      const active = settings.pack === pack.id;
                      const rec = highScores[pack.id];
                      return (
                        <button
                          key={pack.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`gt-option-card ${active ? 'is-selected' : ''}`}
                          onClick={() => selectPack(pack.id)}
                        >
                          <div className="gt-option-top">
                            <strong>{pack.label}</strong>
                            {rec && rec.bestScore > 0 && (
                              <span className="gt-option-score">最高 {rec.bestScore}</span>
                            )}
                          </div>
                          <span className="gt-option-desc">{pack.subtitle}</span>
                          <div className="gt-sample-row">
                            {pack.samples.map(sample => (
                              <code key={sample}>{sample}</code>
                            ))}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="gt-setup-section">
                  <span className="gt-setup-label">2. 选择攻防难度</span>
                  <div
                    className="gt-option-grid gt-diff-grid"
                    role="radiogroup"
                    aria-label="选择攻防难度"
                  >
                    {DIFFICULTIES.map(diff => {
                      const active = settings.difficulty === diff.id;
                      return (
                        <button
                          key={diff.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`gt-option-card ${active ? 'is-selected' : ''}`}
                          onClick={() => selectDifficulty(diff.id)}
                        >
                          <div className="gt-option-top">
                            <strong>{diff.label}</strong>
                            <span className="gt-option-badge">{diff.badge} 分</span>
                          </div>
                          <span className="gt-option-desc">{diff.description}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="gt-setup-footer">
                  <div className="gt-key-hints">
                    <span>
                      <kbd>A-Z</kbd> 自动锁定击落
                    </span>
                    <span>
                      <kbd>Tab</kbd> 切换目标
                    </span>
                    <span>
                      <kbd>Esc</kbd> 解除锁定
                    </span>
                    <span>
                      <kbd>Enter</kbd> EMP 清屏
                    </span>
                  </div>
                  <button type="button" className="gt-start-cta" onClick={() => startNewGame()}>
                    <Play size={17} aria-hidden="true" />
                    <span>启动防卫协议</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* PAUSED OVERLAY */}
          {hud.phase === 'paused' && (
            <div className="gt-overlay" onClick={e => e.stopPropagation()}>
              <div className="gt-panel gt-compact-panel">
                <span className="gt-eyebrow">SYSTEM PAUSED</span>
                <h2>防卫任务已暂停</h2>
                <p>
                  当前第 {hud.wave} 波 · 已击落 {hud.defeated} 个节点 · 得分{' '}
                  {hud.score.toLocaleString()}
                </p>
                <div className="gt-panel-actions">
                  <button type="button" className="gt-start-cta" onClick={resumeGame}>
                    <Play size={16} aria-hidden="true" />
                    <span>继续防卫</span>
                  </button>
                  <button
                    type="button"
                    className="gt-secondary-btn"
                    onClick={() => startNewGame()}
                  >
                    <RotateCcw size={15} aria-hidden="true" />
                    <span>重新开始</span>
                  </button>
                  <button type="button" className="gt-secondary-btn" onClick={returnToSetup}>
                    <span>更换词库</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* GAME OVER OVERLAY */}
          {hud.phase === 'gameover' && (
            <div className="gt-overlay" onClick={e => e.stopPropagation()}>
              <div className="gt-panel gt-summary-panel">
                <div className="gt-summary-head">
                  <span className="gt-eyebrow">
                    {hud.isNewRecord
                      ? 'NEW LOCAL RECORD · 刷新最高分'
                      : 'GATEWAY OFFLINE · 战况结算'}
                  </span>
                  <h2>
                    最终得分 <strong>{hud.score.toLocaleString()}</strong>
                  </h2>
                  <p>
                    词库：{activePackMeta.label} · 难度：{activeDiffCfg.label} · 历史最高{' '}
                    {(currentPackRecord?.bestScore ?? hud.score).toLocaleString()} 分
                  </p>
                </div>

                <dl className="gt-summary-grid">
                  <div>
                    <dt>抵达波次</dt>
                    <dd>第 {hud.wave} 波</dd>
                  </div>
                  <div>
                    <dt>击落节点</dt>
                    <dd>{hud.defeated} 个</dd>
                  </div>
                  <div>
                    <dt>平均速度</dt>
                    <dd>
                      {hud.wpm} WPM <small>({hud.cpm} CPM)</small>
                    </dd>
                  </div>
                  <div>
                    <dt>按键准确率</dt>
                    <dd>{hud.accuracy}%</dd>
                  </div>
                  <div>
                    <dt>最高连击</dt>
                    <dd>{hud.maxCombo}x</dd>
                  </div>
                  <div>
                    <dt>EMP 脉冲</dt>
                    <dd>{hud.empUsed} 次</dd>
                  </div>
                </dl>

                <div className="gt-panel-actions">
                  <button type="button" className="gt-start-cta" onClick={() => startNewGame()}>
                    <RotateCcw size={16} aria-hidden="true" />
                    <span>再来一局</span>
                  </button>
                  <button type="button" className="gt-secondary-btn" onClick={returnToSetup}>
                    <span>调整词库与难度</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Tactical Input Bar (Desktop status + Mobile soft keyboard first-class support) */}
        <section className="gt-tactical-bar" aria-label="键盘与触控输入控制栏">
          <div className="gt-input-wrap">
            <Keyboard size={16} className="gt-input-icon" aria-hidden="true" />
            <input
              ref={mobileInputRef}
              type="text"
              className="gt-mobile-input"
              value={mobileInputValue}
              onKeyDown={handleMobileKeyDown}
              onBeforeInput={handleMobileBeforeInput}
              onChange={handleMobileInputChange}
              onCompositionStart={handleMobileCompositionStart}
              onCompositionEnd={handleMobileCompositionEnd}
              onPaste={event => {
                event.preventDefault();
                flashInputNotice('已拦截粘贴操作，请逐字键入指令');
              }}
              onDrop={event => {
                event.preventDefault();
                flashInputNotice('已拦截拖入文本，请逐字键入指令');
              }}
              inputMode="text"
              enterKeyHint="send"
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              disabled={hud.phase !== 'playing'}
              aria-label="移动端与触控打字输入框"
              placeholder={
                hud.phase === 'playing'
                  ? lockedPacket
                    ? `正在击落 ${currentWordOf(lockedPacket)} — 点击此处唤起手机键盘`
                    : '聚焦战场可直接敲键，手机点此唤起英文键盘输入…'
                  : '启动防卫后在此输入或聚焦战场敲击物理键盘'
              }
            />
            <button
              type="button"
              className="gt-wake-btn"
              onClick={wakeMobileKeyboard}
              disabled={hud.phase !== 'playing'}
            >
              <Keyboard size={14} aria-hidden="true" />
              <span>唤起键盘</span>
            </button>
          </div>

          <div className="gt-touch-controls" role="group" aria-label="战术快捷操作">
            <button
              type="button"
              className="gt-touch-btn"
              onClick={handleCycleLock}
              disabled={hud.phase !== 'playing' || packets.length === 0}
              title="切换锁定目标 (Tab)"
            >
              <Target size={14} aria-hidden="true" />
              <span>切换 (Tab)</span>
            </button>
            <button
              type="button"
              className="gt-touch-btn"
              onClick={handleCancelLock}
              disabled={hud.phase !== 'playing' || !hud.lockedId}
              title="解除当前锁定 (Esc)"
            >
              <X size={14} aria-hidden="true" />
              <span>取消 (Esc)</span>
            </button>
            <button
              type="button"
              className={`gt-touch-btn ${empReady && hud.phase === 'playing' ? 'is-emp-ready' : ''}`}
              onClick={handleTriggerEmp}
              disabled={hud.phase !== 'playing' || !empReady}
              title="能量满 100% 时释放全屏 EMP 冲击波 (Enter)"
            >
              <Zap size={14} aria-hidden="true" />
              <span>EMP ({Math.floor(hud.empCharge)}%)</span>
            </button>
          </div>

          <p className="gt-status-line" role="status" aria-live="polite">
            {inputNotice || hud.statusMessage}
          </p>
        </section>
      </main>
    </div>
  );
}

export default TypingDefensePage;
