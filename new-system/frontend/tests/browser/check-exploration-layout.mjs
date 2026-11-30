import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const base = process.env.CS_EXPLORATION_URL || 'http://127.0.0.1:5778';
const output = process.env.CS_EXPLORATION_OUTPUT || join(tmpdir(), 'maqibu-layout-stage-one');
const driver = process.env.CS_PUPPETEER_CORE ||
  'D:/Document/codex/杂项/skill-workbench/video-browser-runtime/node_modules/hyperframes/node_modules/puppeteer-core';
const {launch} = createRequire(import.meta.url)(driver);
const browser = await launch({
  executablePath: process.env.CS_CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const page = await browser.newPage();
const results = {browser: await browser.version(), layouts: [], contrast: [], interactions: []};
const errors = [];
await page.emulateMediaFeatures([{name: 'prefers-reduced-motion', value: 'reduce'}]);
page.on('pageerror', error => errors.push(error.message));
page.setDefaultTimeout(12000);
await mkdir(output, {recursive: true});

const routes = {
  path: ['/path', '.website-start'],
  sql: ['/learn/sql/1.0/db-connect', '.sql-environment-bar'],
  collaboration: ['/learn/collaboration/1.0/b-login', '.boot-workspace-panel'],
  tlias: ['/learn/tlias/start', '.tlias-project'],
  school: ['/school/database-systems/lab-03-single-query?question=q01', '.school-practice-grid'],
  http: ['/learn/http-json/1.1/workspace', '.http-micro-task'],
  'http-legacy': ['/learn/http-json/1.0/json-response', '.http-legacy-page'],
  boot: ['/learn/boot-foundations/1.0/boot-start', '.workshop-task-article'],
  'project-a': ['/learn/task-manager/1.0/a-read', '.workshop-task-article'],
  'mini-web': ['/learn/web-basics', '.web-basics-code'],
  generated: ['/projects/generated/layout-fixture?stage=read', '.generated-learning .workshop-frame'],
  portfolio: ['/portfolio/layout-fixture?step=practice', '.portfolio-workspace .workshop-frame'],
};
const palettes = ['emerald', 'indigo', 'terracotta', 'ocean', 'graphite', 'forest', 'rose', 'amber', 'cupcake-synthwave'];
const starter = {'pom.xml': '<project/>', 'Application.java': 'class Application {}', 'ResourceController.java': 'class ResourceController {}'};
const generated = {id: 'layout-fixture', title: '预约项目', version: '1', plan: {}, sources: [], attempts: [], completions: [],
  chapters: [{id: 'read', title: '读取预约', minutes: 30, dependsOn: [], teaching: [], requirements: ['返回预约列表'], options: [], starter},
    {id: 'transfer', title: '迁移到新资源', minutes: 30, dependsOn: ['read'], teaching: [], requirements: ['保留读取功能'], options: [], starter}]};
const portfolio = {id: 'layout-fixture', route: '/portfolio/layout-fixture', step: 'practice', state: 'draft',
  theme: '摄影器材预约', contract: '实现有限库存设备预约。', independence: '学习中', ruleVersion: '1',
  design: '', revision: 1, transfer: null, checks: [], explanations: [], visits: [], prerequisites: []};
const sqlRequests = [];
let sqlFixture = false;
let sqlPassed = false;
let lastAttempt;
await page.setRequestInterception(true);
page.on('request', request => {
  const url = new URL(request.url());
  if (url.origin !== base) return request.continue();
  const {pathname} = url;
  const json = body => request.respond({status: 200, contentType: 'application/json', body: JSON.stringify(body)});
  if (pathname === '/api/v1/projects/courses/layout-fixture') return json(generated);
  if (pathname === '/api/v1/portfolio/layout-fixture') return json(portfolio);
  if (pathname === '/api/v1/portfolio/layout-fixture/position') return json(portfolio);
  if (pathname === '/api/v1/portfolio/starter') return json(starter);
  if (!sqlFixture) return request.continue();
  if (pathname === '/api/v1/sql/environment') return json({status: 'ready', message: 'MySQL 就绪'});
  if (pathname === '/api/v1/sql/environment/reset-preview') {
    sqlRequests.push('reset-preview');
    return json({target: 'cs_practice', token: 'fixture', consequence: '恢复初始数据'});
  }
  if (pathname === '/api/v1/sql/environment/reset') {
    sqlRequests.push('reset');
    return json({message: '已重置'});
  }
  if (pathname === '/api/v1/sql/attempts' && request.method() === 'POST') {
    const body = JSON.parse(request.postData());
    sqlRequests.push(body.mode);
    lastAttempt = {...body, id: 'layout-attempt', digest: 'fixture', understanding: [],
      status: body.mode === 'check' ? 'passed' : 'executed',
      report: {message: '布局验收结果', result: {columns: ['connected'], rows: [['1']]}, assertions: []}};
    return json(lastAttempt);
  }
  if (pathname === '/api/v1/sql/attempts') return json([]);
  if (pathname === '/api/v1/sql/attempts/layout-attempt') return json(lastAttempt);
  if (pathname === '/api/v1/sql/complete-code') {
    sqlRequests.push('complete-code');
    sqlPassed = true;
    return json({});
  }
  if (sqlPassed && pathname === '/api/v1/learning/progress/sql-foundations/1.0.0') {
    return json({completedCount: 1, totalCodeStages: 6, projectCompleted: false, nextCodeStage: 'db-model',
      completions: [{stageId: 'db-connect'}], passedPractices: []});
  }
  return request.continue();
});

async function open(name) {
  const [path, selector] = routes[name];
  await page.goto(base + path, {waitUntil: 'domcontentloaded'});
  await page.waitForSelector(selector, {visible: true});
}

async function appearance(theme, palette = 'emerald') {
  await page.evaluate(({theme, palette}) => {
    window.csAppearance.setPalette(palette);
    window.csAppearance.setTheme(theme);
  }, {theme, palette});
}

async function coordinates(selectors) {
  return page.evaluate(selectors => selectors.map(selector => {
    const element = document.querySelector(selector);
    const {left, top, right, bottom, width, height} = element.getBoundingClientRect();
    return {selector, left, top, right, bottom, width, height};
  }), selectors);
}

async function checkLayout(name, width, theme) {
  await open(name);
  await appearance(theme);
  const context = name + ' ' + width + ' ' + theme;
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), context + ' page overflow');
  let panels;
  if (name === 'path') {
    panels = await coordinates(['.website-start .primary', '.website-stage-card:first-child']);
    assert.ok(panels.every(panel => panel.height > 0 && panel.bottom <= 900), context + ' first screen');
    assert.deepEqual(await page.$$eval('.website-station-actions', rows => rows.map(row => row.querySelectorAll('.button').length)), Array(10).fill(1));
    assert.equal(await page.$('.website-lens'), null, context + ' lens should mount on demand');
    assert.equal(await page.$('.website-recipe-details[open]'), null);
    assert.equal(await page.$eval('.website-tools a', link => link.pathname), '/learn/foundations');
    assert.ok(await page.$('.website-stage-card:first-child a[href="/learn/web-basics"]'));
  } else if (name === 'school') {
    assert.equal(await page.$('.workshop-frame'), null, context);
    panels = await coordinates(['.school-brief', '.school-practice-prompt', '.school-practice-sql']);
  } else {
    const center = name === 'sql' ? '.sql-reading-pane' : '.workspace-task-pane';
    const right = name === 'sql' ? '.sql-code-pane' : '.boot-workspace-panel';
    panels = await coordinates(['.workshop-outline', center, right]);
    assert.equal(await page.$('.coding-chapters, .sql-environment, .tlias-select, .tlias-step-nav'), null, context);
    if (name === 'sql') {
      await page.waitForSelector('.sql-code-pane .monaco-editor');
      assert.equal(await page.$$eval('.workshop-outline-list ol a', links => links.length), 6);
      assert.equal(await page.$$eval('.sql-reading-pane .practice-current', tasks => tasks.length), 1);
      assert.equal(await page.$('.sql-reading-pane .practice-reference[open], .sql-editor-tools[open]'), null);
      const [status, check, reset] = await coordinates(['.sql-environment-bar [role=status]', '.sql-environment-bar button:first-of-type', '.sql-environment-bar button:last-of-type']);
      assert.ok(Math.max(status.top, check.top, reset.top) < Math.min(status.bottom, check.bottom, reset.bottom), context + ' environment bar wraps');
    }
    if (name === 'tlias') await page.waitForSelector('.tlias-project .monaco-editor');
  }
  if (name !== 'path') {
    assert.ok(panels.every(panel => panel.width > 0 && panel.height > 0), context + ' empty panel');
    assert.ok(panels[0].right <= panels[1].left && panels[1].right <= panels[2].left, JSON.stringify({context, panels}));
    assert.ok(Math.max(...panels.map(panel => panel.top)) - Math.min(...panels.map(panel => panel.top)) <= 2, context + ' top alignment');
  }
  await page.screenshot({path: join(output, name + '-' + theme + '-' + width + '.png')});
  results.layouts.push({name, width, theme, panels});
}

