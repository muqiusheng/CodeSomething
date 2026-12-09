import {useCallback, useEffect, useRef, useState, type RefObject} from 'react';
import {ChevronLeft, ChevronRight, Play, RotateCcw} from 'lucide-react';
import {
  ensureContrastingFill,
  pickContrastInk,
  resolveThemePixelPalette,
  type ThemePixelPalette,
} from './pixelSprites';

type FallingKind = 'code' | 'coffee' | 'ok200' | 'bug';

interface FallingItem {
  id: number;
  x: number;
  y: number;
  speed: number;
  kind: FallingKind;
  label: string;
}

export interface CatchGameResult {
  score: number;
  coinsEarned: number;
  caughtGood: number;
  hitBugs: number;
}

interface CatchCodeGameProps {
  scopeRef: RefObject<HTMLElement | null>;
  themeSignature: string;
  reducedMotion: boolean;
  bestScore: number;
  onFinish: (result: CatchGameResult) => void;
}

const ARENA_W = 420;
const ARENA_H = 260;
const PLAYER_W = 68;
const PLAYER_H = 22;
const GAME_DURATION_SEC = 28;
const REDUCED_STEP_MS = 260;

export function CatchCodeGame({
  scopeRef,
  themeSignature,
  reducedMotion,
  bestScore,
  onFinish,
}: CatchCodeGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const paletteRef = useRef<ThemePixelPalette | null>(null);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'done'>('idle');
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION_SEC);
  const [feedback, setFeedback] = useState('接住 { } 代码块与咖啡豆，躲开红色 Bug！');
  const [lastResult, setLastResult] = useState<CatchGameResult | null>(null);

  const roundIdRef = useRef(0);
  const settledRoundRef = useRef(0);
  const endsAtRef = useRef(0);

  const stateRef = useRef({
    playerX: ARENA_W / 2 - PLAYER_W / 2,
    moveDir: 0,
    items: [] as FallingItem[],
    nextId: 1,
    score: 0,
    combo: 0,
    caughtGood: 0,
    hitBugs: 0,
    spawnTimer: 0,
    running: false,
  });

  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    paletteRef.current = resolveThemePixelPalette(scopeRef.current);
  }, [themeSignature, scopeRef]);

  const drawScene = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = paletteRef.current ?? resolveThemePixelPalette(scopeRef.current);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(ARENA_W * dpr);
    const targetH = Math.round(ARENA_H * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.imageSmoothingEnabled = false;

    // 暗色终端竞技场底色
    ctx.fillStyle = palette.codeBg;
    ctx.fillRect(0, 0, ARENA_W, ARENA_H);

    // 柔和竖向轨道线
    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = 1;
    for (let x = 28; x < ARENA_W; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, ARENA_H);
      ctx.stroke();
    }

    const st = stateRef.current;

    // 为每种掉落物计算与 codeBg 清晰分离的填充色 + 与填充色 >= 4.5:1 的文字色 + 高对比描边
    const codeFill = ensureContrastingFill(
      palette.primary,
      palette.codeBg,
      [palette.secondary, palette.accent, palette.codeText],
      3.2,
    );
    const coffeeFill = ensureContrastingFill(
      palette.accent,
      palette.codeBg,
      [palette.warning, palette.codeText],
      3.2,
    );
    const okFill = ensureContrastingFill(
      palette.success,
      palette.codeBg,
      [palette.secondary, palette.codeText],
      3.2,
    );
    const bugFill = ensureContrastingFill(
      palette.danger,
      palette.codeBg,
      [palette.accent, palette.codeText],
      3.2,
    );

    ctx.font = '700 12px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const item of st.items) {
      const boxW = item.kind === 'ok200' ? 44 : 38;
      const boxH = 24;
      const left = Math.round(item.x - boxW / 2);
      const top = Math.round(item.y - boxH / 2);

      const fill =
        item.kind === 'bug'
          ? bugFill
          : item.kind === 'coffee'
            ? coffeeFill
            : item.kind === 'ok200'
              ? okFill
              : codeFill;
      const labelColor = pickContrastInk(fill, ['#090b10', '#ffffff']);
      const borderColor = pickContrastInk(palette.codeBg, [palette.arenaOutline, '#ffffff', '#090b10']);

      ctx.fillStyle = fill;
      ctx.fillRect(left, top, boxW, boxH);
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(left, top, boxW, boxH);

      ctx.fillStyle = labelColor;
      ctx.fillText(item.label, Math.round(item.x), Math.round(item.y) + 1);
    }

    // 玩家接盘（同样保证与竞技场背景、文字双向高对比）
    const py = ARENA_H - PLAYER_H - 12;
    const px = Math.round(st.playerX);
    const paddleFill = codeFill;
    const paddleAccent = ensureContrastingFill(
      palette.secondary,
      paddleFill,
      [palette.accent, palette.codeText],
      2.0,
    );
    const paddleInk = pickContrastInk(paddleFill, ['#090b10', '#ffffff']);

    ctx.fillStyle = paddleFill;
    ctx.fillRect(px, py, PLAYER_W, PLAYER_H);
    ctx.fillStyle = paddleAccent;
    ctx.fillRect(px + 3, py + 3, PLAYER_W - 6, 4);
    ctx.strokeStyle = palette.arenaOutline;
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, PLAYER_W, PLAYER_H);

    ctx.fillStyle = paddleInk;
    ctx.font = '700 10px "JetBrains Mono", Consolas, monospace';
    ctx.fillText('CATCH', px + PLAYER_W / 2, py + PLAYER_H / 2 + 3);

    ctx.restore();
  }, [scopeRef]);

  // 初始静态画布绘制
  useEffect(() => {
    paletteRef.current = resolveThemePixelPalette(scopeRef.current);
    drawScene();
  }, [themeSignature, drawScene, phase, scopeRef]);

  const resetMoveDir = useCallback(() => {
    stateRef.current.moveDir = 0;
  }, []);

  // 键盘控制 + 窗口失焦/切后台归零 moveDir
  useEffect(() => {
    if (phase !== 'playing') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        if (reducedMotion) {
          stateRef.current.playerX = Math.max(8, stateRef.current.playerX - 36);
          drawScene();
        } else {
          stateRef.current.moveDir = -1;
        }
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        if (reducedMotion) {
          stateRef.current.playerX = Math.min(
            ARENA_W - PLAYER_W - 8,
            stateRef.current.playerX + 36,
          );
          drawScene();
        } else {
          stateRef.current.moveDir = 1;
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (
        (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') &&
        stateRef.current.moveDir === -1
      ) {
        stateRef.current.moveDir = 0;
      } else if (
        (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') &&
        stateRef.current.moveDir === 1
      ) {
        stateRef.current.moveDir = 0;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stateRef.current.moveDir = 0;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', resetMoveDir);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', resetMoveDir);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stateRef.current.moveDir = 0;
    };
  }, [phase, reducedMotion, drawScene, resetMoveDir]);

  // 单次安全结算（按 roundId 去重，绝不在 setState updater 中调用）
  const settleCurrentRound = useCallback(() => {
    const activeRound = roundIdRef.current;
    if (!activeRound || settledRoundRef.current === activeRound) return;
    settledRoundRef.current = activeRound;
    stateRef.current.running = false;
    stateRef.current.moveDir = 0;

    const finalScore = stateRef.current.score;
    const caughtGood = stateRef.current.caughtGood;
    const hitBugs = stateRef.current.hitBugs;
    const coinsEarned = Math.max(6, Math.round(finalScore / 8) + caughtGood);
    const result: CatchGameResult = {
      score: finalScore,
      coinsEarned,
      caughtGood,
      hitBugs,
    };

    setTimeLeft(0);
    setLastResult(result);
    setPhase('done');
    setFeedback(`本局结束！拿下 ${finalScore} 分，入账 ${coinsEarned} 摸鱼币。`);
    onFinishRef.current(result);
  }, []);

  // 游戏推进单步逻辑（供正常 RAF 与减少动效低频步进共用）
  const advanceSimulation = useCallback(
    (dtSec: number, speedFactor: number, spawnInterval: number) => {
      const st = stateRef.current;
      if (!st.running) return;

      if (st.moveDir !== 0) {
        st.playerX = Math.max(
          8,
          Math.min(ARENA_W - PLAYER_W - 8, st.playerX + st.moveDir * 280 * dtSec),
        );
      }

      st.spawnTimer += dtSec;
      if (st.spawnTimer >= spawnInterval) {
        st.spawnTimer = 0;
        const r = Math.random();
        let kind: FallingKind = 'code';
        let label = '{ }';
        let baseSpeed = 108;
        if (r < 0.24) {
          kind = 'bug';
          label = 'BUG';
          baseSpeed = 126;
        } else if (r < 0.56) {
          kind = 'coffee';
          label = 'CAF';
          baseSpeed = 114;
        } else if (r < 0.7) {
          kind = 'ok200';
          label = '200';
          baseSpeed = 132;
        }
        st.items.push({
          id: st.nextId++,
          x: 28 + Math.random() * (ARENA_W - 56),
          y: -14,
          speed: (baseSpeed + Math.random() * 24) * speedFactor,
          kind,
          label,
        });
      }

      const playerTop = ARENA_H - PLAYER_H - 12;
      const playerBottom = playerTop + PLAYER_H;
      const remaining: FallingItem[] = [];

      for (const item of st.items) {
        item.y += item.speed * dtSec;
        const hitX = item.x >= st.playerX - 12 && item.x <= st.playerX + PLAYER_W + 12;
        const hitY = item.y + 12 >= playerTop && item.y - 12 <= playerBottom;

        if (hitX && hitY) {
          if (item.kind === 'bug') {
            st.combo = 0;
            st.hitBugs += 1;
            st.score = Math.max(0, st.score - 12);
            setScore(st.score);
            setCombo(0);
            setFeedback('撞到红色 BUG！连击中断，得分 -12。');
          } else {
            st.combo += 1;
            st.caughtGood += 1;
            const base = item.kind === 'ok200' ? 25 : item.kind === 'coffee' ? 15 : 10;
            const bonus = Math.min(15, (st.combo - 1) * 3);
            st.score += base + bonus;
            setScore(st.score);
            setCombo(st.combo);
            setFeedback(
              item.kind === 'ok200'
                ? `漂亮！接住 200 OK，+${base + bonus} 分（${st.combo} 连击）`
                : item.kind === 'coffee'
                  ? `续命咖啡豆到手！+${base + bonus} 分`
                  : `稳稳接住代码块！+${base + bonus} 分`,
            );
          }
          continue;
        }

        if (item.y < ARENA_H + 20) {
          remaining.push(item);
        }
      }
      st.items = remaining;
      drawScene();
    },
    [drawScene],
  );

  // 游戏主循环（减少动效使用低频离散步进，非减少动效使用 RAF）与真实截止时间倒计时
  useEffect(() => {
    if (phase !== 'playing') return;

    stateRef.current.running = true;

    const countdownId = window.setInterval(() => {
      const remainingSec = Math.ceil((endsAtRef.current - Date.now()) / 1000);
      if (remainingSec <= 0) {
        window.clearInterval(countdownId);
        settleCurrentRound();
      } else {
        setTimeLeft(remainingSec);
      }
    }, 250);

    if (reducedMotion) {
      // 减少动效模式：完全停用 60fps 连续 RAF，改为固定 260ms 离散跳格步进
      const stepId = window.setInterval(() => {
        advanceSimulation(REDUCED_STEP_MS / 1000, 0.72, 0.85);
      }, REDUCED_STEP_MS);

      return () => {
        stateRef.current.running = false;
        window.clearInterval(countdownId);
        window.clearInterval(stepId);
      };
    }

    let rafId = 0;
    let lastTs = performance.now();

    const loop = (now: number) => {
      if (!stateRef.current.running) return;
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      advanceSimulation(dt, 1, 0.62);
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);

    return () => {
      stateRef.current.running = false;
      window.clearInterval(countdownId);
      window.cancelAnimationFrame(rafId);
    };
  }, [phase, reducedMotion, advanceSimulation, settleCurrentRound]);

  function startGame() {
    roundIdRef.current += 1;
    endsAtRef.current = Date.now() + GAME_DURATION_SEC * 1000;
    stateRef.current = {
      playerX: ARENA_W / 2 - PLAYER_W / 2,
      moveDir: 0,
      items: [],
      nextId: 1,
      score: 0,
      combo: 0,
      caughtGood: 0,
      hitBugs: 0,
      spawnTimer: 0.45,
      running: true,
    };
    setScore(0);
    setCombo(0);
    setTimeLeft(GAME_DURATION_SEC);
    setLastResult(null);
    setFeedback(
      reducedMotion
        ? '已启用低频跳格模式！点按画布、左右按钮或 A/D 移动接盘。'
        : '游戏开始！拖动画面、按左右键或点底部按钮接住好东西！',
    );
    setPhase('playing');
  }

  function handlePointerMove(clientX: number) {
    if (phase !== 'playing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratioX = ((clientX - rect.left) / rect.width) * ARENA_W;
    stateRef.current.playerX = Math.max(
      8,
      Math.min(ARENA_W - PLAYER_W - 8, ratioX - PLAYER_W / 2),
    );
    if (reducedMotion) {
      drawScene();
    }
  }

  function nudgePlayer(delta: number) {
    if (phase !== 'playing') return;
    stateRef.current.playerX = Math.max(
      8,
      Math.min(ARENA_W - PLAYER_W - 8, stateRef.current.playerX + delta),
    );
    drawScene();
  }

  return (
    <div className="pet-minigame-card">
      <div className="pet-minigame-hud">
        <div className="pet-hud-pill">
          <span>得分</span>
          <strong>{score}</strong>
        </div>
        <div className="pet-hud-pill">
          <span>连击</span>
          <strong>x{combo}</strong>
        </div>
        <div className="pet-hud-pill">
          <span>倒计时</span>
          <strong>{timeLeft}s</strong>
        </div>
        <div className="pet-hud-pill">
          <span>最高分</span>
          <strong>{Math.max(bestScore, score)}</strong>
        </div>
      </div>

      <div className="pet-catch-arena-wrap">
        <canvas
          ref={canvasRef}
          width={ARENA_W}
          height={ARENA_H}
          className="pet-catch-canvas"
          onPointerDown={e => {
            e.currentTarget.setPointerCapture(e.pointerId);
            handlePointerMove(e.clientX);
          }}
          onPointerMove={e => {
            if (e.buttons > 0 || e.pointerType === 'touch') {
              handlePointerMove(e.clientX);
            }
          }}
          onPointerCancel={resetMoveDir}
          onLostPointerCapture={resetMoveDir}
          aria-label="接代码块小游戏画布，可拖动或使用左右键移动接盘"
        />
        {phase !== 'playing' && (
          <div className="pet-arena-overlay">
            <p className="pet-arena-title">
              {phase === 'done' && lastResult
                ? `结算：${lastResult.score} 分 · 获 ${lastResult.coinsEarned} 摸鱼币`
                : '接住代码块 & 咖啡豆'}
            </p>
            <p className="pet-arena-sub">
              接住 <code>{'{ }'}</code>、<code>CAF</code>、<code>200</code> 加分，躲开红色{' '}
              <code>BUG</code>
            </p>
            <button type="button" className="pet-btn pet-btn-primary" onClick={startGame}>
              {phase === 'done' ? (
                <RotateCcw size={16} aria-hidden="true" />
              ) : (
                <Play size={16} aria-hidden="true" />
              )}
              <span>{phase === 'done' ? '再来一局' : '开始接码'}</span>
            </button>
          </div>
        )}
      </div>

      <p className="pet-minigame-feedback" role="status" aria-live="polite">
        {feedback}
      </p>

      <div className="pet-catch-controls" aria-label="接盘方向控制">
        <button
          type="button"
          className="pet-btn pet-btn-secondary pet-pad-btn"
          disabled={phase !== 'playing'}
          onPointerDown={e => {
            if (reducedMotion) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            stateRef.current.moveDir = -1;
          }}
          onPointerUp={resetMoveDir}
          onPointerLeave={resetMoveDir}
          onPointerCancel={resetMoveDir}
          onLostPointerCapture={resetMoveDir}
          onClick={() => nudgePlayer(-42)}
        >
          <ChevronLeft size={18} aria-hidden="true" />
          <span>左移 (A / ←)</span>
        </button>
        <button
          type="button"
          className="pet-btn pet-btn-secondary pet-pad-btn"
          disabled={phase !== 'playing'}
          onPointerDown={e => {
            if (reducedMotion) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            stateRef.current.moveDir = 1;
          }}
          onPointerUp={resetMoveDir}
          onPointerLeave={resetMoveDir}
          onPointerCancel={resetMoveDir}
          onLostPointerCapture={resetMoveDir}
          onClick={() => nudgePlayer(42)}
        >
          <span>右移 (D / →)</span>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
