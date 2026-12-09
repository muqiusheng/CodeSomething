import {
  DIR_BOTTOM,
  DIR_LEFT,
  DIR_RIGHT,
  DIR_TOP,
  type BoardEvaluation,
  type EndlessSize,
  type HintSuggestion,
  type LevelDefinition,
  type NodeFeature,
  type PipeKind,
  type Rotation,
  type TileBlueprint,
  type TileState,
} from './types.ts';

export function tileKey(row: number, col: number): string {
  return `${row},${col}`;
}

export function normalizeRotation(rot: number): Rotation {
  return (((rot % 4) + 4) % 4) as Rotation;
}

export function defaultBaseMask(pipe: PipeKind): number {
  switch (pipe) {
    case 'source':
    case 'sink':
      return DIR_RIGHT;
    case 'straight':
      return DIR_LEFT | DIR_RIGHT;
    case 'elbow':
      return DIR_TOP | DIR_RIGHT;
    case 'tee':
      return DIR_TOP | DIR_RIGHT | DIR_LEFT;
    case 'cross':
      return DIR_TOP | DIR_RIGHT | DIR_BOTTOM | DIR_LEFT;
    case 'firewall':
    case 'empty':
    default:
      return 0;
  }
}

export function rotateMask(mask: number, stepsClockwise: number): number {
  const steps = normalizeRotation(stepsClockwise);
  let current = mask;
  for (let i = 0; i < steps; i++) {
    let next = 0;
    if (current & DIR_TOP) next |= DIR_RIGHT;
    if (current & DIR_RIGHT) next |= DIR_BOTTOM;
    if (current & DIR_BOTTOM) next |= DIR_LEFT;
    if (current & DIR_LEFT) next |= DIR_TOP;
    current = next;
  }
  return current;
}

export function getTileConnections(tile: Pick<TileState, 'baseMask' | 'rotation' | 'pipe'>): number {
  if (tile.pipe === 'empty' || tile.pipe === 'firewall') return 0;
  return rotateMask(tile.baseMask, tile.rotation);
}

export function getRotationPeriod(pipe: PipeKind, baseMask?: number): 1 | 2 | 4 {
  if (pipe === 'empty' || pipe === 'firewall' || pipe === 'cross') return 1;
  if (pipe === 'straight') return 2;
  const mask = baseMask ?? defaultBaseMask(pipe);
  if (rotateMask(mask, 1) === mask) return 1;
  if (rotateMask(mask, 2) === mask) return 2;
  return 4;
}

export function isTileLocked(bp: TileBlueprint): boolean {
  if (typeof bp.locked === 'boolean') return bp.locked;
  return (
    bp.pipe === 'source' ||
    bp.pipe === 'sink' ||
    bp.pipe === 'firewall' ||
    bp.pipe === 'empty' ||
    bp.pipe === 'cross'
  );
}

export function isTileAligned(
  tile: Pick<TileState, 'pipe' | 'baseMask' | 'rotation' | 'solutionRotation' | 'locked'>,
): boolean {
  if (tile.locked) return true;
  const period = getRotationPeriod(tile.pipe, tile.baseMask);
  return tile.rotation % period === tile.solutionRotation % period;
}

export function minClockwiseTurns(
  tile: Pick<TileState, 'pipe' | 'baseMask' | 'rotation' | 'solutionRotation' | 'locked'>,
): number {
  if (tile.locked) return 0;
  const period = getRotationPeriod(tile.pipe, tile.baseMask);
  return (tile.solutionRotation - tile.rotation + 4) % period;
}

/**
 * Shortest turn count and direction when both clockwise (+1) and counter-clockwise (-1) rotations are supported.
 */
export function minBidirectionalTurn(
  tile: Pick<TileState, 'pipe' | 'baseMask' | 'rotation' | 'solutionRotation' | 'locked'>,
): {turns: number; direction: 'cw' | 'ccw'} {
  if (tile.locked) return {turns: 0, direction: 'cw'};
  const period = getRotationPeriod(tile.pipe, tile.baseMask);
  const cw = (tile.solutionRotation - tile.rotation + 4) % period;
  if (cw === 0) return {turns: 0, direction: 'cw'};
  if (period === 4 && cw === 3) return {turns: 1, direction: 'ccw'};
  return {turns: cw, direction: 'cw'};
}

