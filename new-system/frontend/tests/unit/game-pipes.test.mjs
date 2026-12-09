import assert from 'node:assert/strict';
import test from 'node:test';
import {CAMPAIGN_LEVELS} from '../../src/features/games/pipes/levels.ts';
import {
  buildSolvedTiles,
  calculateStars,
  computeOptimalMoves,
  createPlayableBoard,
  evaluateBoard,
  findNextHint,
  generateProceduralLevel,
  hashString,
  minBidirectionalTurn,
  rotateTileAt,
  tileKey,
  verifyLevelSolvable,
} from '../../src/features/games/pipes/engine.ts';

test('all 10 campaign levels are 100% solvable, start scrambled, and solve via bidirectional hints', () => {
  assert.equal(CAMPAIGN_LEVELS.length, 10);

  for (const level of CAMPAIGN_LEVELS) {
    assert.equal(level.grid.length, level.size, `${level.id}: row count matches size`);
    for (const row of level.grid) {
      assert.equal(row.length, level.size, `${level.id}: col count matches size`);
    }

    assert.equal(
      verifyLevelSolvable(level),
      true,
      `${level.id}: solved state must connect all targets and checkpoints on real source-to-sink paths`,
    );
    const solvedEval = evaluateBoard(buildSolvedTiles(level));
    assert.ok(solvedEval.totalSinks >= 1, `${level.id}: has at least one sink`);
    assert.equal(solvedEval.connectedSinks, solvedEval.totalSinks, `${level.id}: all sinks powered`);
    assert.equal(
      solvedEval.connectedRequired,
      solvedEval.totalRequired,
      `${level.id}: all cache/gateway checkpoints verified on simple paths`,
    );

    const playable = createPlayableBoard(level);
    assert.ok(playable.optimalMoves >= 1, `${level.id}: optimalMoves >= 1`);
    let board = playable.tiles;
    let state = evaluateBoard(board);
    assert.equal(state.isSolved, false, `${level.id}: initial board must start unsolved`);

    let steps = 0;
    while (!state.isSolved && steps < 120) {
      const hint = findNextHint(board, state);
      assert.ok(hint, `${level.id}: hint must exist while unsolved`);
      const delta = hint.direction === 'ccw' ? -1 : 1;
      board = rotateTileAt(board, hint.row, hint.col, delta);
      state = evaluateBoard(board);
      steps++;
    }
    assert.equal(state.isSolved, true, `${level.id}: following hints must solve the level`);
    assert.ok(
      steps <= playable.optimalMoves,
      `${level.id}: hint steps (${steps}) must not exceed optimalMoves (${playable.optimalMoves})`,
    );
  }
});