async function checkContrast(name, selectors, theme) {
  for (const palette of palettes) {
    await appearance(theme, palette);
    const samples = await page.evaluate(selectors => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const painter = canvas.getContext('2d', {willReadFrequently: true});
      function rgba(color) {
        painter.clearRect(0, 0, 1, 1);
        painter.fillStyle = color;
        painter.fillRect(0, 0, 1, 1);
        return Array.from(painter.getImageData(0, 0, 1, 1).data, channel => channel / 255);
      }
      function over(front, back) {
        return back.map((channel, index) => front[index] * front[3] + channel * (1 - front[3]));
      }
      function luma(color) {
        const weights = [.2126, .7152, .0722];
        return color.reduce((sum, channel, index) => sum + weights[index] *
          (channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4), 0);
      }
      return selectors.flatMap(selector => Array.from(document.querySelectorAll(selector), element => {
        if (!element.getClientRects().length) return null;
        const ancestors = [];
        for (let node = element; node; node = node.parentElement) ancestors.unshift(getComputedStyle(node));
        const background = ancestors.reduce((color, style) => over(rgba(style.backgroundColor), color), [1, 1, 1]);
        const opacity = ancestors.reduce((value, style) => value * Number(style.opacity), 1);
        const color = rgba(getComputedStyle(element).color);
        color[3] *= opacity;
        const fore = luma(over(color, background));
        const back = luma(background);
        const ratio = (Math.max(fore, back) + .05) / (Math.min(fore, back) + .05);
        return {selector, text: element.textContent.trim().slice(0, 50), ratio};
      }).filter(Boolean));
    }, selectors);
    assert.ok(samples.length >= selectors.length, name + ' contrast targets');
    results.contrast.push(...samples.map(sample => ({name, theme, palette, ...sample})));
  }
}