/** Deterministic PRNG (Mulberry32). */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const NEIGHBORS: ReadonlyArray<{dr: number; dc: number; dir: number; opposite: number}> = [
  {dr: -1, dc: 0, dir: DIR_TOP, opposite: DIR_BOTTOM},
  {dr: 0, dc: 1, dir: DIR_RIGHT, opposite: DIR_LEFT},
  {dr: 1, dc: 0, dir: DIR_BOTTOM, opposite: DIR_TOP},
  {dr: 0, dc: -1, dir: DIR_LEFT, opposite: DIR_RIGHT},
];

interface FlowEdge {
  to: number;
  rev: number;
  cap: number;
}

/**
 * Exact vertex-disjoint 2-flow check:
 * Returns true iff there exists a simple (non-backtracking) path in the currently connected
 * network from some source to some sink that passes through checkpoint `checkpointIdx`.
 * This strictly rejects dead-end side spurs and single-articulation loops that merely touch a checkpoint.
 */
function isCheckpointOnSimpleSourceToSinkPath(
  adj: number[][],
  sourceIndices: number[],
  sinkIndices: number[],
  checkpointIdx: number,
  nodeCount: number,
): boolean {
  if (sourceIndices.length === 0 || sinkIndices.length === 0) return false;
  if (sourceIndices.includes(checkpointIdx) || sinkIndices.includes(checkpointIdx)) return true;

  // Vertex splitting: for each grid vertex v != checkpointIdx, v_in = 2*v, v_out = 2*v + 1.
  const srcFlowNode = 2 * nodeCount;
  const sourcePool = srcFlowNode + 1;
  const sinkPool = srcFlowNode + 2;
  const superSink = srcFlowNode + 3;
  const totalNodes = superSink + 1;

  const graph: FlowEdge[][] = Array.from({length: totalNodes}, () => []);
  const addEdge = (u: number, v: number, cap: number) => {
    const fwd: FlowEdge = {to: v, rev: graph[v].length, cap};
    const bwd: FlowEdge = {to: u, rev: graph[u].length, cap: 0};
    graph[u].push(fwd);
    graph[v].push(bwd);
  };

  for (let v = 0; v < nodeCount; v++) {
    if (v === checkpointIdx) continue;
    addEdge(2 * v, 2 * v + 1, 1);
  }

  for (const nb of adj[checkpointIdx]) {
    addEdge(srcFlowNode, 2 * nb, 1);
  }

  for (let u = 0; u < nodeCount; u++) {
    if (u === checkpointIdx) continue;
    for (const v of adj[u]) {
      if (v === checkpointIdx) continue;
      addEdge(2 * u + 1, 2 * v, 1);
    }
  }

  for (const s of sourceIndices) {
    addEdge(2 * s + 1, sourcePool, 1);
  }
  for (const t of sinkIndices) {
    addEdge(2 * t + 1, sinkPool, 1);
  }

  addEdge(sourcePool, superSink, 1);
  addEdge(sinkPool, superSink, 1);

  // Edmonds-Karp for up to 2 units of flow.
  let flow = 0;
  const parentNode = new Int32Array(totalNodes);
  const parentEdge = new Int32Array(totalNodes);

  while (flow < 2) {
    parentNode.fill(-1);
    parentNode[srcFlowNode] = srcFlowNode;
    const queue: number[] = [srcFlowNode];
    let head = 0;

    while (head < queue.length && parentNode[superSink] === -1) {
      const u = queue[head++];
      const edges = graph[u];
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        if (e.cap > 0 && parentNode[e.to] === -1) {
          parentNode[e.to] = u;
          parentEdge[e.to] = i;
          queue.push(e.to);
        }
      }
    }

    if (parentNode[superSink] === -1) break;

    let cur = superSink;
    while (cur !== srcFlowNode) {
      const p = parentNode[cur];
      const eIdx = parentEdge[cur];
      const e = graph[p][eIdx];
      e.cap -= 1;
      graph[cur][e.rev].cap += 1;
      cur = p;
    }
    flow += 1;
  }

  return flow === 2;
}

/**
 * Evaluate network flow from all sources using BFS, and verify every required checkpoint
 * (Cache / Gateway) lies on a real simple path from a source to a target server.
 */
