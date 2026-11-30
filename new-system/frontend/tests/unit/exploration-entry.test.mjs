import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveWorkspaceSpace } from '../../src/components/layout/exploration-routes.mjs';
import { defaultCourseEntryHref } from '../../src/features/projects/website-progress.ts';

test('zero-progress HTTP learner lands on step 1 console lesson instead of jumping to run-server', () => {
  const emptyProgress = {
    completions: [],
    passedPractices: [],
    completedCount: 0,
    totalCodeStages: 3,
    nextCodeStage: 'run-server',
    projectCompleted: false,
  };
  assert.equal(
    decodeURIComponent(defaultCourseEntryHref('http-json-basics', emptyProgress)),
    '/learn/http-json/1.1/workspace?tab=任务&step=console',
  );
  assert.equal(
    decodeURIComponent(defaultCourseEntryHref('backend-foundations', null)),
    '/learn/http-json/1.1/workspace?tab=任务&step=console',
  );
});

test('progressive HTTP practice passes advance to step 2 text and step 3 request-log', () => {
  const step1Done = {
    completions: [],
    passedPractices: ['workspace'],
    completedCount: 0,
    totalCodeStages: 3,
    nextCodeStage: 'run-server',
    projectCompleted: false,
  };
  assert.equal(
    decodeURIComponent(defaultCourseEntryHref('http-json-basics', step1Done)),
    '/learn/http-json/1.1/workspace?tab=任务&step=text',
  );

  const step2Done = {
    ...step1Done,
    passedPractices: ['workspace', 'workspace-http-text'],
  };
  assert.equal(
    decodeURIComponent(defaultCourseEntryHref('http-json-basics', step2Done)),
    '/learn/http-json/1.1/request?tab=任务&step=request-log',
  );
});

test('other courses fall back to chapter 1 on zero progress', () => {
  assert.equal(defaultCourseEntryHref('sql-foundations', null), '/learn/sql/1.0/db-connect');
  assert.equal(defaultCourseEntryHref('boot-foundations', null), '/learn/boot-foundations/1.0/boot-start');
  assert.equal(defaultCourseEntryHref('task-manager', null), '/learn/task-manager/1.0/a-read');
  assert.equal(defaultCourseEntryHref('collaboration', null), '/learn/collaboration/1.0/b-login');
  assert.equal(defaultCourseEntryHref('tlias', null), '/learn/tlias/start');
});

test('shared personal routes preserve explore space when active in tab or query', () => {
  assert.equal(resolveWorkspaceSpace('/path', '', null), 'explore');
  assert.equal(resolveWorkspaceSpace('/bookmarks', '', 'explore'), 'explore');
  assert.equal(resolveWorkspaceSpace('/profile', '', 'explore'), 'explore');
  assert.equal(resolveWorkspaceSpace('/settings', '', 'explore'), 'explore');
  assert.equal(resolveWorkspaceSpace('/bookmarks', '', 'school'), 'school');
  assert.equal(resolveWorkspaceSpace('/bookmarks', '?space=explore', 'school'), 'explore');
  assert.equal(resolveWorkspaceSpace('/bookmarks', '?space=school', 'explore'), 'school');
  assert.equal(resolveWorkspaceSpace('/learn', '', 'explore'), 'school');
  assert.equal(resolveWorkspaceSpace('/school', '', 'explore'), 'school');
});