try {
  for (const width of [1440, 1024]) {
    await page.setViewport({width, height: 900});
    for (const theme of ['light', 'dark']) {
      for (const name of Object.keys(routes)) await checkLayout(name, width, theme);
    }
  }

  await page.setViewport({width: 1440, height: 900});
  for (const theme of ['light', 'dark']) {
    await open('path');
    await page.click('.website-evidence summary');
    await checkContrast('path', ['.website-start .primary', '.website-start p', '.website-tools :is(a,button)', '.website-milestones small',
      '.website-station-meta', '.website-station-actions a', '.website-stage-card h3', '.website-stage-card small'], theme);
    await page.click('.website-tools button');
    await page.waitForSelector('.website-lens-modal [role=status]');
    await page.evaluate(() => Promise.allSettled(document.querySelector('.website-lens-modal')
      .getAnimations({subtree: true}).map(animation => animation.finished)));
    await checkContrast('lens', ['.lens-add .button', '.lens-layer h3 span', '.lens-table th', '.lens-table td small', '.lens-response-code'], theme);
    await page.type('#lens-task-title', '布局验收任务');
    await page.click('.lens-add button');
    await page.waitForFunction(() => document.querySelector('.lens-feedback')?.textContent.includes('已添加'));
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement?.matches('.website-tools button'));
    await page.goto(base + '/projects/task-manager?tab=website', {waitUntil: 'domcontentloaded'});
    await page.waitForSelector('.task-website-recipe-link a');
    await page.click('.task-website-recipe-link a');
    await page.waitForFunction(() => document.activeElement?.id === 'website-recipes-title');
    results.interactions.push('Lens add, Escape focus restoration and recipes deep link ' + theme);

    for (const name of ['sql', 'collaboration', 'tlias']) {
      await open(name);
      await checkContrast(name, ['.workshop-outline a[aria-current]', '.workshop-outline a[aria-current] .workshop-outline-number',
        ...(name === 'sql' ? ['.sql-environment-bar [role=status]', '.sql-environment-bar button', '.sql-code-pane .sql-actions > button',
          '.sql-editor-tools summary', '.practice-file', '.practice-expected'] :
          name === 'collaboration' ? ['.practice-file', '.practice-expected', '.practice-reference > summary'] :
          ['.tlias-file', '.tlias-code-actions button', '.tlias-project summary'])], theme);
    }
  }

  await open('sql');
  await page.click('.sql-editor-tools summary');
  await page.waitForSelector('.sql-editor-tools[open] button', {visible: true});
  await page.click('.sql-workbench .school-directory-toggle');
  assert.ok(await page.$('.sql-workbench .workshop-frame[data-outline-expanded=false]'));
  await page.click('.sql-workbench .school-directory-toggle');
  await page.click('.sql-workbench .practice-step-actions button:nth-child(2)');
  await page.waitForFunction(() => new URLSearchParams(location.search).has('lesson'));
  await page.click('.practice-reference > summary');
  await page.waitForSelector('.practice-reference[open] .chapter-clinic', {visible: true});
  results.interactions.push('SQL chapter toggle, next step, help and export disclosure');

  await open('tlias');
  await page.click('.workshop-outline a[href="/learn/tlias/start?step=2"]');
  await page.waitForFunction(() => new URLSearchParams(location.search).get('step') === '2');
  await page.click('.tlias-code-actions button');
  await page.waitForSelector('.tlias-new-file input', {visible: true});
  await page.click('.tlias-code-actions button');
  await page.waitForSelector('.tlias-new-file input', {hidden: true});
  results.interactions.push('Tlias outline substep and reversible draft mode');

  sqlFixture = true;
  await open('sql');
  await page.waitForSelector('.sql-environment-bar [data-ready=true]');
  await page.click('.sql-environment-bar button:last-of-type');
  await page.waitForSelector('[role=dialog] button.sql-danger');
  await page.click('[role=dialog] .sql-actions .secondary');
  await page.waitForSelector('[role=dialog]', {hidden: true});
  const editor = '.sql-code-pane .monaco-editor textarea';
  await page.waitForSelector(editor);
  await page.focus(editor);
  await page.keyboard.type('SELECT 1 AS connected;');
  await page.click('.sql-code-pane .sql-actions button:nth-child(2)');
  await page.waitForFunction(() => document.querySelector('.sql-report')?.textContent.includes('试运行完成'));
  await page.click('.sql-code-pane .sql-actions .primary');
  await page.waitForSelector('.sql-report .completion-card a, .sql-report .completion-card button');
  await page.click('.sql-report .completion-card :is(a,button)');
  await page.waitForSelector('.workshop-outline a[href="/learn/sql/1.0/db-connect"][data-done=true]');
  assert.deepEqual(sqlRequests, ['reset-preview', 'practice', 'check', 'complete-code']);
  results.interactions.push('SQL reset cancelled, trial and formal request modes, report and persisted advance with fixtures');

  await open('portfolio');
  await page.click('.workshop-outline button[aria-label*="接上网页与陌生改动"]');
  await page.waitForFunction(() => document.querySelector('.portfolio-task')?.textContent.includes('领取陌生改动'));
  await open('generated');
  await page.click('.workshop-outline a[href$="?stage=transfer"]');
  await page.waitForFunction(() => document.querySelector('.workspace-task-pane h2')?.textContent === '迁移到新资源');
  results.interactions.push('Portfolio workflow and generated chapter navigation with fixtures');

  for (const [route, selector] of [
    ['/reviews', '.study-review'],
    ['/bookmarks', '.bookmarks-page'],
    ['/feedback', '#main h1'],
  ]) {
    await page.goto(base + route, {waitUntil: 'domcontentloaded'});
    await page.waitForSelector(selector, {visible: true});
    assert.equal(await page.$('.workshop-frame'), null, route);
  }
  await page.goto(base + '/admin', {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => ['/learn', '/login'].includes(location.pathname));
  results.interactions.push('Reviews, bookmarks and feedback render; learner admin gate holds');

  assert.deepEqual(errors, []);
  const failures = results.contrast.filter(sample => sample.ratio < 4.5);
  assert.deepEqual(failures, [], 'WCAG contrast below 4.5:1');
  console.log(JSON.stringify({layouts: results.layouts.length, contrast: results.contrast.length,
    minimumContrast: Math.min(...results.contrast.map(sample => sample.ratio)), interactions: results.interactions, output}, null, 2));
} finally {
  await writeFile(join(output, 'results.json'), JSON.stringify({...results, errors}, null, 2));
  await browser.close();
}