test('checkpoints powered only via dead-end side spurs or bypassed loops cannot win', () => {
  // Synthetic 3x3 board:
  // (0,0) SRC -> (0,1) TEE(R,B,L) -> (0,2) SRV
  //                  |
  //               (1,1) TB+C (dead-end spur, NOT leading to any sink!)
  const spurLevel = {
    id: 'test-spur',
    index: 0,
    title: 'Spur Test',
    subtitle: '',
    difficulty: '入门',
    size: 3,
    scrambleSeed: 1,
    tags: [],
    grid: [
      [
        {pipe: 'source', solutionRotation: 0, locked: true},
        {pipe: 'tee', solutionRotation: 2}, // R + B + L
        {pipe: 'sink', solutionRotation: 2, locked: true},
      ],
      [
        {pipe: 'empty', solutionRotation: 0, locked: true},
        {pipe: 'straight', solutionRotation: 1, feature: 'cache'}, // powered dead-end spur!
        {pipe: 'empty', solutionRotation: 0, locked: true},
      ],
      [
        {pipe: 'empty', solutionRotation: 0, locked: true},
        {pipe: 'empty', solutionRotation: 0, locked: true},
        {pipe: 'empty', solutionRotation: 0, locked: true},
      ],
    ],
  };

  const spurTiles = buildSolvedTiles(spurLevel);
  const spurEval = evaluateBoard(spurTiles);
  assert.equal(spurEval.connectedSinks, 1, 'sink is powered');
  assert.equal(spurEval.poweredKeys.has(tileKey(1, 1)), true, 'cache tile receives power on spur');
  assert.equal(
    spurEval.verifiedFeatureKeys.has(tileKey(1, 1)),
    false,
    'dead-end spur cache must NOT be verified',
  );
  assert.equal(spurEval.isSolved, false, 'board must NOT be solved when cache is on a dead-end spur');

  // Regression on L06, L09, L10: disconnecting the downstream leg turns a checkpoint into a side spur
  // while targets remain powered via alternate branches -> MUST NOT win.
  const l06 = CAMPAIGN_LEVELS.find(l => l.id === 'l06-crossbar');
  const l06Tiles = rotateTileAt(buildSolvedTiles(l06), 4, 3, 1); // breaks Cache-2 downstream to CORE
  const l06Eval = evaluateBoard(l06Tiles);
  assert.equal(l06Eval.connectedSinks, l06Eval.totalSinks, 'L06 sinks still powered via other legs');
  assert.equal(l06Eval.poweredKeys.has(tileKey(4, 2)), true, 'L06 Cache-2 still powered as spur');
  assert.equal(l06Eval.isSolved, false, 'L06 must NOT win when Cache-2 is only a dead-end spur');

  const l09 = CAMPAIGN_LEVELS.find(l => l.id === 'l09-zerotrust');
  const l09Tiles = rotateTileAt(buildSolvedTiles(l09), 5, 1, 1); // breaks Cache-1 downstream to AUDIT
  const l09Eval = evaluateBoard(l09Tiles);
  assert.equal(l09Eval.connectedSinks, l09Eval.totalSinks, 'L09 sinks still powered');
  assert.equal(l09Eval.poweredKeys.has(tileKey(3, 1)), true, 'L09 Cache-1 still powered as spur');
  assert.equal(l09Eval.isSolved, false, 'L09 must NOT win when Cache-1 is only a dead-end spur');

  const l10 = CAMPAIGN_LEVELS.find(l => l.id === 'l10-backbone');
  const l10Tiles = rotateTileAt(buildSolvedTiles(l10), 3, 4, 1); // breaks Gateway-2 downstream to API
  const l10Eval = evaluateBoard(l10Tiles);
  assert.equal(l10Eval.connectedSinks, l10Eval.totalSinks, 'L10 sinks still powered');
  assert.equal(l10Eval.poweredKeys.has(tileKey(3, 3)), true, 'L10 Gateway-2 still powered as spur');
  assert.equal(l10Eval.isSolved, false, 'L10 must NOT win when Gateway-2 is only a dead-end spur');
});