export function evaluateBoard(tiles: TileState[][]): BoardEvaluation {
  const rows = tiles.length;
  const cols = rows > 0 ? tiles[0].length : 0;
  const nodeCount = rows * cols;
  const toIdx = (r: number, c: number) => r * cols + c;

  const poweredKeys = new Set<string>();
  const verifiedFeatureKeys = new Set<string>();
  const hopDistance = new Map<string, number>();
  const queue: Array<{row: number; col: number; dist: number}> = [];

  const adj: number[][] = Array.from({length: nodeCount}, () => []);
  const sourceIndices: number[] = [];
  const sinkIndices: number[] = [];

  let totalSinks = 0;
  let totalCaches = 0;
  let totalGateways = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tile = tiles[r][c];
      const idx = toIdx(r, c);
      const mask = getTileConnections(tile);

      if (tile.pipe === 'sink') totalSinks++;
      if (tile.feature === 'cache') totalCaches++;
      if (tile.feature === 'gateway') totalGateways++;
      if (tile.pipe === 'source') {
        const key = tileKey(r, c);
        poweredKeys.add(key);
        hopDistance.set(key, 0);
        sourceIndices.push(idx);
        queue.push({row: r, col: c, dist: 0});
      }

      if (mask !== 0) {
        for (const {dr, dc, dir, opposite} of NEIGHBORS) {
          if ((mask & dir) === 0) continue;
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
          const neighborMask = getTileConnections(tiles[nr][nc]);
          if ((neighborMask & opposite) !== 0) {
            adj[idx].push(toIdx(nr, nc));
          }
        }
      }
    }
  }

  let head = 0;
  let maxHop = 0;

  while (head < queue.length) {
    const current = queue[head++];
    const curIdx = toIdx(current.row, current.col);
    for (const nIdx of adj[curIdx]) {
      const nr = Math.floor(nIdx / cols);
      const nc = nIdx % cols;
      const nKey = tileKey(nr, nc);
      if (poweredKeys.has(nKey)) continue;
      const nextDist = current.dist + 1;
      poweredKeys.add(nKey);
      hopDistance.set(nKey, nextDist);
      if (nextDist > maxHop) maxHop = nextDist;
      queue.push({row: nr, col: nc, dist: nextDist});
    }
  }

  let connectedSinks = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tile = tiles[r][c];
      if (tile.pipe === 'sink' && poweredKeys.has(tileKey(r, c))) {
        connectedSinks++;
        sinkIndices.push(toIdx(r, c));
      }
    }
  }

  let connectedCaches = 0;
  let connectedGateways = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tile = tiles[r][c];
      if (!tile.feature) continue;
      const key = tileKey(r, c);
      if (!poweredKeys.has(key)) continue;

      const onRealPath = isCheckpointOnSimpleSourceToSinkPath(
        adj,
        sourceIndices,
        sinkIndices,
        toIdx(r, c),
        nodeCount,
      );
      if (!onRealPath) continue;

      verifiedFeatureKeys.add(key);
      if (tile.feature === 'cache') connectedCaches++;
      if (tile.feature === 'gateway') connectedGateways++;
    }
  }

  const totalRequired = totalCaches + totalGateways;
  const connectedRequired = connectedCaches + connectedGateways;
  const isSolved = totalSinks > 0 && connectedSinks === totalSinks && connectedRequired === totalRequired;

  return {
    poweredKeys,
    verifiedFeatureKeys,
    hopDistance,
    maxHop,
    connectedSinks,
    totalSinks,
    connectedRequired,
    totalRequired,
    connectedCaches,
    totalCaches,
    connectedGateways,
    totalGateways,
    isSolved,
  };
}

/**
 * Build solved board state from a LevelDefinition.
 */
export function buildSolvedTiles(level: LevelDefinition): TileState[][] {
  const tiles: TileState[][] = level.grid.map((row, r) =>
    row.map((bp, c) => {
      const baseMask = bp.baseMask ?? defaultBaseMask(bp.pipe);
      const locked = isTileLocked(bp);
      const rot = normalizeRotation(bp.solutionRotation);
      return {
        row: r,
        col: c,
        pipe: bp.pipe,
        baseMask,
        rotation: rot,
        visualDegrees: rot * 90,
        solutionRotation: rot,
        locked,
        feature: bp.feature,
        label: bp.label,
      };
    }),
  );

  // Mark which tiles lie on the powered network in the solved state.
  const solvedEval = evaluateBoard(tiles);
  for (let r = 0; r < tiles.length; r++) {
    for (let c = 0; c < tiles[r].length; c++) {
      tiles[r][c].onSolutionPath = solvedEval.poweredKeys.has(tileKey(r, c));
    }
  }
  return tiles;
}

