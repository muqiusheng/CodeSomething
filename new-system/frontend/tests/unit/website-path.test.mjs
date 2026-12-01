import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoTasks, runDemo } from '../../src/features/projects/website-demo.ts';
import {
  matchEntryIdForHref,
  resolvePathStart,
  websiteCapabilities,
  websiteResume,
} from '../../src/features/projects/website-progress.ts';

const progress = (...stages) => ({
  completions: stages.map(stageId => ({ stageId, completedAt: '2026-11-28T05:00:00Z' })),
  completedCount: stages.length,
});
const empty = {
  'http-json-basics': progress(), 'sql-foundations': progress(), 'boot-foundations': progress(),
  'task-manager': progress(), collaboration: progress(),
};

test('demo transitions keep the request, Java branch, SQL and rows in sync', () => {
  const list = runDemo(demoTasks, { type: 'list' });
  assert.deepEqual([list.method, list.path, list.status, list.highlighted], ['GET', '/api/tasks', 200, [1, 2]]);
  const create = runDemo(list.rows, { type: 'add', title: '  Java「练习」  ' });
  assert.deepEqual(create.body, { title: 'Java「练习」', completed: false });
  assert.equal(create.status, 201);
  assert.match(create.sql, /INSERT/);
  assert.equal(create.rows[2].title, 'Java「练习」');
  const toggle = runDemo(create.rows, { type: 'toggle', id: 3 });
  assert.deepEqual(toggle.highlighted, [3]);
  assert.equal(toggle.body.completed, true);
  assert.equal(runDemo(toggle.rows, { type: 'toggle', id: 3 }).rows[2].completed, false);
  const missing = runDemo(toggle.rows, { type: 'missing' });
  assert.equal(missing.status, 404);
  assert.equal(missing.path, '/api/tasks/99');
  assert.equal(missing.rows, toggle.rows);
  assert.deepEqual(missing.highlighted, []);
  assert.match(missing.java[missing.line], /notFound/);
  assert.equal(runDemo([{ id: 98 }], { type: 'add', title: '保留演示用编号' }).rows[1].id, 100);
});

test('capabilities require relevant saved evidence and preserve loading and failure states', () => {
  const states = (...args) => websiteCapabilities(...args).map(item => item.state);
  assert.deepEqual(states(empty, []), Array(6).fill('待解锁'));
  assert.equal(states({}, null)[0], '读取中');
  assert.equal(states({}, null, undefined, new Set(['http-json-basics']))[0], '暂不可读');
  const courses = {
    ...empty,
    'http-json-basics': { ...progress('fix-response'), passedPractices: ['workspace-http-text'] },
    'sql-foundations': progress('sql-write'),
    'boot-foundations': progress('boot-start', 'boot-http', 'boot-layers', 'boot-jdbc'),
    'task-manager': progress('a-read', 'a-create', 'a-update-delete'),
  };
  assert.deepEqual(states(courses, [{ state: 'evidence-ready' }]), ['已点亮', '已点亮', '已点亮', '已点亮', '进行中', '已点亮']);
  assert.equal(states({ ...empty, 'sql-foundations': progress('sql-write') }, [])[2], '进行中');
  assert.match(websiteCapabilities(courses, [])[4].detail, /接口已通过/);
  assert.equal(states({ ...empty, collaboration: progress('b-login', 'b-roles') }, null)[5], '已点亮');
});

test('resume uses saved positions, existing portfolio routes and real completion fallback', () => {
  assert.equal(websiteResume({ session: null, progress: progress() }, undefined, [], undefined, empty), undefined);
  const session = { courseId: 'boot-foundations', courseVersion: '1.0.0', stageId: 'boot-start', step: 'report', updatedAt: '2026-11-28T05:00:00Z' };
  assert.equal(decodeURIComponent(websiteResume({ session, progress: progress() }, undefined, [], undefined).href), '/learn/boot-foundations/1.0/boot-start?tab=检查报告');
  const portfolio = [{ route: '/portfolio/example', createdAt: '2026-11-28T07:00:00Z' }];
  assert.equal(websiteResume({ session, progress: progress() }, undefined, portfolio, undefined).href, '/portfolio/example');
  assert.equal(websiteResume(null, undefined, [], 'start').href, '/learn/tlias/start');
  assert.equal(websiteResume(null, undefined, [], undefined, { ...empty, 'task-manager': progress('a-read') }).href, '/projects/task-manager');
});


