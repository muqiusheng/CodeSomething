import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Bug, Clock3, Flag, RotateCcw, Search, ShieldCheck, Skull, Trophy} from 'lucide-react';
import {
  formatSeconds,
  readSweeperBestTimes,
  saveSweeperBestTime,
  type SweeperBestTimes,
  type SweeperDifficulty,
} from './arcadeStorage';

type Cell = {
  row: number;
  col: number;
  isMine: boolean;
  revealed: boolean;
  flagged: boolean;
  adjacent: number;
  exploded?: boolean;
};

type GameStatus = 'idle' | 'playing' | 'won' | 'lost';
type ToolMode = 'reveal' | 'flag';

type DifficultyConfig = {
  id: SweeperDifficulty;
  label: string;
  subtitle: string;
  rows: number;
  cols: number;
  mines: number;
};

const DIFFICULTIES: readonly DifficultyConfig[] = [
  {id: 'intern', label: '实习 9×9', subtitle: '10 个 Bug · 轻松热身', rows: 9, cols: 9, mines: 10},
  {id: 'oncall', label: '值班 12×12', subtitle: '22 个 Bug · 常规排查', rows: 12, cols: 12, mines: 22},
  {id: 'deploy', label: '上线前夜 16×12', subtitle: '36 个 Bug · 竖屏适配高难', rows: 16, cols: 12, mines: 36},
];

const DIRECTIONS: readonly [number, number][] = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
];

function createEmptyBoard(rows: number, cols: number): Cell[][] {
  return Array.from({length: rows}, (_, row) =>
    Array.from({length: cols}, (_, col) => ({
      row,
      col,
      isMine: false,
      revealed: false,
      flagged: false,
      adjacent: 0,
    })),
  );
}

function cloneBoard(board: Cell[][]): Cell[][] {
  return board.map(row => row.map(cell => ({...cell})));
}

function placeMinesSafely(board: Cell[][], mines: number, safeRow: number, safeCol: number): Cell[][] {
  const rows = board.length;
  const cols = board[0].length;
  const next = cloneBoard(board);

  const safeZone = new Set<string>();
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const nr = safeRow + dr;
      const nc = safeCol + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        safeZone.add(`${nr},${nc}`);
      }
    }
  }

  const candidates: [number, number][] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!safeZone.has(`${r},${c}`)) {
        candidates.push([r, c]);
      }
    }
  }

  if (candidates.length < mines) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if ((r !== safeRow || c !== safeCol) && safeZone.has(`${r},${c}`)) {
          candidates.push([r, c]);
        }
      }
    }
  }

  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  for (let i = 0; i < mines && i < candidates.length; i++) {
    const [r, c] = candidates[i];
    next[r][c].isMine = true;
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (next[r][c].isMine) continue;
      let count = 0;
      for (const [dr, dc] of DIRECTIONS) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && next[nr][nc].isMine) {
          count++;
        }
      }
      next[r][c].adjacent = count;
    }
  }

  return next;
}

function floodReveal(board: Cell[][], startRow: number, startCol: number): void {
  const rows = board.length;
  const cols = board[0].length;
  const queue: [number, number][] = [[startRow, startCol]];

  while (queue.length > 0) {
    const [r, c] = queue.shift()!;
    const cell = board[r][c];
    if (cell.revealed || cell.flagged) continue;
    cell.revealed = true;
    if (cell.adjacent === 0 && !cell.isMine) {
      for (const [dr, dc] of DIRECTIONS) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
          const neighbor = board[nr][nc];
          if (!neighbor.revealed && !neighbor.flagged && !neighbor.isMine) {
            queue.push([nr, nc]);
          }
        }
      }
    }
  }
}

function checkWin(board: Cell[][], totalMines: number): boolean {
  let hiddenSafe = 0;
  for (const row of board) {
    for (const cell of row) {
      if (!cell.isMine && !cell.revealed) {
        hiddenSafe++;
      }
    }
  }
  return hiddenSafe === 0 && totalMines > 0;
}

