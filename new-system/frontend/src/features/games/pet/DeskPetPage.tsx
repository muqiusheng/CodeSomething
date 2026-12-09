import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Accessibility,
  Award,
  BatteryCharging,
  Bug,
  Check,
  Clock3,
  Coffee,
  Coins,
  Cookie,
  FastForward,
  Gamepad2,
  Heart,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Store,
  Terminal,
  Utensils,
} from 'lucide-react';
import {useTheme} from '../../../theme/theme';
import {BugWhackGame, type WhackGameResult} from './BugWhackGame';
import {CatchCodeGame, type CatchGameResult} from './CatchCodeGame';
import {PetAppearanceControls} from './PetAppearanceControls';
import {
  ACHIEVEMENTS,
  CARE_ACTIONS,
  DESK_ITEMS,
  MOOD_ACTION_LABELS,
  PET_SPECIES_LIST,
  PET_SPECIES_MAP,
  getLevelInfo,
  pickRandomLine,
} from './petData';
import {PetStageCanvas, type StageBurstSignal} from './PetStageCanvas';
import {
  PET_MOTION_STORAGE_KEY,
  PET_PALETTE_STORAGE_KEY,
  PET_SAVE_STORAGE_KEY,
  PET_THEME_STORAGE_KEY,
  applyOfflineDrift,
  clampStat,
  createDefaultPetState,
  formatClockNow,
  loadPetState,
  parsePetStateRaw,
  readLocalMotionOverride,
  readLocalPaletteOverride,
  readLocalThemeOverride,
  readSiteReducedMotion,
  saveLocalMotionOverride,
  saveLocalPaletteOverride,
  saveLocalThemeOverride,
  savePetState,
  type LocalMotionOverride,
  type LocalPaletteOverride,
  type LocalThemeOverride,
} from './petStorage';
import type {
  AchievementId,
  CareActionConfig,
  DeskItemId,
  PetLogEntry,
  PetMoodAction,
  PetSaveState,
  PetSpeciesId,
} from './types';
import '../../../styles/game-pet.css';

type SideTab = 'games' | 'shop' | 'achievements';
type MiniGameTab = 'catch' | 'whack';

function evaluateAchievements(state: PetSaveState): {
  nextAchievements: AchievementId[];
  newlyUnlocked: AchievementId[];
  bonusCoins: number;
} {
  const existing = new Set<AchievementId>(state.achievements);
  const newlyUnlocked: AchievementId[] = [];
  const {level} = getLevelInfo(state.stats.xp);

  const checks: Array<[AchievementId, boolean]> = [
    ['first-pet', state.counters.pets >= 1],
    ['coffee-addict', state.counters.coffees >= 3],
    ['code-catcher', state.counters.catchBestScore >= 80],
    ['bug-hunter', state.counters.bugsCaught >= 15],
    ['desk-decorator', state.ownedItems.length >= 3],
    ['focus-buddy', state.counters.pomodoros >= 1],
    ['level-up', level >= 3],
    ['all-species', state.counters.speciesVisited.length >= 3],
  ];

  let bonusCoins = 0;
  for (const [id, met] of checks) {
    if (met && !existing.has(id)) {
      existing.add(id);
      newlyUnlocked.push(id);
      const cfg = ACHIEVEMENTS.find(a => a.id === id);
      if (cfg) bonusCoins += cfg.rewardCoins;
    }
  }

  return {
    nextAchievements: Array.from(existing),
    newlyUnlocked,
    bonusCoins,
  };
}