/**
 * Verify that a LevelDefinition is 100% solvable in its solution state.
 */
export function verifyLevelSolvable(level: LevelDefinition): boolean {
  const solvedTiles = buildSolvedTiles(level);
  return evaluateBoard(solvedTiles).isSolved;
}

/**
 * Build a scrambled playable board guaranteed NOT to start already solved.
 */
export function createPlayableBoard(level: LevelDefinition): {
  tiles: TileState[][];
  optimalMoves: number;
} {
  const solved = buildSolvedTiles(level);
  const rng = createRng(level.scrambleSeed);

  const tiles: TileState[][] = solved.map(row => row.map(tile => ({...tile})));

  const pathRotatable: TileState[] = [];
  const otherRotatable: TileState[] = [];

  for (const row of tiles) {
    for (const tile of row) {
      if (tile.locked) continue;
      const period = getRotationPeriod(tile.pipe, tile.baseMask);
      if (period <= 1) continue;
      if (tile.onSolutionPath) pathRotatable.push(tile);
      else otherRotatable.push(tile);
    }
  }

  for (const tile of otherRotatable) {
    const period = getRotationPeriod(tile.pipe, tile.baseMask);
    const offset = Math.floor(rng() * period);
    const rot = normalizeRotation(tile.solutionRotation + offset);
    tile.rotation = rot;
    tile.visualDegrees = rot * 90;
  }

  let scrambledCount = 0;
  for (const tile of pathRotatable) {
    const period = getRotationPeriod(tile.pipe, tile.baseMask);
    const shouldScramble = rng() < 0.78;
    if (shouldScramble) {
      const offset = 1 + Math.floor(rng() * (period - 1));
      const rot = normalizeRotation(tile.solutionRotation + offset);
      tile.rotation = rot;
      tile.visualDegrees = rot * 90;
      scrambledCount++;
    }
  }

  let safety = 0;
  while (
    (scrambledCount < Math.min(3, pathRotatable.length) || evaluateBoard(tiles).isSolved) &&
    safety < 24
  ) {
    safety++;
    for (let i = 0; i < pathRotatable.length; i++) {
      const tile = pathRotatable[(i + safety) % pathRotatable.length];
      const period = getRotationPeriod(tile.pipe, tile.baseMask);
      if (period <= 1) continue;
      if (isTileAligned(tile)) {
        const offset = 1 + Math.floor(rng() * (period - 1));
        const rot = normalizeRotation(tile.solutionRotation + offset);
        tile.rotation = rot;
        tile.visualDegrees = rot * 90;
        scrambledCount++;
        if (!evaluateBoard(tiles).isSolved && scrambledCount >= Math.min(3, pathRotatable.length)) {
          break;
        }
      }
    }
  }

  if (evaluateBoard(tiles).isSolved && pathRotatable.length > 0) {
    const tile = pathRotatable[0];
    const rot = normalizeRotation(tile.solutionRotation + 1);
    tile.rotation = rot;
    tile.visualDegrees = rot * 90;
  }

  const optimalMoves = computeOptimalMoves(tiles);
  return {tiles, optimalMoves};
}

/**
 * Compute exact minimum bidirectional rotation steps to restore the reference solution.
 */
export function computeOptimalMoves(tiles: TileState[][]): number {
  let total = 0;
  for (const row of tiles) {
    for (const tile of row) {
      if (tile.locked || !tile.onSolutionPath) continue;
      total += minBidirectionalTurn(tile).turns;
    }
  }
  return Math.max(1, total);
}

/**
 * Rotate a tile clockwise (delta = 1) or counter-clockwise (delta = -1).
 */