export function BugSweeper({
  onRecordChange,
  resetVersion = 0,
}: {
  onRecordChange?: () => void;
  resetVersion?: number;
}) {
  const [difficulty, setDifficulty] = useState<SweeperDifficulty>('intern');
  const config = useMemo(
    () => DIFFICULTIES.find(item => item.id === difficulty) ?? DIFFICULTIES[0],
    [difficulty],
  );

  const [board, setBoard] = useState<Cell[][]>(() => createEmptyBoard(config.rows, config.cols));
  const [status, setStatus] = useState<GameStatus>('idle');
  const [toolMode, setToolMode] = useState<ToolMode>('reveal');
  const [elapsed, setElapsed] = useState(0);
  const [bestTimes, setBestTimes] = useState<SweeperBestTimes>(() => readSweeperBestTimes());
  const [newBestBanner, setNewBestBanner] = useState(false);
  const [focusCell, setFocusCell] = useState<{row: number; col: number}>({row: 0, col: 0});

  const cellRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  useEffect(() => {
    setBestTimes(readSweeperBestTimes());
    setNewBestBanner(false);
  }, [resetVersion]);

  const resetGame = useCallback((nextDiff?: SweeperDifficulty) => {
    const targetId = nextDiff ?? difficulty;
    const targetConfig = DIFFICULTIES.find(item => item.id === targetId) ?? DIFFICULTIES[0];
    setBoard(createEmptyBoard(targetConfig.rows, targetConfig.cols));
    setStatus('idle');
    setElapsed(0);
    setNewBestBanner(false);
    setFocusCell({row: 0, col: 0});
  }, [difficulty]);

  const handleDifficultyChange = (nextDiff: SweeperDifficulty) => {
    setDifficulty(nextDiff);
    resetGame(nextDiff);
  };

  useEffect(() => {
    if (status !== 'playing') return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setElapsed(prev => Math.min(prev + 1, 5999));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  const flaggedCount = useMemo(() => {
    let count = 0;
    for (const row of board) {
      for (const cell of row) {
        if (cell.flagged) count++;
      }
    }
    return count;
  }, [board]);

  const remainingBugs = config.mines - flaggedCount;
  const currentBest = bestTimes[difficulty];

  const completeWin = useCallback((nextBoard: Cell[][], finalSeconds: number) => {
    for (const row of nextBoard) {
      for (const cell of row) {
        if (cell.isMine) cell.flagged = true;
      }
    }
    const prevBest = readSweeperBestTimes()[difficulty];
    const updated = saveSweeperBestTime(difficulty, Math.max(1, finalSeconds));
    setBestTimes(updated);
    setNewBestBanner(prevBest === undefined || Math.max(1, finalSeconds) < prevBest);
    setStatus('won');
    onRecordChange?.();
  }, [difficulty, onRecordChange]);

  const triggerLoss = useCallback((nextBoard: Cell[][], hitRow: number, hitCol: number) => {
    for (const row of nextBoard) {
      for (const cell of row) {
        if (cell.isMine) {
          cell.revealed = true;
        }
      }
    }
    nextBoard[hitRow][hitCol].exploded = true;
    setStatus('lost');
  }, []);

  const toggleFlag = useCallback((row: number, col: number) => {
    if (status === 'won' || status === 'lost') return;
    setBoard(prev => {
      const target = prev[row][col];
      if (target.revealed) return prev;
      const next = cloneBoard(prev);
      next[row][col].flagged = !next[row][col].flagged;
      return next;
    });
  }, [status]);

  const handleCellAction = useCallback((row: number, col: number, forceFlag = false) => {
    setFocusCell({row, col});
    if (status === 'won' || status === 'lost') return;

    const useFlag = forceFlag || toolMode === 'flag';
    const clicked = board[row][col];

    if (useFlag) {
      if (!clicked.revealed) {
        toggleFlag(row, col);
      }
      return;
    }

    if (clicked.flagged) return;

    if (clicked.revealed) {
      if (clicked.adjacent <= 0) return;
      let adjacentFlags = 0;
      const hiddenNeighbors: [number, number][] = [];
      for (const [dr, dc] of DIRECTIONS) {
        const nr = row + dr;
        const nc = col + dc;
        if (nr >= 0 && nr < config.rows && nc >= 0 && nc < config.cols) {
          const neighbor = board[nr][nc];
          if (neighbor.flagged) adjacentFlags++;
          else if (!neighbor.revealed) hiddenNeighbors.push([nr, nc]);
        }
      }
      if (adjacentFlags !== clicked.adjacent || hiddenNeighbors.length === 0) return;

      const next = cloneBoard(board);
      let explodedCell: [number, number] | null = null;
      for (const [nr, nc] of hiddenNeighbors) {
        if (next[nr][nc].isMine) {
          explodedCell = [nr, nc];
          break;
        }
        floodReveal(next, nr, nc);
      }

      if (explodedCell) {
        triggerLoss(next, explodedCell[0], explodedCell[1]);
        setBoard(next);
        return;
      }

      if (checkWin(next, config.mines)) {
        completeWin(next, elapsed);
      }
      setBoard(next);
      return;
    }

    let workingBoard = board;
    if (status === 'idle') {
      workingBoard = placeMinesSafely(board, config.mines, row, col);
      setStatus('playing');
    } else {
      workingBoard = cloneBoard(board);
    }

    if (workingBoard[row][col].isMine) {
      triggerLoss(workingBoard, row, col);
      setBoard(workingBoard);
      return;
    }

    floodReveal(workingBoard, row, col);

    if (checkWin(workingBoard, config.mines)) {
      completeWin(workingBoard, elapsed);
    }
    setBoard(workingBoard);
  }, [board, completeWin, config.cols, config.mines, config.rows, elapsed, status, toggleFlag, toolMode, triggerLoss]);

  const moveGridFocus = useCallback((nextRow: number, nextCol: number) => {
    const r = Math.max(0, Math.min(config.rows - 1, nextRow));
    const c = Math.max(0, Math.min(config.cols - 1, nextCol));
    setFocusCell({row: r, col: c});
    const el = cellRefs.current.get(`${r}-${c}`);
    el?.focus();
  }, [config.cols, config.rows]);

  const handleCellKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, row: number, col: number) => {
    switch (event.key) {
      case 'ArrowUp':
        event.preventDefault();
        moveGridFocus(row - 1, col);
        break;
      case 'ArrowDown':
        event.preventDefault();
        moveGridFocus(row + 1, col);
        break;
      case 'ArrowLeft':
        event.preventDefault();
        moveGridFocus(row, col - 1);
        break;
      case 'ArrowRight':
        event.preventDefault();
        moveGridFocus(row, col + 1);
        break;
      case 'Home':
        event.preventDefault();
        moveGridFocus(row, 0);
        break;
      case 'End':
        event.preventDefault();
        moveGridFocus(row, config.cols - 1);
        break;
      case 'f':
      case 'F':
        event.preventDefault();
        handleCellAction(row, col, true);
        break;
      default:
        break;
    }
  };

  return (
    <section className="arcade-panel sweeper-stage" aria-label="Bug 排雷">
      <div className="arcade-stage-header">
        <div>
          <h2 className="arcade-game-title">
            <Bug size={20} aria-hidden="true"/>
            <span>Bug 排雷</span>
            <span className="arcade-tag">Minesweeper</span>
          </h2>
          <p className="arcade-game-desc">首步必定安全展开。桌面支持右键或键盘方向键 + F 标旗，手机请切换下方「排查 / 标旗」模式。</p>
        </div>
        <div className="arcade-difficulty-bar" role="group" aria-label="选择排雷难度">
          {DIFFICULTIES.map(item => (
            <button
              key={item.id}
              type="button"
              className={`arcade-chip ${difficulty === item.id ? 'is-active' : ''}`}
              aria-pressed={difficulty === item.id}
              onClick={() => handleDifficultyChange(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="arcade-hud-row">
        <div className="arcade-stat-card">
          <span className="arcade-stat-label"><Bug size={14} aria-hidden="true"/> 剩余 Bug</span>
          <strong className="arcade-stat-value">{remainingBugs}</strong>
        </div>
        <div className="arcade-stat-card">
          <span className="arcade-stat-label"><Clock3 size={14} aria-hidden="true"/> 排查用时</span>
          <strong className="arcade-stat-value">{formatSeconds(elapsed)}</strong>
        </div>
        <div className="arcade-stat-card">
          <span className="arcade-stat-label"><Trophy size={14} aria-hidden="true"/> 最佳用时</span>
          <strong className="arcade-stat-value">{currentBest !== undefined ? formatSeconds(currentBest) : '--:--'}</strong>
        </div>
      </div>

      <div className="sweeper-toolbar">
        <div className="sweeper-mode-toggle" role="group" aria-label="点击操作模式">
          <button
            type="button"
            className={`arcade-mode-btn ${toolMode === 'reveal' ? 'is-active' : ''}`}
            aria-pressed={toolMode === 'reveal'}
            onClick={() => setToolMode('reveal')}
          >
            <Search size={16} aria-hidden="true"/>
            <span>排查模式</span>
          </button>
          <button
            type="button"
            className={`arcade-mode-btn is-flag ${toolMode === 'flag' ? 'is-active' : ''}`}
            aria-pressed={toolMode === 'flag'}
            onClick={() => setToolMode('flag')}
          >
            <Flag size={16} aria-hidden="true"/>
            <span>标旗模式</span>
          </button>
        </div>

        <button type="button" className="arcade-action-btn" onClick={() => resetGame()}>
          <RotateCcw size={15} aria-hidden="true"/>
          <span>重新部署</span>
        </button>
      </div>

      {status === 'won' && (
        <div className="arcade-banner is-success" role="status">
          <ShieldCheck size={18} aria-hidden="true"/>
          <div>
            <strong>零 Bug 顺利上线！</strong>
            <span>耗时 {formatSeconds(elapsed)}{newBestBanner ? ' · 刷新当前难度最佳纪录' : ''}</span>
          </div>
          <button type="button" className="arcade-banner-btn" onClick={() => resetGame()}>再来一局</button>
        </div>
      )}

      {status === 'lost' && (
        <div className="arcade-banner is-danger" role="status">
          <Skull size={18} aria-hidden="true"/>
          <div>
            <strong>触发线上 P0 故障！</strong>
            <span>已标出所有隐藏 Bug 位置，可立即重开复盘。</span>
          </div>
          <button type="button" className="arcade-banner-btn" onClick={() => resetGame()}>回滚重来</button>
        </div>
      )}

      <div className="sweeper-board-frame" data-cols={config.cols}>
        <div
          className="sweeper-grid"
          role="grid"
          aria-label={`Bug 排雷棋盘 ${config.rows} 行 ${config.cols} 列`}
          style={{gridTemplateColumns: `repeat(${config.cols}, minmax(25px, 1fr))`}}
          onContextMenu={event => event.preventDefault()}
        >
          {board.map((rowCells, r) =>
            rowCells.map((cell, c) => {
              const key = `${r}-${c}`;
              const isFocusTarget = focusCell.row === r && focusCell.col === c;
              const wrongFlag = status === 'lost' && cell.flagged && !cell.isMine;
              const label = cell.revealed
                ? cell.isMine
                  ? 'Bug 地雷'
                  : cell.adjacent > 0
                    ? `周围有 ${cell.adjacent} 个 Bug`
                    : '安全空白格'
                : cell.flagged
                  ? '已标记 Bug 旗帜'
                  : '未排查格子';

              return (
                <button
                  key={key}
                  ref={node => {
                    if (node) cellRefs.current.set(key, node);
                    else cellRefs.current.delete(key);
                  }}
                  type="button"
                  role="gridcell"
                  tabIndex={isFocusTarget ? 0 : -1}
                  aria-label={`第 ${r + 1} 行第 ${c + 1} 列，${label}`}
                  className={[
                    'sweeper-cell',
                    cell.revealed ? 'is-revealed' : 'is-hidden',
                    cell.flagged ? 'is-flagged' : '',
                    cell.revealed && cell.isMine ? 'is-mine' : '',
                    cell.exploded ? 'is-exploded' : '',
                    wrongFlag ? 'is-wrong-flag' : '',
                    cell.revealed && cell.adjacent > 0 ? `num-${cell.adjacent}` : '',
                  ].filter(Boolean).join(' ')}
                  onFocus={() => setFocusCell({row: r, col: c})}
                  onKeyDown={event => handleCellKeyDown(event, r, c)}
                  onClick={() => handleCellAction(r, c, false)}
                  onContextMenu={event => {
                    event.preventDefault();
                    handleCellAction(r, c, true);
                  }}
                >
                  {cell.revealed ? (
                    cell.isMine ? (
                      <Bug size={14} aria-hidden="true"/>
                    ) : cell.adjacent > 0 ? (
                      <span>{cell.adjacent}</span>
                    ) : null
                  ) : cell.flagged ? (
                    <Flag size={13} aria-hidden="true"/>
                  ) : null}
                </button>
              );
            }),
          )}
        </div>
      </div>

      <p className="arcade-tip-line">
        小技巧：点击已揭开的数字格，若周围旗帜数等于该数字，可一键展开其余安全格；键盘单 Tab 进出棋盘，方向键移动，F 标旗。{config.subtitle}。
      </p>
    </section>
  );
}
