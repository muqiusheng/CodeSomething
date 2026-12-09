import {useCallback, useEffect, useRef, useState} from 'react';
import {Bug, CheckCircle2, Play, RotateCcw} from 'lucide-react';

type MoleType = 'empty' | 'bug' | 'safe';

interface PortSlot {
  type: MoleType;
  label: string;
}

export interface WhackGameResult {
  score: number;
  bugsSquashed: number;
  coinsEarned: number;
}

interface BugWhackGameProps {
  bestScore: number;
  reducedMotion: boolean;
  onFinish: (result: WhackGameResult) => void;
}

const BUG_LABELS = ['NPE', '500', '404', 'OOM', '死锁', 'NaN'];
const GAME_DURATION_SEC = 24;

function createEmptySlots(): PortSlot[] {
  return Array.from({length: 9}, () => ({type: 'empty', label: ''}));
}

export function BugWhackGame({bestScore, reducedMotion, onFinish}: BugWhackGameProps) {
  const [phase, setPhase] = useState<'idle' | 'playing' | 'done'>('idle');
  const [slots, setSlots] = useState<PortSlot[]>(createEmptySlots);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bugsSquashed, setBugsSquashed] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION_SEC);
  const [feedback, setFeedback] = useState('看到红色像素 Bug 立刻点掉！别误伤绿色 200 OK 服务。');
  const [lastResult, setLastResult] = useState<WhackGameResult | null>(null);

  const slotsRef = useRef<PortSlot[]>(createEmptySlots());
  const statsRef = useRef({score: 0, combo: 0, bugsSquashed: 0});
  const roundIdRef = useRef(0);
  const settledRoundRef = useRef(0);
  const endsAtRef = useRef(0);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  // 原子消费目标槽位后再计分，杜绝 StrictMode 下 updater 二次执行造成重复计分
  const hitSlot = useCallback((index: number) => {
    if (phaseRef.current !== 'playing') return;
    const target = slotsRef.current[index];
    if (!target || target.type === 'empty') return;

    const nextSlots = [...slotsRef.current];
    nextSlots[index] = {type: 'empty', label: ''};
    slotsRef.current = nextSlots;
    setSlots(nextSlots);

    if (target.type === 'bug') {
      statsRef.current.combo += 1;
      statsRef.current.bugsSquashed += 1;
      const gain = 10 + Math.min(12, (statsRef.current.combo - 1) * 2);
      statsRef.current.score += gain;
      setScore(statsRef.current.score);
      setCombo(statsRef.current.combo);
      setBugsSquashed(statsRef.current.bugsSquashed);
      setFeedback(`成功修复 ${target.label}！+${gain} 分（${statsRef.current.combo} 连击）`);
    } else {
      statsRef.current.combo = 0;
      statsRef.current.score = Math.max(0, statsRef.current.score - 8);
      setScore(statsRef.current.score);
      setCombo(0);
      setFeedback('误杀了正常的 200 OK 接口！得分 -8，连击归零。');
    }
  }, []);

  // 按 roundId 去重的单次结算，绝不在 setState updater 中触发副作用
  const settleCurrentRound = useCallback(() => {
    const activeRound = roundIdRef.current;
    if (!activeRound || settledRoundRef.current === activeRound) return;
    settledRoundRef.current = activeRound;

    const empty = createEmptySlots();
    slotsRef.current = empty;
    setSlots(empty);
    setTimeLeft(0);

    const finalScore = statsRef.current.score;
    const squashed = statsRef.current.bugsSquashed;
    const coinsEarned = Math.max(6, Math.round(finalScore / 7) + squashed);
    const result: WhackGameResult = {
      score: finalScore,
      bugsSquashed: squashed,
      coinsEarned,
    };

    setLastResult(result);
    setPhase('done');
    setFeedback(`抓虫结束！共消灭 ${squashed} 只 Bug，入账 ${coinsEarned} 摸鱼币。`);
    onFinishRef.current(result);
  }, []);

  // 支持数字键 1-9 快速抓虫
  useEffect(() => {
    if (phase !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '1' && e.key <= '9') {
        hitSlot(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, hitSlot]);

  useEffect(() => {
    if (phase !== 'playing') return;

    const spawnIntervalMs = reducedMotion ? 950 : 760;

    const spawnId = window.setInterval(() => {
      const next = createEmptySlots();
      const count = Math.random() < 0.45 ? 2 : 1;
      const chosen = new Set<number>();
      while (chosen.size < count) {
        chosen.add(Math.floor(Math.random() * 9));
      }
      chosen.forEach(idx => {
        const isSafe = Math.random() < 0.22;
        next[idx] = isSafe
          ? {type: 'safe', label: '200 OK'}
          : {
              type: 'bug',
              label: BUG_LABELS[Math.floor(Math.random() * BUG_LABELS.length)],
            };
      });
      slotsRef.current = next;
      setSlots(next);
    }, spawnIntervalMs);

    const countdownId = window.setInterval(() => {
      const remainingSec = Math.ceil((endsAtRef.current - Date.now()) / 1000);
      if (remainingSec <= 0) {
        window.clearInterval(spawnId);
        window.clearInterval(countdownId);
        settleCurrentRound();
      } else {
        setTimeLeft(remainingSec);
      }
    }, 250);

    return () => {
      window.clearInterval(spawnId);
      window.clearInterval(countdownId);
    };
  }, [phase, reducedMotion, settleCurrentRound]);

  function startGame() {
    roundIdRef.current += 1;
    endsAtRef.current = Date.now() + GAME_DURATION_SEC * 1000;
    statsRef.current = {score: 0, combo: 0, bugsSquashed: 0};
    const empty = createEmptySlots();
    slotsRef.current = empty;
    setSlots(empty);
    setScore(0);
    setCombo(0);
    setBugsSquashed(0);
    setTimeLeft(GAME_DURATION_SEC);
    setLastResult(null);
    setFeedback('端口巡检启动！快按格子或数字键 1–9 抓虫！');
    setPhase('playing');
  }

  return (
    <div className="pet-minigame-card">
      <div className="pet-minigame-hud">
        <div className="pet-hud-pill">
          <span>得分</span>
          <strong>{score}</strong>
        </div>
        <div className="pet-hud-pill">
          <span>抓虫</span>
          <strong>{bugsSquashed}</strong>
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

      <div className="pet-whack-grid" role="group" aria-label="9 个终端端口抓虫网格">
        {slots.map((slot, idx) => {
          const isBug = slot.type === 'bug';
          const isSafe = slot.type === 'safe';
          return (
            <button
              key={idx}
              type="button"
              className={`pet-whack-cell ${isBug ? 'is-bug' : isSafe ? 'is-safe' : ''}`}
              disabled={phase !== 'playing'}
              onClick={() => hitSlot(idx)}
              aria-label={`端口 ${idx + 1}：${isBug ? `发现 Bug ${slot.label}，点击消灭` : isSafe ? '正常服务 200 OK，请勿点击' : '空闲'}`}
            >
              <span className="pet-whack-port" aria-hidden="true">
                :{8081 + idx}
              </span>
              {isBug && (
                <span className="pet-whack-badge">
                  <Bug size={18} aria-hidden="true" />
                  <strong>{slot.label}</strong>
                </span>
              )}
              {isSafe && (
                <span className="pet-whack-badge">
                  <CheckCircle2 size={18} aria-hidden="true" />
                  <strong>{slot.label}</strong>
                </span>
              )}
              {!isBug && !isSafe && <span className="pet-whack-idle">idle</span>}
            </button>
          );
        })}
      </div>

      <p className="pet-minigame-feedback" role="status" aria-live="polite">
        {feedback}
      </p>

      <div className="pet-whack-footer">
        {phase !== 'playing' ? (
          <button type="button" className="pet-btn pet-btn-primary" onClick={startGame}>
            {phase === 'done' ? (
              <RotateCcw size={16} aria-hidden="true" />
            ) : (
              <Play size={16} aria-hidden="true" />
            )}
            <span>
              {phase === 'done' && lastResult
                ? `再来一局（上次 ${lastResult.score} 分）`
                : '开始端口抓虫'}
            </span>
          </button>
        ) : (
          <span className="pet-whack-combo-note">
            当前连击 <strong>x{combo}</strong> · 支持键盘 <code>1–9</code> 快打
          </span>
        )}
      </div>
    </div>
  );
}