export function rotateTileAt(
  tiles: TileState[][],
  row: number,
  col: number,
  delta: 1 | -1 = 1,
): TileState[][] {
  const target = tiles[row]?.[col];
  if (!target || target.locked) return tiles;
  return tiles.map((rTiles, r) =>
    r !== row
      ? rTiles
      : rTiles.map((tile, c) => {
          if (c !== col) return tile;
          const nextRot = normalizeRotation(tile.rotation + delta);
          return {
            ...tile,
            rotation: nextRot,
            visualDegrees: tile.visualDegrees + delta * 90,
          };
        }),
  );
}

/**
 * Compute star rating (1..3) based on moves vs optimal bidirectional moves and hint usage.
 */
export function calculateStars(moves: number, optimalMoves: number, hintsUsed: number): 1 | 2 | 3 {
  const effectiveMoves = moves + hintsUsed * 2;
  const threeStarLimit = optimalMoves + Math.max(3, Math.ceil(optimalMoves * 0.25));
  const twoStarLimit = Math.ceil(optimalMoves * 1.65) + 5;
  if (effectiveMoves <= threeStarLimit && hintsUsed <= 1) return 3;
  if (effectiveMoves <= twoStarLimit) return 2;
  return 1;
}

/**
 * Find the best next tile to hint to the player, using shortest bidirectional turn advice.
 */
export function findNextHint(tiles: TileState[][], evaluation: BoardEvaluation): HintSuggestion | null {
  const rows = tiles.length;
  const cols = rows > 0 ? tiles[0].length : 0;

  let best: {
    row: number;
    col: number;
    turns: number;
    direction: 'cw' | 'ccw';
    score: number;
    tile: TileState;
  } | null = null;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tile = tiles[r][c];
      if (tile.locked || !tile.onSolutionPath || isTileAligned(tile)) continue;
      const {turns, direction} = minBidirectionalTurn(tile);
      if (turns === 0) continue;

      const key = tileKey(r, c);
      const isPowered = evaluation.poweredKeys.has(key);
      let adjacentPowered = false;
      for (const {dr, dc} of NEIGHBORS) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && evaluation.poweredKeys.has(tileKey(nr, nc))) {
          adjacentPowered = true;
          break;
        }
      }

      let score = 0;
      if (isPowered) score += 100;
      else if (adjacentPowered) score += 60;
      if (tile.feature === 'cache' || tile.feature === 'gateway') score += 20;
      score -= (r + c) * 0.1;

      if (!best || score > best.score) {
        best = {row: r, col: c, turns, direction, score, tile};
      }
    }
  }

  if (!best) return null;
  const roleName =
    best.tile.feature === 'cache'
      ? '缓存节点'
      : best.tile.feature === 'gateway'
        ? '加密网关'
        : '该管道节点';
  const turnDesc =
    best.direction === 'ccw'
      ? '逆时针旋转 1 次（右键或 Shift+空格）'
      : `顺时针旋转 ${best.turns} 次`;
  return {
    row: best.row,
    col: best.col,
    turnsNeeded: best.turns,
    direction: best.direction,
    reason: `第 ${best.row + 1} 行第 ${best.col + 1} 列的${roleName}${turnDesc}即可对齐主干链路`,
  };
}

function maskToPipeAndRotation(mask: number): {pipe: PipeKind; rotation: Rotation} {
  const candidates: PipeKind[] = ['straight', 'elbow', 'tee', 'cross'];
  for (const pipe of candidates) {
    const base = defaultBaseMask(pipe);
    for (let rot = 0; rot < 4; rot++) {
      if (rotateMask(base, rot) === mask) {
        return {pipe, rotation: rot as Rotation};
      }
    }
  }
  return {pipe: 'cross', rotation: 0};
}

function singleDirToRotation(dir: number): Rotation {
  if (dir === DIR_RIGHT) return 0;
  if (dir === DIR_BOTTOM) return 1;
  if (dir === DIR_LEFT) return 2;
  return 3;
}

function defaultTimedLimit(size: EndlessSize): number {
  return size === 4 ? 60 : size === 5 ? 95 : 135;
}