test('procedural generator never downgrades size/targets/checkpoints/timer on regression seeds and stress batch', () => {
  // Explicit Codex regression seeds:
  const endless5 = generateProceduralLevel({size: 5, seed: 100, mode: 'endless', timed: true});
  assert.equal(endless5.size, 5);
  assert.equal(endless5.grid.length, 5);
  assert.equal(endless5.timeLimitSec, 95);
  const eval5 = evaluateBoard(buildSolvedTiles(endless5));
  assert.equal(eval5.isSolved, true);
  assert.equal(eval5.totalSinks, 2);
  assert.ok(eval5.totalCaches >= 1 && eval5.totalGateways >= 1);
  assert.equal(evaluateBoard(createPlayableBoard(endless5).tiles).isSolved, false);

  const endless6 = generateProceduralLevel({size: 6, seed: 2730, mode: 'endless', timed: true});
  assert.equal(endless6.size, 6);
  assert.equal(endless6.grid.length, 6);
  assert.equal(endless6.timeLimitSec, 135);
  const eval6 = evaluateBoard(buildSolvedTiles(endless6));
  assert.equal(eval6.isSolved, true);
  assert.equal(eval6.totalSinks, 2);
  assert.ok(eval6.totalCaches >= 1 && eval6.totalGateways >= 1);
  assert.equal(evaluateBoard(createPlayableBoard(endless6).tiles).isSolved, false);

  const daily2027Seed = hashString('cs-game-pipes-daily-2027-04-10');
  const daily2027 = generateProceduralLevel({
    size: 5,
    seed: daily2027Seed,
    mode: 'daily',
    labelText: '2027-04-10',
    timed: false,
  });
  assert.equal(daily2027.size, 5);
  assert.equal(daily2027.id, 'daily-2027-04-10');
  assert.equal(daily2027.timeLimitSec, undefined);
  const evalDaily = evaluateBoard(buildSolvedTiles(daily2027));
  assert.equal(evalDaily.isSolved, true);
  assert.equal(evalDaily.totalSinks, 2);
  assert.ok(evalDaily.totalCaches >= 1 && evalDaily.totalGateways >= 1);
  assert.equal(evaluateBoard(createPlayableBoard(daily2027).tiles).isSolved, false);

  // Stress batch: 300 seeds across 4x4, 5x5, 6x6 must preserve specs & solvability.
  const sizes = [4, 5, 6];
  for (const size of sizes) {
    const expectedSinks = size === 4 ? 1 : 2;
    for (let i = 0; i < 100; i++) {
      const level = generateProceduralLevel({
        size,
        seed: 500 + size * 10000 + i * 13,
        mode: 'endless',
        timed: i % 2 === 0,
      });
      assert.equal(level.size, size);
      assert.equal(level.grid.length, size);
      if (i % 2 === 0) assert.ok(typeof level.timeLimitSec === 'number' && level.timeLimitSec > 0);
      const ev = evaluateBoard(buildSolvedTiles(level));
      assert.equal(ev.isSolved, true, `endless ${size}x${size} #${i} solvable`);
      assert.equal(ev.totalSinks, expectedSinks, `endless ${size}x${size} #${i} preserves sink count`);
      assert.ok(ev.totalCaches >= 1, `endless ${size}x${size} #${i} has cache`);
      if (size >= 5) assert.ok(ev.totalGateways >= 1, `endless ${size}x${size} #${i} has gateway`);
      const playable = createPlayableBoard(level);
      assert.equal(evaluateBoard(playable.tiles).isSolved, false, `endless ${size}x${size} #${i} starts unsolved`);
    }
  }
});

test('bidirectional optimal moves and star rating behave accurately', () => {
  // An elbow rotated 1 step clockwise past its solution (needs 3 cw or 1 ccw) should count as 1 move.
  const singleTurn = minBidirectionalTurn({
    pipe: 'elbow',
    baseMask: 3,
    rotation: 1,
    solutionRotation: 0,
    locked: false,
  });
  assert.deepEqual(singleTurn, {turns: 1, direction: 'ccw'});

  // Locked tile never contributes to optimal moves.
  const lockedTurn = minBidirectionalTurn({
    pipe: 'firewall',
    baseMask: 0,
    rotation: 0,
    solutionRotation: 0,
    locked: true,
  });
  assert.deepEqual(lockedTurn, {turns: 0, direction: 'cw'});

  const sampleTiles = buildSolvedTiles(CAMPAIGN_LEVELS[0]);
  const rotatedOnce = rotateTileAt(sampleTiles, 0, 2, 1); // elbow turned +1 cw => 1 ccw back
  assert.equal(computeOptimalMoves(rotatedOnce), 1);

  assert.equal(calculateStars(10, 10, 0), 3);
  assert.equal(calculateStars(11, 10, 1), 3);
  assert.equal(calculateStars(16, 10, 0), 2);
  assert.equal(calculateStars(35, 10, 3), 1);
});
