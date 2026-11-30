import test from 'node:test';
import assert from 'node:assert/strict';
import {isExplorePath,isTaskDestination,tourForPath} from '../../src/components/layout/exploration-routes.mjs';
import {readExploreProgress,saveExploreTour,mergeProgress,emptyProgress} from '../../src/features/onboarding/onboarding-state.mjs';

test('the route selects a single tour and distinguishes directories from task entries', () => {
  for (const path of ['/', '/learn', '/learn/']) assert.equal(tourForPath(path), 'home');
  assert.equal(tourForPath('/school/database-systems/lab-01'), 'workbench');
  assert.equal(tourForPath('/path'), 'explore-home');
  for (const path of ['/learn/web-basics','/learn/http-json/1.0/json-response','/learn/sql/1.0/sql-read',
    '/learn/boot-foundations/1.0/boot-start','/learn/task-manager/1.0/a-read','/learn/collaboration/1.0/b-start',
    '/learn/tlias/start','/learn/journey/01','/learn/foundations/lesson/example','/portfolio/sample',
    '/projects/generated/sample']) {
    assert.equal(tourForPath(path),'explore-workbench',path);
    assert.equal(isExplorePath(path),true,path);
    assert.equal(isTaskDestination(path+'?tab=任务#code'),true,path);
  }
  for (const path of ['/projects','/projects/task-manager','/projects/sql-foundations','/portfolio','/learn/foundations','/school','/learn/journey',
    '/school/database-systems/exams','/school/database-systems/exams/mistakes','/admin','/login','/projects-other']) {
    assert.equal(tourForPath(path),null,path);
    assert.equal(isTaskDestination(path),false,path);
  }
  assert.equal(isTaskDestination('/school/database-systems/exams/paper?draft=abc'),true);
  assert.equal(isTaskDestination('/projects/task-manager?tab=website&feature=read'),true);
  assert.equal(tourForPath('/projects/task-manager','?tab=website'),'explore-workbench');
});

test('exploration guides are account-scoped and do not enter the server progress shape', () => {
  const storage = new Map();
  globalThis.localStorage = {getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)};
  try {
    saveExploreTour('a','exploreHome',2);
    saveExploreTour('a','exploreHome',1);
    saveExploreTour('b','exploreWorkbench',1);
    saveExploreTour('a','exploreWorkbench',1);
    assert.deepEqual(readExploreProgress('a'),{exploreHome:2,exploreWorkbench:1});
    assert.deepEqual(readExploreProgress('b'),{exploreWorkbench:1});
    assert.deepEqual(readExploreProgress('c'),{});
    assert.deepEqual(mergeProgress(emptyProgress,readExploreProgress('a')),emptyProgress);
  } finally {
    delete globalThis.localStorage;
  }
});