function appendLog(
  logs: PetLogEntry[],
  text: string,
  tone: PetLogEntry['tone'] = 'primary',
): PetLogEntry[] {
  const entry: PetLogEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    time: formatClockNow(),
    text,
    tone,
  };
  return [entry, ...logs].slice(0, 12);
}

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function DeskPetPage() {
  const pageRootRef = useRef<HTMLDivElement | null>(null);
  const {resolved: siteTheme, palette: sitePalette, palettes} = useTheme();
  const validPaletteIds = useMemo(() => palettes.map(p => p.id), [palettes]);

  // 宠物页局部外观偏好：默认跟随主站，切换时仅写 cs-game-pet-*，绝不污染全局 cs-theme / cs-palette
  const [localTheme, setLocalTheme] = useState<LocalThemeOverride>(() => readLocalThemeOverride());
  const [localPalette, setLocalPalette] = useState<LocalPaletteOverride>(() =>
    readLocalPaletteOverride(validPaletteIds),
  );
  const activeTheme = localTheme === 'inherit' ? siteTheme : localTheme;
  const activePalette = localPalette === 'inherit' ? sitePalette : localPalette;
  const themeSignature = `${activeTheme}:${activePalette}`;

  // 动效偏好：绝不修改全局 html[data-motion]；系统或主站要求 reduce 时不可被局部 normal 覆盖
  const [localMotion, setLocalMotion] = useState<LocalMotionOverride>(() =>
    readLocalMotionOverride(),
  );
  const [siteReducedMotion, setSiteReducedMotion] = useState<boolean>(() =>
    readSiteReducedMotion(),
  );
  const [systemPrefersReduced, setSystemPrefersReduced] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );
  const lockedReducedByEnv = siteReducedMotion || systemPrefersReduced;
  const reducedMotion = lockedReducedByEnv || localMotion === 'reduce';

  const [initialLoaded] = useState(() => loadPetState());
  const [pet, setPet] = useState<PetSaveState>(initialLoaded.state);
  const [offlineBanner, setOfflineBanner] = useState<string | null>(initialLoaded.offlineNotice);

  const [action, setAction] = useState<PetMoodAction>('idle');
  const [speech, setSpeech] = useState<string>(() =>
    pickRandomLine(initialLoaded.state.species, 'idle'),
  );
  const [burst, setBurst] = useState<StageBurstSignal | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string>(
    '点击像素小家伙可以摸头吐槽，也可以在右侧玩小游戏赚摸鱼币装扮工位。',
  );

  // 面板 Tabs
  const [sideTab, setSideTab] = useState<SideTab>('games');
  const [miniGame, setMiniGame] = useState<MiniGameTab>('catch');
  const [confirmReset, setConfirmReset] = useState(false);

  // 番茄摸鱼计时器：真实时间戳 endsAt + 剩余毫秒数 + 按 roundId 去重结算
  const [focusPresetMin, setFocusPresetMin] = useState<25 | 1>(25);
  const [focusRemaining, setFocusRemaining] = useState<number>(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);

  const focusRunningRef = useRef(false);
  const focusEndsAtRef = useRef<number | null>(null);
  const focusRemainingMsRef = useRef<number>(25 * 60 * 1000);
  const focusRoundIdRef = useRef(1);
  const settledFocusRoundRef = useRef(0);

  const petRef = useRef(pet);
  petRef.current = pet;
  focusRunningRef.current = focusRunning;

  const actionResetTimerRef = useRef<number | null>(null);
  const burstSeqRef = useRef(1);
  const skipNextSaveRef = useRef(false);
  const forceNextSaveRef = useRef(false);

  useEffect(() => {
    document.title = '码起步 · 工位摸鱼电子宠物';
  }, []);

  // 监听系统与主站动效偏好变化（只读，不修改 html[data-motion]）
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMediaChange = () => setSystemPrefersReduced(media.matches);
    media.addEventListener('change', onMediaChange);

    const observer = new MutationObserver(() => {
      setSiteReducedMotion(readSiteReducedMotion());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-motion'],
    });

    return () => {
      media.removeEventListener('change', onMediaChange);
      observer.disconnect();
    };
  }, []);

  // 自动持久化（带 revision 冲突检查，避免多标签页心跳覆盖最新购买或重置）
  useEffect(() => {
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    const force = forceNextSaveRef.current;
    forceNextSaveRef.current = false;
    const result = savePetState(pet, {force});
    if (!result.saved && result.newerExternalState) {
      skipNextSaveRef.current = true;
      setPet(result.newerExternalState);
    }
  }, [pet]);

  // 跨标签页同步存档与局部外观/动效偏好
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === PET_SAVE_STORAGE_KEY) {
        const external = parsePetStateRaw(event.newValue);
        if (!external) {
          if (event.key === PET_SAVE_STORAGE_KEY && event.newValue === null) {
            skipNextSaveRef.current = true;
            setPet(createDefaultPetState());
          }
          return;
        }
        if (external.revision > petRef.current.revision) {
          skipNextSaveRef.current = true;
          setPet(external);
          setStatusFeedback('已同步另一标签页的最新电子宠物存档。');
        }
      }
      if (event.key === null || event.key === PET_THEME_STORAGE_KEY) {
        setLocalTheme(readLocalThemeOverride());
      }
      if (event.key === null || event.key === PET_PALETTE_STORAGE_KEY) {
        setLocalPalette(readLocalPaletteOverride(validPaletteIds));
      }
      if (event.key === null || event.key === PET_MOTION_STORAGE_KEY) {
        setLocalMotion(readLocalMotionOverride());
      }
      if (event.key === null || event.key === 'cs-motion') {
        setSiteReducedMotion(readSiteReducedMotion());
      }
    };

    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [validPaletteIds]);

  // 组件卸载时清理动作回弹计时器
  useEffect(() => {
    return () => {
      if (actionResetTimerRef.current !== null) {
        window.clearTimeout(actionResetTimerRef.current);
      }
    };
  }, []);

  // 在线温和消耗心跳（不抬高 revision，避免压过其他标签页的新操作）
  useEffect(() => {
    const id = window.setInterval(() => {
      setPet(prev => {
        const nextHunger = Math.max(20, prev.stats.hunger - 1);
        const nextEnergy = Math.max(20, prev.stats.energy - (focusRunningRef.current ? 0 : 1));
        if (nextHunger === prev.stats.hunger && nextEnergy === prev.stats.energy) {
          return prev;
        }
        return {
          ...prev,
          stats: {
            ...prev.stats,
            hunger: nextHunger,
            energy: nextEnergy,
          },
          lastSavedAt: Date.now(),
        };
      });
    }, 50000);
    return () => window.clearInterval(id);
  }, []);

  const emitBurst = useCallback(
    (text: string, colorKey: StageBurstSignal['colorKey'] = 'primary') => {
      burstSeqRef.current += 1;
      setBurst({id: burstSeqRef.current, text, colorKey});
    },
    [],
  );

  // 回退动作状态时读取最新的 focusRunningRef，防止旧闭包将已结束的番茄恢复成 coding
  const triggerTemporaryAction = useCallback(
    (nextAction: PetMoodAction, speciesId: PetSpeciesId, durationMs = 3600, customLine?: string) => {
      if (actionResetTimerRef.current !== null) {
        window.clearTimeout(actionResetTimerRef.current);
      }
      setAction(nextAction);
      setSpeech(customLine ?? pickRandomLine(speciesId, nextAction));
      actionResetTimerRef.current = window.setTimeout(() => {
        setAction(current =>
          current === nextAction ? (focusRunningRef.current ? 'coding' : 'idle') : current,
        );
      }, durationMs);
    },
    [],
  );

  const commitPetUpdate = useCallback(
    (
      updater: (prev: PetSaveState) => PetSaveState,
      extraLog?: {text: string; tone?: PetLogEntry['tone']},
    ) => {
      setPet(prev => {
        let next = updater(prev);
        next = {
          ...next,
          revision: prev.revision + 1,
          lastSavedAt: Date.now(),
        };
        if (extraLog) {
          next = {
            ...next,
            logs: appendLog(next.logs, extraLog.text, extraLog.tone ?? 'primary'),
          };
        }
        const {nextAchievements, newlyUnlocked, bonusCoins} = evaluateAchievements(next);
        if (newlyUnlocked.length > 0) {
          const unlockedNames = newlyUnlocked
            .map(id => ACHIEVEMENTS.find(a => a.id === id)?.title ?? id)
            .join('、');
          next = {
            ...next,
            coins: next.coins + bonusCoins,
            achievements: nextAchievements,
            logs: appendLog(
              next.logs,
              `解锁成就「${unlockedNames}」，额外奖励 +${bonusCoins} 摸鱼币！`,
              'success',
            ),
          };
        }
        return next;
      });
    },
    [],
  );

  // 番茄摸鱼单次安全结算（按 roundId 去重，绝不在 setState updater 内调用）
  const completePomodoro = useCallback(
    (skipped = false) => {
      const currentRound = focusRoundIdRef.current;
      if (!skipped && settledFocusRoundRef.current === currentRound) {
        return;
      }
      settledFocusRoundRef.current = currentRound;
      focusRoundIdRef.current = currentRound + 1;

      focusRunningRef.current = false;
      focusEndsAtRef.current = null;
      focusRemainingMsRef.current = focusPresetMin * 60 * 1000;

      setFocusRunning(false);
      setFocusRemaining(focusPresetMin * 60);

      const coinsGain = focusPresetMin === 25 ? 24 : 14;
      const xpGain = focusPresetMin === 25 ? 36 : 20;
      const currentSpecies = petRef.current.species;

      commitPetUpdate(
        prev => ({
          ...prev,
          coins: prev.coins + coinsGain,
          stats: {
            hunger: clampStat(prev.stats.hunger - 5, 15, 100),
            mood: clampStat(prev.stats.mood + 16),
            energy: clampStat(prev.stats.energy + 10),
            xp: prev.stats.xp + xpGain,
          },
          counters: {
            ...prev.counters,
            pomodoros: prev.counters.pomodoros + 1,
          },
        }),
        {
          text: `${skipped ? '快速体验' : '完成'}一次番茄摸鱼陪伴：经验 +${xpGain}，摸鱼币 +${coinsGain}。`,
          tone: 'success',
        },
      );
      triggerTemporaryAction(
        'happy',
        currentSpecies,
        4200,
        skipped
          ? '快速体验番茄钟打卡成功！奖励已发到口袋，记得真写代码时也可以让我陪你计时～'
          : '番茄钟叮铃铃！这一轮写码超稳，快站起来喝口水吧！',
      );
      emitBurst(`+${coinsGain} 币`, 'success');
      setStatusFeedback(`番茄陪伴完成！获得 +${xpGain} 亲密经验与 +${coinsGain} 摸鱼币。`);
    },
    [commitPetUpdate, emitBurst, focusPresetMin, triggerTemporaryAction],
  );

  // 番茄钟真实时间戳轮询（支持后台切回精准校准）
  useEffect(() => {
    if (!focusRunning) return;
    setAction('coding');

    const syncClock = () => {
      if (!focusEndsAtRef.current) return;
      const remainMs = focusEndsAtRef.current - Date.now();
      if (remainMs <= 0) {
        completePomodoro(false);
      } else {
        focusRemainingMsRef.current = remainMs;
        setFocusRemaining(Math.ceil(remainMs / 1000));
      }
    };

    syncClock();
    const id = window.setInterval(syncClock, 250);
    return () => window.clearInterval(id);
  }, [focusRunning, completePomodoro]);

  // 页面从后台切回可见时：补算离线温和变化 + 立即同步番茄钟倒计时
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) return;

      if (focusRunningRef.current && focusEndsAtRef.current) {
        const remainMs = focusEndsAtRef.current - Date.now();
        if (remainMs <= 0) {
          completePomodoro(false);
        } else {
          focusRemainingMsRef.current = remainMs;
          setFocusRemaining(Math.ceil(remainMs / 1000));
        }
      }

      const drifted = applyOfflineDrift(petRef.current, Date.now());
      if (drifted.changed) {
        setPet(drifted.state);
        if (drifted.offlineNotice) {
          setOfflineBanner(drifted.offlineNotice);
        }
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [completePomodoro]);

  function handleLocalThemeChange(next: LocalThemeOverride) {
    setLocalTheme(next);
    saveLocalThemeOverride(next);
  }

  function handleLocalPaletteChange(next: LocalPaletteOverride) {
    setLocalPalette(next);
    saveLocalPaletteOverride(next);
  }

  function toggleLocalMotion() {
    if (lockedReducedByEnv) {
      setStatusFeedback(
        '当前系统或主站已开启「减少动效」，宠物页已自动保持静谧低动效模式，不会强行覆盖。',
      );
      return;
    }
    const next: LocalMotionOverride = localMotion === 'reduce' ? 'inherit' : 'reduce';
    setLocalMotion(next);
    saveLocalMotionOverride(next);
    setStatusFeedback(
      next === 'reduce'
        ? '已为当前宠物页开启减少动效：舞台切换为静态清爽帧，接代码块切换为低频跳格模式。'
        : '已恢复当前宠物页标准动效（不影响主站设置）。',
    );
  }

  function handleSwitchSpecies(nextSpecies: PetSpeciesId) {
    if (nextSpecies === pet.species) return;
    const cfg = PET_SPECIES_MAP[nextSpecies];
    commitPetUpdate(
      prev => ({
        ...prev,
        species: nextSpecies,
        customName: `${cfg.name} ${cfg.codeName}`,
        counters: {
          ...prev.counters,
          speciesVisited: prev.counters.speciesVisited.includes(nextSpecies)
            ? prev.counters.speciesVisited
            : [...prev.counters.speciesVisited, nextSpecies],
        },
      }),
      {text: `工位伙伴切换为「${cfg.name} ${cfg.codeName}」。`, tone: 'secondary'},
    );
    triggerTemporaryAction('happy', nextSpecies, 3200);
    emitBurst(cfg.codeName, 'secondary');
    setStatusFeedback(`已切换宠物形态：${cfg.name}（${cfg.tagline}）。`);
  }

  function handleCareAction(care: CareActionConfig) {
    if (care.coinCost > 0 && pet.coins < care.coinCost) {
      setStatusFeedback(
        `摸鱼币不足（需要 ${care.coinCost} 币），去右侧小游戏赚一点再来投喂吧！`,
      );
      triggerTemporaryAction(
        'bug',
        pet.species,
        2800,
        `口袋里只有 ${pet.coins} 枚摸鱼币啦，先玩一把「抓虫」或「接代码块」赚点零花钱吧！`,
      );
      return;
    }

    if (care.id === 'debug' && pet.stats.energy < 12) {
      setStatusFeedback('宠物电量太低了，先「小憩充电」或喂杯冰美式再一起 Debug 吧！');
      triggerTemporaryAction(
        'sleep',
        pet.species,
        3200,
        '电量告急…先让我眯一小会儿再陪你找 Bug 吧…',
      );
      return;
    }

    commitPetUpdate(
      prev => ({
        ...prev,
        coins: prev.coins - care.coinCost + (care.coinReward ?? 0),
        stats: {
          hunger: clampStat(prev.stats.hunger + care.hungerDelta),
          mood: clampStat(prev.stats.mood + care.moodDelta),
          energy: clampStat(prev.stats.energy + care.energyDelta),
          xp: prev.stats.xp + care.xpGain,
        },
        counters: {
          ...prev.counters,
          pets: prev.counters.pets + (care.id === 'pet' ? 1 : 0),
          coffees: prev.counters.coffees + (care.id === 'coffee' ? 1 : 0),
          snacks: prev.counters.snacks + (care.id === 'sausage' || care.id === 'cookie' ? 1 : 0),
          naps: prev.counters.naps + (care.id === 'nap' ? 1 : 0),
          debugSessions: prev.counters.debugSessions + (care.id === 'debug' ? 1 : 0),
        },
      }),
      {
        text: `执行「${care.label}」：${care.shortDesc}。`,
        tone: care.id === 'debug' ? 'accent' : care.id === 'coffee' ? 'secondary' : 'primary',
      },
    );

    triggerTemporaryAction(care.actionState, pet.species, 3600);
    const burstText =
      care.coinReward && care.coinReward > 0
        ? `+${care.xpGain} XP · +${care.coinReward}币`
        : `+${care.xpGain} XP`;
    emitBurst(
      burstText,
      care.id === 'coffee' ? 'accent' : care.id === 'debug' ? 'danger' : 'primary',
    );
    setStatusFeedback(`${care.label}完成（${care.shortDesc}）。`);
  }

  function handleTapPet() {
    handleCareAction(CARE_ACTIONS[0]);
  }

  function handleBuyOrToggleItem(itemId: DeskItemId) {
    const item = DESK_ITEMS.find(d => d.id === itemId);
    if (!item) return;

    const owned = pet.ownedItems.includes(itemId);
    if (owned) {
      const equipped = pet.equippedItems.includes(itemId);
      commitPetUpdate(
        prev => ({
          ...prev,
          equippedItems: equipped
            ? prev.equippedItems.filter(id => id !== itemId)
            : [...prev.equippedItems, itemId],
        }),
        {
          text: `${equipped ? '收起' : '摆上'}工位摆件「${item.name}」。`,
          tone: 'secondary',
        },
      );
      setStatusFeedback(`已${equipped ? '收起' : '实时摆上'}「${item.name}」。`);
      return;
    }

    if (pet.coins < item.price) {
      setStatusFeedback(
        `还差 ${item.price - pet.coins} 摸鱼币才能兑换「${item.name}」，玩两把小游戏很快凑齐！`,
      );
      return;
    }

    commitPetUpdate(
      prev => ({
        ...prev,
        coins: prev.coins - item.price,
        ownedItems: [...prev.ownedItems, itemId],
        equippedItems: [...prev.equippedItems, itemId],
        stats: {
          ...prev.stats,
          mood: clampStat(prev.stats.mood + 10),
          xp: prev.stats.xp + 15,
        },
      }),
      {
        text: `花费 ${item.price} 摸鱼币兑换并摆上了「${item.name}」！`,
        tone: 'success',
      },
    );
    triggerTemporaryAction(
      'happy',
      pet.species,
      3800,
      `哇！新摆件「${item.name}」已经摆在工位上啦，咱们这工位越来越有范儿了！`,
    );
    emitBurst('NEW!', 'success');
    setStatusFeedback(`已兑换「${item.name}」并实时呈现在像素工位画布中！`);
  }

  const handleCatchFinish = useCallback(
    (result: CatchGameResult) => {
      const xpGain = Math.max(10, Math.round(result.score / 5));
      const currentSpecies = petRef.current.species;
      commitPetUpdate(
        prev => ({
          ...prev,
          coins: prev.coins + result.coinsEarned,
          stats: {
            hunger: clampStat(prev.stats.hunger - 3, 15, 100),
            mood: clampStat(prev.stats.mood + 12),
            energy: clampStat(prev.stats.energy - 5, 15, 100),
            xp: prev.stats.xp + xpGain,
          },
          counters: {
            ...prev.counters,
            catchBestScore: Math.max(prev.counters.catchBestScore, result.score),
          },
        }),
        {
          text: `「接代码块」拿到 ${result.score} 分，赚到 ${result.coinsEarned} 摸鱼币！`,
          tone: 'accent',
        },
      );
      triggerTemporaryAction(
        result.score >= 60 ? 'happy' : 'coding',
        currentSpecies,
        3800,
        `手速可以啊！「接代码块」拿下 ${result.score} 分，入账 ${result.coinsEarned} 枚摸鱼币！`,
      );
      emitBurst(`+${result.coinsEarned} 币`, 'accent');
      setStatusFeedback(
        `接代码块结算：${result.score} 分，获得 +${result.coinsEarned} 摸鱼币与 +${xpGain} 经验。`,
      );
    },
    [commitPetUpdate, emitBurst, triggerTemporaryAction],
  );

  const handleWhackFinish = useCallback(
    (result: WhackGameResult) => {
      const xpGain = Math.max(10, result.bugsSquashed * 3);
      const currentSpecies = petRef.current.species;
      commitPetUpdate(
        prev => ({
          ...prev,
          coins: prev.coins + result.coinsEarned,
          stats: {
            hunger: clampStat(prev.stats.hunger - 3, 15, 100),
            mood: clampStat(prev.stats.mood + 14),
            energy: clampStat(prev.stats.energy - 5, 15, 100),
            xp: prev.stats.xp + xpGain,
          },
          counters: {
            ...prev.counters,
            bugsCaught: prev.counters.bugsCaught + result.bugsSquashed,
            whackBestScore: Math.max(prev.counters.whackBestScore, result.score),
          },
        }),
        {
          text: `「快速抓虫」消灭 ${result.bugsSquashed} 只 Bug（${result.score} 分），入账 ${result.coinsEarned} 摸鱼币！`,
          tone: 'success',
        },
      );
      triggerTemporaryAction(
        result.bugsSquashed > 0 ? 'happy' : 'bug',
        currentSpecies,
        3800,
        `漂亮！一口气修掉了 ${result.bugsSquashed} 只像素 Bug，领到 ${result.coinsEarned} 枚摸鱼币！`,
      );
      emitBurst(`+${result.coinsEarned} 币`, 'success');
      setStatusFeedback(
        `快速抓虫结算：消灭 ${result.bugsSquashed} 只 Bug，获得 +${result.coinsEarned} 摸鱼币与 +${xpGain} 经验。`,
      );
    },
    [commitPetUpdate, emitBurst, triggerTemporaryAction],
  );

  function handleSelectFocusPreset(minutes: 25 | 1) {
    setFocusPresetMin(minutes);
    focusRemainingMsRef.current = minutes * 60 * 1000;
    focusEndsAtRef.current = null;
    setFocusRemaining(minutes * 60);
  }

  function handleToggleFocus() {
    if (focusRunning) {
      const remainMs = focusEndsAtRef.current
        ? Math.max(1000, focusEndsAtRef.current - Date.now())
        : focusRemainingMsRef.current;
      focusRemainingMsRef.current = remainMs;
      focusEndsAtRef.current = null;
      focusRunningRef.current = false;
      setFocusRemaining(Math.ceil(remainMs / 1000));
      setFocusRunning(false);
      setAction('idle');
      setStatusFeedback('番茄计时已暂停，已保留当前剩余时长，随时可以继续。');
    } else {
      if (focusRemainingMsRef.current <= 0) {
        focusRemainingMsRef.current = focusPresetMin * 60 * 1000;
      }
      focusEndsAtRef.current = Date.now() + focusRemainingMsRef.current;
      focusRunningRef.current = true;
      setFocusRunning(true);
      setAction('coding');
      setSpeech(pickRandomLine(pet.species, 'coding'));
      setStatusFeedback('番茄陪伴已开始，小家伙正在陪你敲键盘！');
    }
  }

  function handleResetPet() {
    const nextRevision = petRef.current.revision + 1;
    const fresh = createDefaultPetState(Date.now(), nextRevision);
    forceNextSaveRef.current = true;
    setPet(fresh);

    focusRunningRef.current = false;
    focusEndsAtRef.current = null;
    focusRemainingMsRef.current = 25 * 60 * 1000;
    focusRoundIdRef.current += 1;
    setFocusRunning(false);
    setFocusPresetMin(25);
    setFocusRemaining(25 * 60);

    setAction('idle');
    setSpeech(pickRandomLine(fresh.species, 'idle'));
    setConfirmReset(false);
    setOfflineBanner(null);
    setStatusFeedback('宠物存档已重置，代码猫 BitCat 重新搬进了你的工位！');
  }

  const speciesConfig = PET_SPECIES_MAP[pet.species];
  const levelInfo = useMemo(() => getLevelInfo(pet.stats.xp), [pet.stats.xp]);
  const currentTitle = speciesConfig.evolutionTitles[levelInfo.stageIndex];
  const effectiveAction: PetMoodAction =
    action !== 'idle'
      ? action
      : focusRunning
        ? 'coding'
        : pet.stats.energy <= 25
          ? 'sleep'
          : 'idle';

  const statMeters = [
    {
      id: 'hunger',
      label: '饱食度',
      value: pet.stats.hunger,
      tone: pet.stats.hunger < 35 ? 'danger' : 'accent',
      Icon: Coffee,
      hint: '咖啡与零食补给',
    },
    {
      id: 'mood',
      label: '心情值',
      value: pet.stats.mood,
      tone: pet.stats.mood < 35 ? 'warning' : 'primary',
      Icon: Heart,
      hint: '摸头或玩小游戏提升',
    },
    {
      id: 'energy',
      label: '专注电量',
      value: pet.stats.energy,
      tone: pet.stats.energy < 35 ? 'warning' : 'secondary',
      Icon: BatteryCharging,
      hint: '小憩充电或喝美式',
    },
    {
      id: 'xp',
      label: `亲密 Lv.${levelInfo.level}`,
      value: levelInfo.currentLevelXp,
      tone: 'success',
      Icon: Sparkles,
      hint: `距下一级还差 ${levelInfo.nextLevelXp - levelInfo.currentLevelXp} XP`,
    },
  ] as const;

  return (
    <div
      ref={pageRootRef}
      className="pet-page"
      data-theme={activeTheme}
      data-palette={activePalette}
      data-game-motion={reducedMotion ? 'reduce' : 'normal'}
    >
      <header className="pet-topbar">
        <div className="pet-brand-group">
          <span className="pet-brand-badge" aria-hidden="true">
            <Terminal size={18} />
          </span>
          <div className="pet-brand-copy">
            <h1>工位摸鱼电子宠物</h1>
            <p>码起步 · 像素终端陪伴原型</p>
          </div>
        </div>

        <div className="pet-toolbar-actions">
          <div className="pet-coin-chip" aria-label={`当前摸鱼币 ${pet.coins} 枚`}>
            <Coins size={16} aria-hidden="true" />
            <span>{pet.coins}</span>
            <small>摸鱼币</small>
          </div>

          <button
            type="button"
            className={`pet-motion-btn ${reducedMotion ? 'is-active' : ''}`}
            aria-pressed={reducedMotion}
            onClick={toggleLocalMotion}
            title={
              lockedReducedByEnv
                ? '系统或主站已开启减少动效，当前自动保持静谧模式'
                : reducedMotion
                  ? '当前宠物页已开启减少动效，点击恢复标准动效'
                  : '点击为当前宠物页开启减少动效'
            }
          >
            {reducedMotion ? (
              <Accessibility size={17} aria-hidden="true" />
            ) : (
              <Monitor size={17} aria-hidden="true" />
            )}
            <span>
              {lockedReducedByEnv ? '环境减动效' : reducedMotion ? '已减动效' : '减少动效'}
            </span>
          </button>

          <PetAppearanceControls
            activeTheme={activeTheme}
            activePalette={activePalette}
            localTheme={localTheme}
            localPalette={localPalette}
            palettes={palettes}
            onThemeChange={handleLocalThemeChange}
            onPaletteChange={handleLocalPaletteChange}
          />
        </div>
      </header>

      {offlineBanner && (
        <div className="pet-banner" role="status">
          <span>{offlineBanner}</span>
          <button
            type="button"
            className="pet-banner-close"
            onClick={() => setOfflineBanner(null)}
            aria-label="关闭离线提示"
          >
            知道了
          </button>
        </div>
      )}

      <main className="pet-workspace" id="main">
        {/* 左侧：工位舞台 + 状态栏 + 互动操作 + 番茄陪伴 */}
        <section className="pet-primary-col" aria-label="电子宠物工位互动区">
          <article className="pet-card pet-stage-card">
            <div className="pet-stage-header">
              <div className="pet-identity">
                <div className="pet-title-row">
                  <h2>{pet.customName}</h2>
                  <span className="pet-level-pill">
                    Lv.{levelInfo.level} · {currentTitle}
                  </span>
                </div>
                <p className="pet-subline">
                  <span>状态：{MOOD_ACTION_LABELS[effectiveAction]}</span>
                  <span aria-hidden="true">·</span>
                  <span>已摆设 {pet.equippedItems.length} 件工位装饰</span>
                </p>
              </div>

              <div className="pet-species-switcher" role="group" aria-label="切换像素宠物形态">
                {PET_SPECIES_LIST.map(sp => {
                  const active = sp.id === pet.species;
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      className={`pet-species-chip ${active ? 'is-active' : ''}`}
                      aria-pressed={active}
                      onClick={() => handleSwitchSpecies(sp.id)}
                    >
                      <strong>{sp.name}</strong>
                      <span>{sp.codeName}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <PetStageCanvas
              scopeRef={pageRootRef}
              species={pet.species}
              action={effectiveAction}
              equippedItems={pet.equippedItems}
              themeSignature={themeSignature}
              reducedMotion={reducedMotion}
              burst={burst}
              petName={pet.customName}
              onPetTap={handleTapPet}
            />

            <div className="pet-speech-bubble" role="status" aria-live="polite">
              <span className="pet-speech-prompt" aria-hidden="true">
                &gt;_
              </span>
              <p>{speech}</p>
            </div>

            {/* 四维状态 */}
            <div className="pet-meters-grid" aria-label="宠物四维状态">
              {statMeters.map(meter => {
                const Icon = meter.Icon;
                return (
                  <div className="pet-meter" key={meter.id}>
                    <div className="pet-meter-head">
                      <span className="pet-meter-label">
                        <Icon size={14} aria-hidden="true" />
                        {meter.label}
                      </span>
                      <strong>{meter.value}%</strong>
                    </div>
                    <div
                      className="pet-meter-track"
                      role="progressbar"
                      aria-label={meter.label}
                      aria-valuenow={meter.value}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className={`pet-meter-fill tone-${meter.tone}`}
                        style={{width: `${meter.value}%`}}
                      />
                    </div>
                    <span className="pet-meter-hint">{meter.hint}</span>
                  </div>
                );
              })}
            </div>
          </article>

          {/* 日常陪伴互动面板 */}
          <article className="pet-card pet-care-card" aria-labelledby="care-heading">
            <div className="pet-card-head">
              <div>
                <h2 id="care-heading">工位日常互动</h2>
                <p>投喂咖啡零食、摸头聊天，或拉上它一起排查 Bug。</p>
              </div>
              <span className="pet-live-note" role="status" aria-live="polite">
                {statusFeedback}
              </span>
            </div>

            <div className="pet-care-grid">
              {CARE_ACTIONS.map(care => {
                const Icon =
                  care.id === 'coffee'
                    ? Coffee
                    : care.id === 'sausage'
                      ? Utensils
                      : care.id === 'cookie'
                        ? Cookie
                        : care.id === 'nap'
                          ? BatteryCharging
                          : care.id === 'debug'
                            ? Bug
                            : Heart;
                const cantAfford = care.coinCost > 0 && pet.coins < care.coinCost;
                return (
                  <button
                    key={care.id}
                    type="button"
                    className={`pet-care-btn ${cantAfford ? 'is-locked' : ''}`}
                    onClick={() => handleCareAction(care)}
                  >
                    <span className="pet-care-icon" aria-hidden="true">
                      <Icon size={18} />
                    </span>
                    <span className="pet-care-copy">
                      <strong>
                        {care.label}
                        {care.coinCost > 0 ? (
                          <em className="pet-cost-tag">-{care.coinCost} 币</em>
                        ) : care.coinReward ? (
                          <em className="pet-gain-tag">+{care.coinReward} 币</em>
                        ) : (
                          <em className="pet-free-tag">免费</em>
                        )}
                      </strong>
                      <small>{care.shortDesc}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </article>

          {/* 番茄摸鱼专注伴侣 */}
          <article className="pet-card pet-focus-card" aria-labelledby="focus-heading">
            <div className="pet-focus-top">
              <div className="pet-focus-copy">
                <h2 id="focus-heading">
                  <Clock3 size={17} aria-hidden="true" />
                  番茄摸鱼陪伴计时
                </h2>
                <p>开启后小家伙会进入「敲键盘写代码」陪伴模式，结束后发放专注奖励。</p>
              </div>
              <div className="pet-focus-clock" aria-live="off">
                <code>{formatTimer(focusRemaining)}</code>
              </div>
            </div>

            <div className="pet-focus-controls">
              <div className="pet-preset-group" role="group" aria-label="选择番茄时长">
                <button
                  type="button"
                  className={`pet-chip-btn ${focusPresetMin === 25 ? 'is-active' : ''}`}
                  aria-pressed={focusPresetMin === 25}
                  disabled={focusRunning}
                  onClick={() => handleSelectFocusPreset(25)}
                >
                  25 分钟标准
                </button>
                <button
                  type="button"
                  className={`pet-chip-btn ${focusPresetMin === 1 ? 'is-active' : ''}`}
                  aria-pressed={focusPresetMin === 1}
                  disabled={focusRunning}
                  onClick={() => handleSelectFocusPreset(1)}
                >
                  1 分钟体验
                </button>
              </div>

              <div className="pet-focus-btns">
                <button
                  type="button"
                  className="pet-btn pet-btn-primary"
                  onClick={handleToggleFocus}
                >
                  {focusRunning ? (
                    <Pause size={15} aria-hidden="true" />
                  ) : (
                    <Play size={15} aria-hidden="true" />
                  )}
                  <span>{focusRunning ? '暂停专注' : '一起写代码'}</span>
                </button>

                <button
                  type="button"
                  className="pet-btn pet-btn-secondary"
                  onClick={() => completePomodoro(true)}
                  title="快速体验一轮番茄结算，跳过等待"
                >
                  <FastForward size={15} aria-hidden="true" />
                  <span>快速结算体验</span>
                </button>
              </div>
            </div>
          </article>
        </section>

        {/* 右侧：小游戏厅 + 工位装潢铺 + 成就与存档 */}
        <aside className="pet-side-col" aria-label="小游戏、工位装潢与成就">
          <div className="pet-card pet-side-panel">
            <div className="pet-side-tabs" role="tablist" aria-label="功能区切换">
              <button
                type="button"
                role="tab"
                id="tab-games"
                aria-selected={sideTab === 'games'}
                aria-controls="panel-games"
                className={`pet-tab-btn ${sideTab === 'games' ? 'is-active' : ''}`}
                onClick={() => setSideTab('games')}
              >
                <Gamepad2 size={16} aria-hidden="true" />
                <span>摸鱼小游戏</span>
              </button>
              <button
                type="button"
                role="tab"
                id="tab-shop"
                aria-selected={sideTab === 'shop'}
                aria-controls="panel-shop"
                className={`pet-tab-btn ${sideTab === 'shop' ? 'is-active' : ''}`}
                onClick={() => setSideTab('shop')}
              >
                <Store size={16} aria-hidden="true" />
                <span>
                  工位装潢 ({pet.ownedItems.length}/{DESK_ITEMS.length})
                </span>
              </button>
              <button
                type="button"
                role="tab"
                id="tab-achievements"
                aria-selected={sideTab === 'achievements'}
                aria-controls="panel-achievements"
                className={`pet-tab-btn ${sideTab === 'achievements' ? 'is-active' : ''}`}
                onClick={() => setSideTab('achievements')}
              >
                <Award size={16} aria-hidden="true" />
                <span>
                  成就 ({pet.achievements.length}/{ACHIEVEMENTS.length})
                </span>
              </button>
            </div>

            {sideTab === 'games' && (
              <div
                id="panel-games"
                role="tabpanel"
                aria-labelledby="tab-games"
                className="pet-tab-body"
              >
                <div className="pet-subgame-switch" role="group" aria-label="选择内置小游戏">
                  <button
                    type="button"
                    className={`pet-chip-btn ${miniGame === 'catch' ? 'is-active' : ''}`}
                    aria-pressed={miniGame === 'catch'}
                    onClick={() => setMiniGame('catch')}
                  >
                    接代码块 / 咖啡豆
                  </button>
                  <button
                    type="button"
                    className={`pet-chip-btn ${miniGame === 'whack' ? 'is-active' : ''}`}
                    aria-pressed={miniGame === 'whack'}
                    onClick={() => setMiniGame('whack')}
                  >
                    快速抓虫（打 Bug）
                  </button>
                </div>

                {miniGame === 'catch' ? (
                  <CatchCodeGame
                    scopeRef={pageRootRef}
                    themeSignature={themeSignature}
                    reducedMotion={reducedMotion}
                    bestScore={pet.counters.catchBestScore}
                    onFinish={handleCatchFinish}
                  />
                ) : (
                  <BugWhackGame
                    bestScore={pet.counters.whackBestScore}
                    reducedMotion={reducedMotion}
                    onFinish={handleWhackFinish}
                  />
                )}
              </div>
            )}

            {sideTab === 'shop' && (
              <div
                id="panel-shop"
                role="tabpanel"
                aria-labelledby="tab-shop"
                className="pet-tab-body"
              >
                <p className="pet-panel-intro">
                  用小游戏和互动赚来的摸鱼币兑换工位摆件，兑换后自动并实时摆放到像素工位舞台中，可随时开关摆放。
                </p>
                <ul className="pet-shop-list">
                  {DESK_ITEMS.map(item => {
                    const owned = pet.ownedItems.includes(item.id);
                    const equipped = pet.equippedItems.includes(item.id);
                    const canBuy = pet.coins >= item.price;
                    return (
                      <li
                        key={item.id}
                        className={`pet-shop-item ${equipped ? 'is-equipped' : ''}`}
                      >
                        <div className="pet-shop-copy">
                          <div className="pet-shop-title">
                            <strong>{item.name}</strong>
                            <span className="pet-slot-pill">{item.slotLabel}</span>
                          </div>
                          <p>{item.description}</p>
                        </div>
                        <button
                          type="button"
                          className={`pet-btn ${
                            owned
                              ? equipped
                                ? 'pet-btn-secondary'
                                : 'pet-btn-primary'
                              : canBuy
                                ? 'pet-btn-primary'
                                : 'pet-btn-secondary'
                          }`}
                          onClick={() => handleBuyOrToggleItem(item.id)}
                        >
                          {owned ? (
                            equipped ? (
                              <>
                                <Check size={15} aria-hidden="true" />
                                <span>已摆放</span>
                              </>
                            ) : (
                              <span>摆上工位</span>
                            )
                          ) : (
                            <>
                              <Coins size={15} aria-hidden="true" />
                              <span>{item.price} 币兑换</span>
                            </>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {sideTab === 'achievements' && (
              <div
                id="panel-achievements"
                role="tabpanel"
                aria-labelledby="tab-achievements"
                className="pet-tab-body"
              >
                <div className="pet-stats-summary">
                  <div>
                    <span>摸头次数</span>
                    <strong>{pet.counters.pets}</strong>
                  </div>
                  <div>
                    <span>已消灭 Bug</span>
                    <strong>{pet.counters.bugsCaught}</strong>
                  </div>
                  <div>
                    <span>番茄专注</span>
                    <strong>{pet.counters.pomodoros} 次</strong>
                  </div>
                  <div>
                    <span>累计经验</span>
                    <strong>{pet.stats.xp} XP</strong>
                  </div>
                </div>

                <h3 className="pet-section-sub">工位成就徽章</h3>
                <ul className="pet-ach-list">
                  {ACHIEVEMENTS.map(ach => {
                    const unlocked = pet.achievements.includes(ach.id);
                    return (
                      <li key={ach.id} className={`pet-ach-item ${unlocked ? 'is-unlocked' : ''}`}>
                        <span className="pet-ach-icon" aria-hidden="true">
                          {unlocked ? <Check size={15} /> : <Award size={15} />}
                        </span>
                        <div className="pet-ach-copy">
                          <strong>{ach.title}</strong>
                          <small>{ach.description}</small>
                        </div>
                        <span className="pet-ach-reward">
                          {unlocked ? '已达成' : `+${ach.rewardCoins} 币`}
                        </span>
                      </li>
                    );
                  })}
                </ul>

                <h3 className="pet-section-sub">最近摸鱼日志</h3>
                <ul className="pet-log-list">
                  {pet.logs.map(entry => (
                    <li key={entry.id} className={`pet-log-item tone-${entry.tone}`}>
                      <code>{entry.time}</code>
                      <span>{entry.text}</span>
                    </li>
                  ))}
                </ul>

                <div className="pet-reset-box">
                  {!confirmReset ? (
                    <button
                      type="button"
                      className="pet-btn pet-btn-danger-ghost"
                      onClick={() => setConfirmReset(true)}
                    >
                      <RotateCcw size={15} aria-hidden="true" />
                      <span>一键重置宠物存档</span>
                    </button>
                  ) : (
                    <div className="pet-reset-confirm" role="alert">
                      <p>确定清空当前电子宠物进度、摆件与成就？不会影响码起步学习数据。</p>
                      <div className="pet-reset-actions">
                        <button
                          type="button"
                          className="pet-btn pet-btn-danger"
                          onClick={handleResetPet}
                        >
                          确认重置
                        </button>
                        <button
                          type="button"
                          className="pet-btn pet-btn-secondary"
                          onClick={() => setConfirmReset(false)}
                        >
                          取消
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}

export default DeskPetPage;
