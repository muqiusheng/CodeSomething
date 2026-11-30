import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inspectStageOneHtml, validateStageOneChecklist } from '../../src/features/learning/web-basics/validate.ts';
import { previewDocument } from '../../src/features/learning/web-basics/preview.ts';

test('stage 1 HTML validation accepts guided markup and variants without false failures', () => {
  const guided = `<main class="card">
    <h1>我的任务</h1>
    <label for="title">任务标题</label>
    <input id="title">
    <button id="add">添加</button>
    <ul id="tasks"></ul>
  </main>`;
  assert.equal(inspectStageOneHtml(guided).passed, true);

  const formVariant = `<main class="card">
    <h2>待办清单</h2>
    <form>
      <label>标题 <input id="title" type="text"></label>
      <button id="add">添加任务</button>
    </form>
    <ul id="tasks"></ul>
  </main>`;
  assert.equal(inspectStageOneHtml(formVariant).passed, true);

  const ariaLabelVariant = `<section class="card">
    <h3>清单</h3>
    <input id="title" aria-label="任务名称">
    <button id="add">添加</button>
    <ol id="tasks"></ol>
  </section>`;
  assert.equal(inspectStageOneHtml(ariaLabelVariant).passed, true);
});

test('stage 1 validation reports exact missing parts and preview stays CSP-safe', () => {
  const missingLabel = inspectStageOneHtml(`<main class="card">
    <h1>任务</h1>
    <input id="title">
    <button id="add">添加</button>
    <ul id="tasks"></ul>
  </main>`);
  assert.equal(missingLabel.passed, false);
  assert.match(missingLabel.message, /关联标签/);

  const nonEmptyList = inspectStageOneHtml(`<main class="card">
    <h1>任务</h1>
    <label for="title">标题</label>
    <input id="title">
    <button id="add">添加</button>
    <ul id="tasks"><li>示例</li></ul>
  </main>`);
  assert.equal(nonEmptyList.passed, false);
  assert.match(nonEmptyList.message, /保持空白/);

  const allMissing = validateStageOneChecklist({
    hasHeading: false,
    hasTitleInput: false,
    hasTitleLabel: false,
    hasAddButton: false,
    hasTasksList: false,
    isTasksListEmpty: false,
  });
  assert.equal(allMissing.missing.length, 4);

  const doc = previewDocument({
    html: '<main class="card"><h1>我的任务</h1><label for="title">任务标题</label><input id="title"><button id="add">添加</button><ul id="tasks"></ul></main>',
    css: '',
    code: '',
    stage: 1,
    token: '11111111-2222-3333-4444-555555555555',
    dark: false,
    missing: false,
  });
  assert.equal(doc.includes('new Function'), false);
  assert.match(doc, /validateStageOneChecklist/);
});
