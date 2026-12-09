import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  Layers,
  RotateCcw,
  Sparkles,
  Trophy,
  Undo2,
} from 'lucide-react';
import {
  ARCADE_STORAGE_KEYS,
  isInteractiveKeyTarget,
  readNumberRecord,
  saveBestNumber,
} from './arcadeStorage';

type Direction = 'up' | 'down' | 'left' | 'right';
type Grid = number[][];

type UndoSnapshot = {
  grid: Grid;
  score: number;
  reached2048: boolean;
};

type MoveResult = {
  grid: Grid;
  moved: boolean;
  gained: number;
  mergedCells: string[];
};

const SIZE = 4;

const RANK_LABELS: Record<number, string> = {
  2: 'Hello',
  4: 'HTML',
  8: 'CSS',
  16: 'JS',
  32: 'SQL',
  64: 'Java',
  128: 'Spring',
  256: 'Docker',
  512: 'K8s',
  1024: '架构师',
  2048: 'CTO',
  4096: '开源大神',
  8192: '图灵传人',
};

export function getCoderRankLabel(value: number): string {
  if (value <= 0) return '';
  if (RANK_LABELS[value]) return RANK_LABELS[value];
  return value > 8192 ? '图灵传人' : `Lv.${value}`;
}

function emptyGrid(): Grid {
  return Array.from({length: SIZE}, () => Array<number>(SIZE).fill(0));
}

function cloneGrid(grid: Grid): Grid {
  return grid.map(row => [...row]);
}

function spawnTile(grid: Grid): {grid: Grid; spawnedKey: string | null} {
  const empties: [number, number][] = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (grid[r][c] === 0) empties.push([r, c]);
    }
  }
  if (empties.length === 0) return {grid, spawnedKey: null};
  const [r, c] = empties[Math.floor(Math.random() * empties.length)];
  const next = cloneGrid(grid);
  next[r][c] = Math.random() < 0.9 ? 2 : 4;
  return {grid: next, spawnedKey: `${r}-${c}`};
}

function createInitialGrid(): Grid {
  const first = spawnTile(emptyGrid()).grid;
  return spawnTile(first).grid;
}

function slideLineLeft(line: number[]): {next: number[]; gained: number; mergedIndices: number[]} {
  const nonZero = line.filter(v => v !== 0);
  const next: number[] = [];
  const mergedIndices: number[] = [];
  let gained = 0;

  let i = 0;
  while (i < nonZero.length) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const merged = nonZero[i] * 2;
      next.push(merged);
      mergedIndices.push(next.length - 1);
      gained += merged;
      i += 2;
    } else {
      next.push(nonZero[i]);
      i += 1;
    }
  }

  while (next.length < SIZE) next.push(0);
  return {next, gained, mergedIndices};
}

function moveGrid(grid: Grid, dir: Direction): MoveResult {
  const next = emptyGrid();
  let moved = false;
  let gained = 0;
  const mergedCells: string[] = [];

  if (dir === 'left' || dir === 'right') {
    for (let r = 0; r < SIZE; r++) {
      const source = dir === 'left' ? [...grid[r]] : [...grid[r]].reverse();
      const {next: slid, gained: rowGain, mergedIndices} = slideLineLeft(source);
      const finalRow = dir === 'left' ? slid : [...slid].reverse();
      gained += rowGain;
      for (const idx of mergedIndices) {
        const col = dir === 'left' ? idx : SIZE - 1 - idx;
        mergedCells.push(`${r}-${col}`);
      }
      for (let c = 0; c < SIZE; c++) {
        next[r][c] = finalRow[c];
        if (next[r][c] !== grid[r][c]) moved = true;
      }
    }
  } else {
    for (let c = 0; c < SIZE; c++) {
      const colValues = Array.from({length: SIZE}, (_, r) => grid[r][c]);
      const source = dir === 'up' ? colValues : [...colValues].reverse();
      const {next: slid, gained: colGain, mergedIndices} = slideLineLeft(source);
      const finalCol = dir === 'up' ? slid : [...slid].reverse();
      gained += colGain;
      for (const idx of mergedIndices) {
        const row = dir === 'up' ? idx : SIZE - 1 - idx;
        mergedCells.push(`${row}-${c}`);
      }
      for (let r = 0; r < SIZE; r++) {
        next[r][c] = finalCol[r];
        if (next[r][c] !== grid[r][c]) moved = true;
      }
    }
  }

  return {grid: next, moved, gained, mergedCells};
}