test('Project A requires platform proof and all local checks to light the capability', () => {
  const courses = {...empty,'task-manager':progress('a-read','a-create','a-update-delete')};
  const state = (courses,checked) => websiteCapabilities(courses, [], undefined, new Set(), undefined, checked)[4];
  assert.equal(state(courses,3).state,'进行中');
  assert.match(state(courses,3).detail,/接口已通过.*3\/4/);
  assert.equal(state(empty,4).state,'进行中');
  assert.match(state(empty,4).detail,/接口待通过.*已自查/);
  assert.equal(state(courses,4).state,'已点亮');
  assert.equal(state({},4).state,'进行中');
  assert.match(state({},4).detail,/正在读取接口记录/);
});


test('resolvePathStart prevents zero-progress learners from skipping ahead and keeps visited shortcut', () => {
  const defaults = {
    http: '/learn/http-json/1.1/workspace?tab=任务&step=console',
    sql: '/learn/sql/1.0/db-connect',
    collaboration: '/learn/collaboration/1.0/b-login',
    tlias: '/learn/tlias/start',
  };
  const zeroWithPeek = resolvePathStart({
    position: { courseId: 'task-manager', href: '/learn/task-manager/1.0/a-read' },
    webDone: 0,
    courses: empty,
    works: [],
    selectedChecks: 0,
    defaultEntryHrefs: defaults,
  });
  assert.equal(zeroWithPeek.hasAnyProgress, false);
  assert.equal(zeroWithPeek.href, '/learn/web-basics');
  assert.equal(zeroWithPeek.entryId, 'web-basics');
  assert.equal(zeroWithPeek.lastVisitedHref, '/learn/task-manager/1.0/a-read');
  assert.equal(zeroWithPeek.lastVisitedEntryId, 'read');

  const activeProgress = resolvePathStart({
    position: { courseId: 'task-manager', href: '/learn/task-manager/1.0/a-create' },
    webDone: 4,
    courses: { ...empty, 'task-manager': progress('a-read') },
    works: [],
    selectedChecks: 0,
    defaultEntryHrefs: defaults,
  });
  assert.equal(activeProgress.hasAnyProgress, true);
  assert.equal(activeProgress.href, '/learn/task-manager/1.0/a-create');
  assert.equal(activeProgress.entryId, 'create');
});

test('matchEntryIdForHref maps stage routes accurately to the 10 path cards', () => {
  assert.equal(matchEntryIdForHref('/learn/web-basics'), 'web-basics');
  assert.equal(matchEntryIdForHref('/learn/http-json/1.1/request'), 'http-json-basics');
  assert.equal(matchEntryIdForHref('/learn/sql/1.0/db-connect'), 'sql-foundations');
  assert.equal(matchEntryIdForHref('/learn/boot-foundations/1.0/boot-jdbc'), 'read');
  assert.equal(matchEntryIdForHref('/learn/task-manager/1.0/a-read'), 'read');
  assert.equal(matchEntryIdForHref('/learn/task-manager/1.0/a-create'), 'create');
  assert.equal(matchEntryIdForHref('/learn/task-manager/1.0/a-pagination'), 'interact');
  assert.equal(matchEntryIdForHref('/projects/task-manager?tab=website'), 'bridge');
  assert.equal(matchEntryIdForHref('/learn/task-manager/1.0/a-transfer'), 'bridge');
  assert.equal(matchEntryIdForHref('/projects/collaboration'), 'collaboration');
  assert.equal(matchEntryIdForHref('/learn/tlias/start'), 'tlias');
  assert.equal(matchEntryIdForHref('/portfolio'), 'portfolio');
});