function parseFallbackToken(raw: string): TileBlueprint {
  const token = raw.trim();
  if (token === '.') return {pipe: 'empty', solutionRotation: 0, locked: true};
  if (token === '#') return {pipe: 'firewall', solutionRotation: 0, locked: true};
  if (token.startsWith('S:') || token.startsWith('D:')) {
    const [kindChar, dirChar, label] = token.split(':');
    const pipe: PipeKind = kindChar === 'S' ? 'source' : 'sink';
    const rot: Rotation = dirChar === 'R' ? 0 : dirChar === 'B' ? 1 : dirChar === 'L' ? 2 : 3;
    return {pipe, solutionRotation: rot, locked: true, label: label || (pipe === 'source' ? 'SRC' : 'SRV')};
  }
  let dirsPart = token;
  let feature: NodeFeature | undefined;
  if (token.includes('+')) {
    const [d, feat] = token.split('+');
    dirsPart = d;
    if (feat === 'C') feature = 'cache';
    else if (feat === 'G') feature = 'gateway';
  }
  let mask = 0;
  if (dirsPart.includes('T')) mask |= DIR_TOP;
  if (dirsPart.includes('R')) mask |= DIR_RIGHT;
  if (dirsPart.includes('B')) mask |= DIR_BOTTOM;
  if (dirsPart.includes('L')) mask |= DIR_LEFT;
  const {pipe, rotation} = maskToPipeAndRotation(mask);
  return {pipe, solutionRotation: rotation, feature, locked: pipe === 'cross'};
}

/**
 * Verified size-matched fallback grids so procedural generation NEVER downgrades
 * grid size, target count, required checkpoints, mode, or time limit.
 */
function buildVerifiedFallbackGrid(size: EndlessSize): TileBlueprint[][] {
  if (size === 4) {
    return [
      ['S:R:SRC', 'LR', 'BL+C', '#'],
      ['RB', '#', 'TB', 'BL'],
      ['TB', 'RB', 'TR', 'D:L:SRV'],
      ['TR', 'TL', 'LR', 'TL'],
    ].map(r => r.map(parseFallbackToken));
  }
  if (size === 5) {
    return [
      ['RB', 'BL', 'RB', 'LR+C', 'D:L:SRV-1'],
      ['TB', '#', 'TB', '#', 'BL'],
      ['S:R:SRC', 'LR+G', 'TBL', 'LR', 'TL'],
      ['TR', '#', 'TB', 'RB', 'BL'],
      ['.', 'LR', 'TR', 'LR', 'D:L:SRV-2'],
    ].map(r => r.map(parseFallbackToken));
  }
  return [
    ['RB', 'BL', 'RB', 'LR', 'BL+C', '#'],
    ['TB', '#', 'TB+G', '#', 'TR', 'D:L:SRV-1'],
    ['S:R:SRC', 'LR', 'TBL', 'LR', '#', 'D:B:SRV-2'],
    ['#', 'RB', 'TB', 'BL', 'RB', 'TB'],
    ['TR', 'TL', 'TR', 'LR', 'LR', 'TL'],
    ['.', 'LR', 'TRL', 'LR', 'TL', '.'],
  ].map(r => r.map(parseFallbackToken));
}

/**
 * Generate a 100% solvable procedural topology level (for Endless & Daily modes).
 * Strategy: build a guaranteed spanning tree from source to 1–2 sinks first on the full grid,
 * derive exact tile types from tree edges (guaranteeing every checkpoint lies on a true simple
 * source-to-sink path), place firewalls & decorative pipes ONLY outside the solution tree,
 * and provide verified size-matched fallbacks so specs never degrade.
 */