function hasValidMoves(grid: Grid): boolean {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const val = grid[r][c];
      if (val === 0) return true;
      if (r + 1 < SIZE && grid[r + 1][c] === val) return true;
      if (c + 1 < SIZE && grid[r][c + 1] === val) return true;
    }
  }
  return false;
}

function getMaxTile(grid: Grid): number {
  let max = 0;
  for (const row of grid) {
    for (const val of row) {
      if (val > max) max = val;
    }
  }
  return max;
}

function tileTierClass(value: number): string {
  if (value <= 0) return 'tier-0';
  if (value >= 2048) return 'tier-2048';
  return `tier-${value}`;
}

export function Coder2048({
  onRecordChange,
  resetVersion = 0,
}: {
  onRecordChange?: () => void;
  resetVersion?: number;
}) {
  const [grid, setGrid] = useState<Grid>(() => createInitialGrid());
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(() => readNumberRecord(ARCADE_STORAGE_KEYS.coder2048Best));
  const [undoSnapshot, setUndoSnapshot] = useState<UndoSnapshot | null>(null);
  const [wonPromptOpen, setWonPromptOpen] = useState(false);
  const [reached2048, setReached2048] = useState(false);
  const [moveSeq, setMoveSeq] = useState(0);
  const [lastGain, setLastGain] = useState(0);
  const [spawnedKey, setSpawnedKey] = useState<string | null>(null);
  const [mergedSet, setMergedSet] = useState<Set<string>>(() => new Set());

  const boardRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{id: number; x: number; y: number} | null>(null);

  useEffect(() => {
    setBestScore(readNumberRecord(ARCADE_STORAGE_KEYS.coder2048Best));
  }, [resetVersion]);

  const maxTile = useMemo(() => getMaxTile(grid), [grid]);
  // Independent end-of-game derivation ensures reaching 2048 on the final legal move
  // transitions cleanly to Game Over once the victory dialog is dismissed.
  const gameOver = useMemo(() => !hasValidMoves(grid), [grid]);

  const restartGame = useCallback(() => {
    setGrid(createInitialGrid());
    setScore(0);
    setUndoSnapshot(null);
    setWonPromptOpen(false);
    setReached2048(false);
    setLastGain(0);
    setSpawnedKey(null);
    setMergedSet(new Set());
    setMoveSeq(s => s + 1);
  }, []);

  const performMove = useCallback((dir: Direction) => {
    if (gameOver || wonPromptOpen) return;

    const result = moveGrid(grid, dir);
    if (!result.moved) return;

    setUndoSnapshot({grid: cloneGrid(grid), score, reached2048});
    const {grid: withSpawn, spawnedKey: nextSpawn} = spawnTile(result.grid);
    const nextScore = score + result.gained;
    const nextMax = getMaxTile(withSpawn);

    setGrid(withSpawn);
    setScore(nextScore);
    setLastGain(result.gained);
    setSpawnedKey(nextSpawn);
    setMergedSet(new Set(result.mergedCells));
    setMoveSeq(s => s + 1);

    const updatedBest = saveBestNumber(ARCADE_STORAGE_KEYS.coder2048Best, nextScore);
    const prevMaxTile = readNumberRecord(ARCADE_STORAGE_KEYS.coder2048MaxTile);
    const updatedMaxTile = saveBestNumber(ARCADE_STORAGE_KEYS.coder2048MaxTile, nextMax);
    if (updatedBest !== bestScore || updatedMaxTile !== prevMaxTile) {
      setBestScore(updatedBest);
      onRecordChange?.();
    }

    if (!reached2048 && nextMax >= 2048) {
      setReached2048(true);
      setWonPromptOpen(true);
    }
  }, [bestScore, gameOver, grid, onRecordChange, reached2048, score, wonPromptOpen]);

  const handleUndo = useCallback(() => {
    if (!undoSnapshot) return;
    setGrid(cloneGrid(undoSnapshot.grid));
    setScore(undoSnapshot.score);
    setReached2048(undoSnapshot.reached2048);
    setUndoSnapshot(null);
    setWonPromptOpen(false);
    setLastGain(0);
    setSpawnedKey(null);
    setMergedSet(new Set());
  }, [undoSnapshot]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isInteractiveKeyTarget(event.target, boardRef.current)) {
        return;
      }

      const key = event.key;
      let dir: Direction | null = null;
      if (key === 'ArrowUp' || key === 'w' || key === 'W') dir = 'up';
      else if (key === 'ArrowDown' || key === 's' || key === 'S') dir = 'down';
      else if (key === 'ArrowLeft' || key === 'a' || key === 'A') dir = 'left';
      else if (key === 'ArrowRight' || key === 'd' || key === 'D') dir = 'right';

      if (dir) {
        event.preventDefault();
        performMove(dir);
      } else if ((key === 'z' || key === 'Z') && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        handleUndo();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, performMove]);

  const handleTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    if (event.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    const touch = event.touches[0];
    touchStartRef.current = {id: touch.identifier, x: touch.clientX, y: touch.clientY};
  };

  const handleTouchMove = (event: React.TouchEvent<HTMLDivElement>) => {
    if (event.touches.length > 1) {
      touchStartRef.current = null;
    }
  };

  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    const origin = touchStartRef.current;
    if (!origin) return;

    let matchedTouch: React.Touch | null = null;
    for (let i = 0; i < event.changedTouches.length; i++) {
      const candidate = event.changedTouches[i];
      if (candidate.identifier === origin.id) {
        matchedTouch = candidate;
        break;
      }
    }
    if (!matchedTouch) return;

    touchStartRef.current = null;
    const dx = matchedTouch.clientX - origin.x;
    const dy = matchedTouch.clientY - origin.y;

    const threshold = 24;
    if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

    if (Math.abs(dx) > Math.abs(dy)) {
      performMove(dx > 0 ? 'right' : 'left');
    } else {
      performMove(dy > 0 ? 'down' : 'up');
    }
  };

  const handleTouchCancel = () => {
    touchStartRef.current = null;
  };

  return (
    <section className="arcade-panel coder2048-stage" aria-label="码农 2048">
      <div className="arcade-stage-header">
        <div>
          <h2 className="arcade-game-title">
            <Layers size={20} aria-hidden="true"/>
            <span>码农 2048</span>
            <span className="arcade-tag">Tech Stack Evolution</span>
          </h2>
          <p className="arcade-game-desc">从 Hello World 一路合并晋升到 2048 CTO！支持键盘方向键 / WASD、棋盘滑动与屏幕方向键。</p>
        </div>
        <div className="coder2048-actions">
          <button
            type="button"
            className="arcade-action-btn"
            onClick={handleUndo}
            disabled={!undoSnapshot}
            title="撤销上一步"
          >
            <Undo2 size={15} aria-hidden="true"/>
            <span>撤销一步</span>
          </button>
          <button type="button" className="arcade-action-btn" onClick={restartGame}>
            <RotateCcw size={15} aria-hidden="true"/>
            <span>重开一局</span>
          </button>
        </div>
      </div>

      <div className="arcade-hud-row">
        <div className="arcade-stat-card">
          <span className="arcade-stat-label"><Sparkles size={14} aria-hidden="true"/> 当前分数</span>
          <strong className="arcade-stat-value">
            {score}
            {lastGain > 0 && <em className="arcade-gain-pill" key={moveSeq}>+{lastGain}</em>}
          </strong>
        </div>
        <div className="arcade-stat-card">
          <span className="arcade-stat-label"><Trophy size={14} aria-hidden="true"/> 历史最高</span>
          <strong className="arcade-stat-value">{bestScore}</strong>
        </div>
        <div className="arcade-stat-card">
          <span className="arcade-stat-label"><Award size={14} aria-hidden="true"/> 当前职级</span>
          <strong className="arcade-stat-value">{getCoderRankLabel(maxTile)}</strong>
        </div>
      </div>

      <div className="coder2048-layout">
        <div className="coder2048-board-wrap">
          <div
            ref={boardRef}
            tabIndex={0}
            className="coder2048-board"
            role="application"
            aria-label="码农 2048 棋盘，聚焦后可使用方向键或 WASD 移动，移动端可直接滑动"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchCancel}
          >
            {grid.map((row, r) =>
              row.map((value, c) => {
                const key = `${r}-${c}`;
                const isSpawned = spawnedKey === key;
                const isMerged = mergedSet.has(key);
                return (
                  <div
                    key={key}
                    className={[
                      'coder2048-tile',
                      tileTierClass(value),
                      isSpawned ? 'is-spawned' : '',
                      isMerged ? 'is-merged' : '',
                    ].filter(Boolean).join(' ')}
                    data-seq={isSpawned || isMerged ? moveSeq : undefined}
                  >
                    {value > 0 && (
                      <>
                        <span className="coder2048-num">{value}</span>
                        <span className="coder2048-rank">{getCoderRankLabel(value)}</span>
                      </>
                    )}
                  </div>
                );
              }),
            )}

            {wonPromptOpen && (
              <div className="arcade-overlay-card" role="dialog" aria-label="达成 2048 CTO">
                <Trophy size={28} aria-hidden="true"/>
                <h3>晋升成功：2048 CTO！</h3>
                <p>当前得分 {score}，{gameOver ? '棋盘已满，可继续查看终局或撤销一步。' : '可以继续合并冲刺 4096 开源大神。'}</p>
                <div className="arcade-overlay-actions">
                  <button
                    type="button"
                    className="button primary"
                    onClick={() => setWonPromptOpen(false)}
                  >
                    继续挑战
                  </button>
                  <button type="button" className="button secondary" onClick={restartGame}>
                    重新开始
                  </button>
                </div>
              </div>
            )}

            {gameOver && !wonPromptOpen && (
              <div className="arcade-overlay-card" role="dialog" aria-label="游戏结束">
                <h3>棋盘已满，本轮定级 {getCoderRankLabel(maxTile)}</h3>
                <p>最终得分 {score}，历史最高 {bestScore}。</p>
                <div className="arcade-overlay-actions">
                  {undoSnapshot && (
                    <button type="button" className="button secondary" onClick={handleUndo}>
                      撤销最后一步
                    </button>
                  )}
                  <button type="button" className="button primary" onClick={restartGame}>
                    再来一局
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <aside className="coder2048-side">
          <div className="coder2048-dpad-card">
            <span className="arcade-mini-heading">触控方向键</span>
            <div className="coder2048-dpad" role="group" aria-label="方向控制按钮">
              <button
                type="button"
                className="dpad-btn dpad-up"
                aria-label="向上合并"
                onClick={() => performMove('up')}
              >
                <ArrowUp size={20} aria-hidden="true"/>
              </button>
              <button
                type="button"
                className="dpad-btn dpad-left"
                aria-label="向左合并"
                onClick={() => performMove('left')}
              >
                <ArrowLeft size={20} aria-hidden="true"/>
              </button>
              <button
                type="button"
                className="dpad-btn dpad-down"
                aria-label="向下合并"
                onClick={() => performMove('down')}
              >
                <ArrowDown size={20} aria-hidden="true"/>
              </button>
              <button
                type="button"
                className="dpad-btn dpad-right"
                aria-label="向右合并"
                onClick={() => performMove('right')}
              >
                <ArrowRight size={20} aria-hidden="true"/>
              </button>
            </div>
          </div>

          <div className="coder2048-ladder">
            <span className="arcade-mini-heading">技术栈晋升路线</span>
            <ol className="coder2048-ladder-list">
              {[2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048].map(tier => (
                <li
                  key={tier}
                  className={`ladder-chip ${maxTile >= tier ? 'is-unlocked' : ''}`}
                >
                  <code>{tier}</code>
                  <span>{getCoderRankLabel(tier)}</span>
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </section>
  );
}
