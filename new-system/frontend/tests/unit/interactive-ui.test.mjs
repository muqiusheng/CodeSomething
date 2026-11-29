import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lessons } from '../../src/features/learning/interactive/catalog.ts';
import { placementRecommendation } from '../../src/features/learning/interactive/placement-recommendation.ts';
import { selectSlot, setSlot } from '../../src/features/learning/interactive/steps/fill-slots.ts';
import { tokenize } from '../../src/features/learning/interactive/steps/syntax.ts';

test('syntax distinguishes Java and SQL comments from delimiters inside strings', () => {
  const java = 'return "http://example.test"; // <user text>';
  assert.deepEqual(
    tokenize(java, 'java').filter((token) => token.kind !== 'plain'),
    [
      { text: 'return', kind: 'keyword' },
      { text: '"http://example.test"', kind: 'literal' },
      { text: '// <user text>', kind: 'comment' },
    ],
  );
  const sql = "SELECT 'it''s -- text', 1 -- actual comment";
  assert.deepEqual(
    tokenize(sql, 'sql')
      .filter((token) => token.kind !== 'plain')
      .map((token) => token.kind),
    ['keyword', 'literal', 'literal', 'comment'],
  );
  assert.equal(
    tokenize(sql, 'sql')
      .map((token) => token.text)
      .join(''),
    sql,
  );
});

test('HTTP and JSON recognize methods, numeric values, and booleans while preserving text', () => {
  assert.deepEqual(
    tokenize('GET /tasks HTTP/1.1', 'http')
      .filter((token) => token.kind === 'keyword')
      .map((token) => token.text),
    ['GET', 'HTTP'],
  );
  const json = '{"completed":false,"id":42}';
  const tokens = tokenize(json, 'json');
  assert.equal(tokens.map((token) => token.text).join(''), json);
  assert.ok(tokens.some((token) => token.text === 'false' && token.kind === 'literal'));
  assert.ok(tokens.some((token) => token.text === '42' && token.kind === 'literal'));
});

test('switching to a filled slot preserves it until explicitly cleared or replaced', () => {
  assert.deepEqual(selectSlot(0, 1, 'equals'), { active: 0, clear: false });
  assert.deepEqual(selectSlot(0, 0, 'equals'), { active: 0, clear: true });
  assert.deepEqual(setSlot(['equals', ''], 2, 0, 'status'), { values: ['status', ''], active: 1 });
  assert.deepEqual(setSlot(['status', ''], 2, 1, 'status'), { values: ['status', 'status'], active: 1 });
});

test('recommendation preview follows the CRUD, mode and access rules', () => {
  const input = { goal: 'crud', results: [true, true, false], background: { http: 'seen' }, mode: 'guided' };
  const state = { unlocks: {}, progress: {} };
  assert.equal(placementRecommendation(input, state).lesson.id, lessons[0].id);
  assert.equal(placementRecommendation({ ...input, mode: 'open' }, state).lesson.id, lessons[3].id);
  assert.equal(placementRecommendation(input, { ...state, unlocks: { http: 'skip_quiz' } }).module.id, 'sql');
  assert.equal(
    placementRecommendation({ ...input, background: { http: 'new' }, mode: 'open' }, state).module.id,
    'http',
  );
  assert.equal(
    placementRecommendation({ ...input, results: [true, false, true], mode: 'open' }, state).module.id,
    'http',
  );
});

test('recommendation skips completed HTTP lessons and falls back to SQL after all three', () => {
  const input = {
    goal: 'endpoint',
    results: [true, true, true],
    background: { http: 'used' },
    mode: 'guided',
  };
  const progress = { [lessons[0].id]: { completed: true } };
  assert.equal(placementRecommendation(input, { unlocks: {}, progress }).lesson.id, lessons[1].id);
  const completed = Object.fromEntries(lessons.slice(0, 3).map((lesson) => [lesson.id, { completed: true }]));
  assert.equal(
    placementRecommendation(input, { unlocks: { http: 'completed' }, progress: completed }).lesson.id,
    lessons[3].id,
  );
});