export function generateProceduralLevel(options: {
  size: EndlessSize;
  seed: number;
  mode: 'endless' | 'daily';
  labelText?: string;
  timed?: boolean;
}): LevelDefinition {
  const {size, seed, mode, labelText, timed = false} = options;
  const targetSinkCount = size === 4 ? 1 : 2;
  const timeLimitSec = timed ? defaultTimedLimit(size) : undefined;
  const desiredFirewalls = size === 4 ? 2 : size === 5 ? 4 : 6;

  for (let attempt = 0; attempt < 64; attempt++) {
    const rng = createRng((seed + attempt * 7919) >>> 0);

    const srcRow = Math.floor(rng() * size);
    const srcCol = 0;

    const sinkCandidates: Array<{r: number; c: number}> = [];
    for (let r = 0; r < size; r++) {
      sinkCandidates.push({r, c: size - 1});
    }
    for (let c = Math.max(2, size - 2); c < size - 1; c++) {
      sinkCandidates.push({r: 0, c});
      sinkCandidates.push({r: size - 1, c});
    }

    const sinks: Array<{r: number; c: number}> = [];
    const pool = [...sinkCandidates];
    while (sinks.length < targetSinkCount && pool.length > 0) {
      const idx = Math.floor(rng() * pool.length);
      const pick = pool.splice(idx, 1)[0];
      const tooClose = sinks.some(s => Math.abs(s.r - pick.r) + Math.abs(s.c - pick.c) < 2);
      if (!tooClose && !(pick.r === srcRow && pick.c === srcCol)) {
        sinks.push(pick);
      }
    }
    if (sinks.length < targetSinkCount) continue;

    // Carve a randomized spanning tree on the unobstructed grid first so sinks are ALWAYS reachable.
    const visited = Array.from({length: size}, () => Array(size).fill(false));
    const treeMasks = Array.from({length: size}, () => Array(size).fill(0));
    const parentMap = new Map<string, {r: number; c: number; dirFromParent: number; dirToParent: number}>();

    const stack: Array<{r: number; c: number}> = [{r: srcRow, c: srcCol}];
    visited[srcRow][srcCol] = true;

    while (stack.length > 0) {
      const cur = stack[stack.length - 1];
      const dirs = [...NEIGHBORS];
      for (let i = dirs.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [dirs[i], dirs[j]] = [dirs[j], dirs[i]];
      }
      let moved = false;
      for (const n of dirs) {
        const nr = cur.r + n.dr;
        const nc = cur.c + n.dc;
        if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
        if (visited[nr][nc]) continue;
        visited[nr][nc] = true;
        parentMap.set(tileKey(nr, nc), {
          r: cur.r,
          c: cur.c,
          dirFromParent: n.dir,
          dirToParent: n.opposite,
        });
        stack.push({r: nr, c: nc});
        moved = true;
        break;
      }
      if (!moved) stack.pop();
    }

    if (!sinks.every(s => visited[s.r][s.c])) continue;

    // Extract minimal Steiner subtree connecting source to all sinks.
    const usedInSubtree = new Set<string>([tileKey(srcRow, srcCol)]);
    for (const sink of sinks) {
      let curR = sink.r;
      let curC = sink.c;
      while (!(curR === srcRow && curC === srcCol)) {
        const k = tileKey(curR, curC);
        const p = parentMap.get(k);
        if (!p) break;
        usedInSubtree.add(k);
        usedInSubtree.add(tileKey(p.r, p.c));
        treeMasks[p.r][p.c] |= p.dirFromParent;
        treeMasks[curR][curC] |= p.dirToParent;
        curR = p.r;
        curC = p.c;
      }
    }

    const bitCount = (m: number) =>
      ((m & 1) ? 1 : 0) + ((m & 2) ? 1 : 0) + ((m & 4) ? 1 : 0) + ((m & 8) ? 1 : 0);
    if (bitCount(treeMasks[srcRow][srcCol]) !== 1) continue;
    if (sinks.some(s => bitCount(treeMasks[s.r][s.c]) !== 1)) continue;
    if (usedInSubtree.size < size + 2) continue;

    // Every interior node of the minimal Steiner tree lies on a simple path from source to some sink.
    const interiorNodes: Array<{r: number; c: number}> = [];
    for (const k of usedInSubtree) {
      const [rs, cs] = k.split(',');
      const r = Number(rs);
      const c = Number(cs);
      if (r === srcRow && c === srcCol) continue;
      if (sinks.some(s => s.r === r && s.c === c)) continue;
      interiorNodes.push({r, c});
    }
    if (interiorNodes.length < (size >= 5 ? 2 : 1)) continue;

    for (let i = interiorNodes.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [interiorNodes[i], interiorNodes[j]] = [interiorNodes[j], interiorNodes[i]];
    }
    const featureMap = new Map<string, NodeFeature>();
    featureMap.set(tileKey(interiorNodes[0].r, interiorNodes[0].c), 'cache');
    if (size >= 5) {
      featureMap.set(tileKey(interiorNodes[1].r, interiorNodes[1].c), 'gateway');
    }

    // Place firewalls on unused cells (guaranteed never to block the solution tree).
    const unusedCells: Array<{r: number; c: number}> = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!usedInSubtree.has(tileKey(r, c))) {
          unusedCells.push({r, c});
        }
      }
    }
    for (let i = unusedCells.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [unusedCells[i], unusedCells[j]] = [unusedCells[j], unusedCells[i]];
    }
    const firewallSet = new Set<string>();
    for (let i = 0; i < Math.min(desiredFirewalls, unusedCells.length); i++) {
      firewallSet.add(tileKey(unusedCells[i].r, unusedCells[i].c));
    }

    const decorPipes: PipeKind[] = ['straight', 'elbow', 'elbow', 'tee'];
    const grid: TileBlueprint[][] = Array.from({length: size}, (_, r) =>
      Array.from({length: size}, (_, c): TileBlueprint => {
        if (r === srcRow && c === srcCol) {
          return {
            pipe: 'source',
            solutionRotation: singleDirToRotation(treeMasks[r][c]),
            locked: true,
            label: 'SRC',
          };
        }
        const sinkIdx = sinks.findIndex(s => s.r === r && s.c === c);
        if (sinkIdx !== -1) {
          return {
            pipe: 'sink',
            solutionRotation: singleDirToRotation(treeMasks[r][c]),
            locked: true,
            label: targetSinkCount > 1 ? `SRV-${sinkIdx + 1}` : 'SRV',
          };
        }
        const key = tileKey(r, c);
        if (usedInSubtree.has(key)) {
          const {pipe, rotation} = maskToPipeAndRotation(treeMasks[r][c]);
          const feature = featureMap.get(key);
          return {
            pipe,
            solutionRotation: rotation,
            feature,
            locked: pipe === 'cross',
          };
        }
        if (firewallSet.has(key)) {
          return {pipe: 'firewall', solutionRotation: 0, locked: true};
        }
        if (rng() < 0.14) {
          return {pipe: 'empty', solutionRotation: 0, locked: true};
        }
        const decor = decorPipes[Math.floor(rng() * decorPipes.length)];
        return {
          pipe: decor,
          solutionRotation: Math.floor(rng() * 4) as Rotation,
        };
      }),
    );

    const tags = [`${size}×${size}`, '100% 可解'];
    if (targetSinkCount > 1) tags.push('双终点分流');
    tags.push('必经缓存');
    if (size >= 5) tags.push('加密网关');
    if (timeLimitSec) tags.push(`限时 ${timeLimitSec}s`);

    const level: LevelDefinition = {
      id: mode === 'daily' ? `daily-${labelText ?? seed}` : `endless-${size}-${seed}`,
      index: mode === 'daily' ? 99 : 100,
      title: mode === 'daily' ? `每日拓扑 · ${labelText ?? ''}`.trim() : `无尽拓扑 #${seed % 10000}`,
      subtitle:
        mode === 'daily'
          ? '每日固定随机种子，串联全部服务器与必经网关即可打卡'
          : '先生成必达解路径再填充干扰管网，保证 100% 有解',
      difficulty: size === 4 ? '入门' : size === 5 ? '进阶' : '大师',
      size,
      timeLimitSec,
      scrambleSeed: (seed ^ 0x9e3779b9) >>> 0,
      tags,
      grid,
    };

    if (verifyLevelSolvable(level)) {
      return level;
    }
  }

  // Size-matched verified fallback: preserves exact size, mode, target count, checkpoints, and time limit.
  const fallbackTags = [`${size}×${size}`, '100% 可解'];
  if (targetSinkCount > 1) fallbackTags.push('双终点分流');
  fallbackTags.push('必经缓存');
  if (size >= 5) fallbackTags.push('加密网关');
  if (timeLimitSec) fallbackTags.push(`限时 ${timeLimitSec}s`);

  return {
    id: mode === 'daily' ? `daily-${labelText ?? seed}` : `endless-${size}-${seed}`,
    index: mode === 'daily' ? 99 : 100,
    title: mode === 'daily' ? `每日拓扑 · ${labelText ?? ''}`.trim() : `无尽拓扑 #${seed % 10000}`,
    subtitle:
      mode === 'daily'
        ? '每日固定随机种子，串联全部服务器与必经网关即可打卡'
        : '保证可解的完整规模路由拓扑',
    difficulty: size === 4 ? '入门' : size === 5 ? '进阶' : '大师',
    size,
    timeLimitSec,
    scrambleSeed: ((seed ^ 0x9e3779b9) + 1337) >>> 0,
    tags: fallbackTags,
    grid: buildVerifiedFallbackGrid(size),
  };
}
