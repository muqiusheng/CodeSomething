import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import { mkdtemp, mkdir, rm, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:net';
import {
  lessons,
  modules,
  placement,
  lessonPath,
  academyPath,
} from '../../src/features/learning/interactive/catalog.ts';

const system = fileURLToPath(new URL('../../../', import.meta.url));
const frontend = join(system, 'frontend');
const require = createRequire(import.meta.url);
const driver =
  process.env.CS_PUPPETEER_CORE ||
  'D:/Document/codex/杂项/skill-workbench/video-browser-runtime/node_modules/hyperframes/node_modules/puppeteer-core';
const { default: puppeteer } = await import(pathToFileURL(require.resolve(driver)).href);
const evidence = process.env.CS_INTERACTIVE_EVIDENCE || join(system, 'docs/acceptance/interactive-foundations');
const data = await mkdtemp(join(await realpath(tmpdir()), 'maqibu-foundations-'));
const processes = [];
async function port() {
  for (let attempt = 0; attempt < 12; attempt++) {
    const candidate = randomInt(20000, 40000);
    const server = createServer();
    server.listen(candidate, '127.0.0.1');
    try {
      await once(server, 'listening');
    } catch (error) {
      if (error.code === 'EADDRINUSE' || error.code === 'EACCES') continue;
      throw error;
    }
    await new Promise((resolve) => server.close(resolve));
    return candidate;
  }
  throw Error('Could not reserve a loopback test port');
}
const backendPort = await port(),
  frontPort = await port(),
  app = 'http://127.0.0.1:' + frontPort;
function launch(binary, args, cwd, env) {
  const child = spawn(binary, args, {
    cwd,
    env: { ...process.env, ...env },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.recentOutput = '';
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', (chunk) => {
      child.recentOutput = (child.recentOutput + chunk.toString()).slice(-4000);
    });
  }
  processes.push(child);
  return child;
}
async function waitReady(url, child) {
  for (let i = 0; i < 150; i++) {
    if (child.exitCode !== null) {
      throw Error('Test service exited ' + child.exitCode + ' for ' + url + '\n' + child.recentOutput);
    }
    if (
      await fetch(url)
        .then((r) => r.ok)
        .catch(() => false)
    )
      return;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw Error('Startup timeout ' + url);
}
let browser;
try {
  const java = process.env.CS_JAVA_HOME
    ? join(process.env.CS_JAVA_HOME, 'bin/java')
    : 'C:/Program Files (x86)/jdk/jdk21/bin/java.exe';
  const jar = process.env.CS_TEST_BACKEND_JAR || 'backend/target/codesomething-backend-0.12.0.jar';
  const launchBackend = (directory, extra) =>
    launch(java, ['-jar', jar], system, {
      CS_PUBLIC: 'false',
      CS_DATA_DIRECTORY: directory,
      CS_BACKEND_PORT: String(backendPort),
      CS_RUNNER_ENABLED: 'false',
      CS_FRONTEND_ORIGIN: app,
      ...extra,
    });
  const backend = launchBackend(data, {});
  await waitReady('http://127.0.0.1:' + backendPort + '/api/v1/interactive/state', backend);
  const front = launch(
    process.execPath,
    [
      'node_modules/vite/bin/vite.js',
      'preview',
      '--host',
      '127.0.0.1',
      '--port',
      String(frontPort),
      '--strictPort',
    ],
    frontend,
    { CS_BACKEND_URL: 'http://127.0.0.1:' + backendPort },
  );
  await waitReady(app + '/api/v1/interactive/state', front);
  await mkdir(evidence, { recursive: true });
  browser = await puppeteer.launch({
    executablePath: process.env.CS_CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const errors = [],
    expectedFailures = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') {
      const url = m.location().url;
      if (
        !(
          /Failed to load resource/.test(m.text()) &&
          url?.includes('/api/v1/interactive/') &&
          /422|409/.test(m.text())
        )
      )
        errors.push([url, m.text()]);
    }
  });
  page.on('response', (r) => {
    if (r.status() >= 400) expectedFailures.push([new URL(r.url()).pathname, r.status()]);
  });
  await page.setViewport({ width: 1440, height: 900 });
  const go = async (path) => {
    await page.goto(app + path);
    await page.waitForSelector('#main');
  };
  const contents = (t) =>
    page.waitForFunction((t) => document.querySelector('#main')?.innerText.includes(t), {}, t);
  const state = () => fetch(app + '/api/v1/interactive/state').then((r) => r.json());
  async function click(selector) {
    const target = await page.waitForSelector(selector, { visible: true });
    await page.waitForFunction((sel) => !document.querySelector(sel)?.matches(':disabled'), {}, selector);
    await target.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      if (!node.contains(hit)) node.scrollIntoView({ block: 'center', inline: 'nearest' });
    });
    await target.click();
    await target.dispose();
  }
  async function button(label, scope = 'body') {
    const handle = await page.waitForFunction(
      (label, scope) =>
        [...document.querySelectorAll(scope + ' button')].find(
          (b) => b.textContent.trim() === label && !b.disabled && b.getClientRects().length,
        ),
      {},
      label,
      scope,
    );
    await handle.asElement().click();
    await handle.dispose();
  }
  const shot = (n) => page.screenshot({ path: join(evidence, n + '.png'), fullPage: true });
  const geometry = { spacing: [], padding: [], stats: [], headers: [], dock: [], oneClick: [] };
  async function inspectMetrics() {
    const measurements = await page.evaluate(() => {
      const rect = (node) => node.getBoundingClientRect();
      return {
        padding: [...document.querySelectorAll('.ia .button.primary')]
          .filter((node) => node.getClientRects().length)
          .map((node) => {
            const style = getComputedStyle(node);
            return [parseFloat(style.paddingLeft), parseFloat(style.paddingRight)];
          }),
        stats: [...document.querySelectorAll('.ia-stats > div')].map(
          (node) => rect(node.querySelector('dd')).top - rect(node.querySelector('dt')).bottom,
        ),
      };
    });
    assert.ok(
      measurements.padding.every((pair) => pair.every((value) => value >= 12)),
      JSON.stringify(measurements.padding),
    );
    assert.ok(
      measurements.stats.every((value) => value >= -2),
      JSON.stringify(measurements.stats),
    );
    geometry.padding.push(...measurements.padding.flat());
    geometry.stats.push(...measurements.stats);
  }
  async function fits() {
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'overflow ' + page.url(),
    );
  }
  const choice = (id, scope = '') => click(scope + '[data-choice="' + id + '"]');
  const chip = (value, scope = '') => click(scope + '[data-chip="' + value + '"]');
  async function quiz(q, scope = '', wrong = false) {
    if (q.kind === 'predict')
      await choice(wrong ? q.choices.find((c) => c.id !== q.answer).id : q.answer, scope);
    if (q.kind === 'bug') {
      await click(scope + '[data-line="' + q.line + '"]');
      await choice(q.answer, scope);
    }
    if (q.kind === 'fill') for (const slot of q.slots) await chip(slot.answers[0], scope);
  }
  await go(academyPath + '/onboarding');
  await contents('从你熟悉的地方开始');
  await go(academyPath + '/placement');
  for (const k of ['java', 'http', 'sql', 'boot']) await click('[data-skill="' + k + '-seen"]');
  await button('完成数据库 CRUD 项目');
  await button('开始微测');
  await contents('微测 1 / 3');
  await button('上一步');
  await contents('从你熟悉的地方开始');
  await button('开始微测');
  for (const [i, s] of placement.entries()) {
    if (s.kind === 'bug') {
      const wrongLine = s.code.findIndex((line, index) => line.trim() && index + 1 !== s.line) + 1;
      await click('[data-line="' + wrongLine + '"]');
      await contents(s.guidance);
      await quiz(s);
      await button('提交本题');
      await contents('本题存在定位或选择偏差');
      await button('上一步');
      await quiz(placement[i - 1]);
      await button('提交本题');
      await contents('答对了');
      await button('继续下一题');
    }
    await quiz(s);
    await button('提交本题');
    await contents('答对了');
    await button(i === 2 ? '查看起点画像' : '继续下一题');
  }
  await button('上一步');
  await contents('微测 3 / 3');
  await quiz(placement.at(-1));
  await button('提交本题');
  await button('查看起点画像');
  await page.waitForFunction(
    (title) => document.querySelector('.ia-recommendation h2')?.textContent === title,
    {},
    lessons[0].title,
  );
  await click('.ia-mode-card:last-child');
  await page.waitForFunction(
    (title) => document.querySelector('.ia-recommendation h2')?.textContent === title,
    {},
    lessons[3].title,
  );
  await click('.ia-mode-card:first-child');
  await shot('placement-step3');
  await button('保存并进入推荐课');
  await page.waitForSelector('[data-step]');
  assert.deepEqual((await state()).profile.results, [true, true, true]);
  await go('/path');
  await page.waitForSelector('.website-stations');
  assert.equal(await page.$$('.website-stations > li').then(nodes => nodes.length), 5);
  assert.equal(await page.$('.ia-outpost'), null);
  await button('详细章节与逐课练习', '.website-stations > li:first-child');
  await page.waitForSelector('.website-stations > li:first-child .journey-directory', { visible: true });
  assert.equal(await page.$eval('.website-station-actions a', link => link.getAttribute('href')), '/projects/backend-foundations');
  await go(academyPath);
  await page.waitForSelector('.ia-map');
  assert.equal(await page.$eval('.ia-bridge', link => link.getAttribute('href')), modules[0].bridge);
  await button('自由探索');
  await page.waitForFunction(() => document.querySelector('.ia-modes button:last-child')?.getAttribute('aria-pressed') === 'true');
  assert.equal((await state()).profile.mode, 'open');
  await button('循序渐进');
  await page.waitForFunction(() => document.querySelector('.ia-modes button:first-child')?.getAttribute('aria-pressed') === 'true');
  await go(lessonPath(lessons[2].id));
  await contents('本节尚未解锁');
  await go(academyPath + '/skip/http');
  for (const [i, s] of modules[0].challenge.entries()) await quiz(s, '[data-quiz="' + i + '"] ', i === 0);
  await button('提交三题挑战');
  await contents('需要重答');
  assert.equal(
    await page.$$eval('[data-quiz]>strong', (els) => els.filter((e) => e.innerText === '本题正确').length),
    2,
  );
  await shot('http-challenge-feedback');
  await choice('missed', '[data-quiz="0"] ');
  await button('重新提交挑战');
  await contents('三题全对');
  assert.equal((await state()).unlocks.http, 'skip_quiz');
  console.log('Placement, direct project access, legacy lesson sequence and skip passed.');
  // Simulate a competing tab saving a different counter, then exercise real 409 recovery in this page.
  await go(lessonPath(lessons[0].id));
  await page.waitForSelector('[data-request]');
  const concurrent = await fetch(app + '/api/v1/interactive/lessons/' + lessons[0].id + '/progress', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'record', revision: 0, step: 0, passed: false, hints: 0, misses: 1 }),
  });
  assert.equal(concurrent.status, 200);
  await click('[aria-label="展开提示 1 / 3"]');
  await contents('已恢复到最新位置');
  for (let h = 1; h <= 3; h++) await click('[aria-label="展开提示 ' + h + ' / 3"]');
  await contents('提示 3');
  await page.reload();
  await contents('提示 3');
  async function play(lesson, { width = 1440, replay = false } = {}) {
    await page.setViewport({ width, height: width <= 390 ? 844 : 900 });
    await go(lessonPath(lesson.id));
    if (replay) await button('重练刷新正确率');
    for (const s of lesson.steps) {
      await page.waitForSelector('[data-step="' + s.id + '"]');
      if (width === 1440) {
        const box = await page.$eval('.ia-dock .button', (node) => {
          const rect = node.getBoundingClientRect();
          return { top: rect.top, bottom: rect.bottom, viewport: innerHeight };
        });
        assert.ok(box.top >= 0 && box.bottom <= box.viewport + 1, JSON.stringify({ step: s.id, ...box }));
        geometry.dock.push(box);
      }
      if (s.kind === 'flow' && s.template === 'http-pipeline') {
        for (const exp of s.experiments) {
          await click('[data-request="' + exp.id + '"]');
          await contents(exp.branch);
        }
        if (!replay) await shot('http-pipeline');
      }
      if (s.kind === 'flow' && s.template === 'sql-table-filter') {
        for (const label of ['completed = 0', '降序 DESC', '2']) await button(label, '.ia-sql-controls');
        const headers = await page.$$eval('.ia-table-scroll th', (nodes) =>
          nodes.map((node) => ({
            height: node.getBoundingClientRect().height,
            wrap: getComputedStyle(node).whiteSpace,
          })),
        );
        assert.equal(width, 390);
        assert.ok(
          headers.every((header) => header.height <= 42 && header.wrap === 'nowrap'),
          JSON.stringify(headers),
        );
        geometry.headers.push(...headers.map((header) => header.height));
        assert.deepEqual(
          await page.$$eval('tr[data-hit=true] td:first-child', (els) => els.map((e) => e.textContent)),
          ['4', '3'],
        );
        await contents('超出 LIMIT');
        await contents('不满足 WHERE');
        await choice(s.answer);
        await shot('sql-filter');
      }
      if (s.kind === 'anatomy') {
        for (const l of s.lines)
          if (l.hotspot) {
            await click('[data-spot="' + l.hotspot.id + '"]');
            await contents(l.hotspot.application);
          }
        if (s.id === 'request-anatomy' && !replay) await shot('anatomy-stage');
      }
      if (s.kind === 'predict') await choice(s.answer);
      if (s.kind === 'bug') {
        const prior = (await state()).progress[lesson.id]?.revision;
        const wrongLine = s.code.findIndex((line, index) => line.trim() && index + 1 !== s.line) + 1;
        await click('[data-line="' + wrongLine + '"]');
        await contents(s.guidance);
        assert.equal((await state()).progress[lesson.id]?.revision, prior);
        assert.equal(
          await page.$$eval('.ia-line-choice', (nodes) => nodes.length),
          s.code.filter((line) => line.trim()).length,
        );
        await quiz(s);
      }
      if (s.kind === 'fill') {
        if (s.id === 'endpoint-fill') {
          for (const c of ['==', s.slots[1].answers[0], '200']) await chip(c);
          await button('检查答案');
          await contents('写死 200');
          await contents('比较引用');
          await shot('fill-diagnostics');
          await button('键盘手打');
          for (const [i, slot] of s.slots.entries()) {
            const input = (await page.$$('.ia-template input'))[i];
            await input.click({ clickCount: 3 });
            await page.keyboard.down('Control');
            await page.keyboard.press('a');
            await page.keyboard.up('Control');
            await page.keyboard.type(slot.answers[0]);
          }
        } else await quiz(s);
      }
      if (s.kind === 'parsons') {
        if (s.id === 'endpoint-order') {
          await click('[data-block="decoy"]');
          await button('检查答案');
          await contents('无需使用的干扰行');
          await button('移除');
          await click('[data-block="branch"]');
          await click('[data-block="path"]');
          await click('[aria-label="第 2 行上移"]');
          for (const id of s.solution.slice(2)) await click('[data-block="' + id + '"]');
          // Move the second block before the first with Chromium's HTML drag-and-drop events.
          const cells = await page.$$('.ia-order-row');
          await cells[1].scrollIntoView();
          const from = await cells[1].boundingBox(),
            to = await cells[0].boundingBox();
          await page.mouse.move(from.x + 8, from.y + 8);
          await page.mouse.down();
          await page.mouse.move(to.x + 8, to.y + 8, { steps: 12 });
          await page.mouse.up();
          assert.match(await page.$eval('.ia-order-row code', (e) => e.textContent), /replyFor/);
          await click('[aria-label="第 2 行上移"]');
        } else for (const id of s.solution) await click('[data-block="' + id + '"]');
      }
      await fits();
      await inspectMetrics();
      const explore = s.kind === 'anatomy' || (s.kind === 'flow' && s.template === 'http-pipeline');
      if (explore) {
        const expected = lesson.steps[lesson.steps.indexOf(s) + 1];
        const before = (await state()).progress[lesson.id]?.currentStep ?? 0;
        await button(
          s.kind === 'anatomy' ? '已读懂全部要点 · 继续下一关' : '已观察全部请求往返 · 继续下一关',
        );
        if (expected) await page.waitForSelector('[data-step="' + expected.id + '"]');
        else await page.waitForSelector('.ia-summary');
        const after = (await state()).progress[lesson.id].currentStep;
        assert.equal(after, before + 1);
        geometry.oneClick.push({ step: s.id, before, after });
        continue;
      }
      if (s.id === 'endpoint-order') await shot('parsons-stage');
      await button('检查答案');
      await contents('答对了');
      if (s.kind === 'predict') {
        await page.waitForSelector('.ia-line[data-active=true]');
        if (s.id === 'request-predict' && !replay) {
          const activeLine = () =>
            page.$eval('.ia-line[data-active=true] .ia-line-number', (node) => Number(node.textContent));
          await page.waitForFunction(
            (line) =>
              Number(document.querySelector('.ia-line[data-active=true] .ia-line-number')?.textContent) ===
              line,
            {},
            s.trace[1].line,
          );
          await button('重播执行过程');
          assert.equal(await activeLine(), s.trace[0].line);
          await page.evaluate(() => (document.documentElement.dataset.motion = 'reduce'));
          await new Promise((resolve) => setTimeout(resolve, 550));
          assert.equal(await activeLine(), s.trace[0].line);
          assert.equal(await page.$$eval('.ia-trace li', (nodes) => nodes.length), s.trace.length);
          await page.evaluate(() => delete document.documentElement.dataset.motion);
        }
        await click('.ia-trace li:last-child button');
        await page.waitForFunction(
          (line) =>
            Number(document.querySelector('.ia-line[data-active=true] .ia-line-number')?.textContent) ===
            line,
          {},
          s.trace.at(-1).line,
        );
        if (width === 1440 && !replay) await shot('predict-trace');
      }
      if (s.kind === 'bug') {
        await contents(s.result);
        await page.waitForSelector('.ia-diff [data-diff=add]');
        if (width === 1440) await shot('bug-diff');
      }
      await button(s === lesson.steps.at(-1) ? '查看通关结算' : '继续下一关');
    }
    await contents(replay ? '重练完成 · +0 XP' : '首次通关 +100 XP');
    await inspectMetrics();
    if (!replay) await shot(lesson.module === 'sql' ? 'sql-summary' : lesson.id + '-summary');
    await click('.ia-summary .ia-bridge');
    await page.waitForFunction(
      (p) => decodeURI(location.pathname + location.search) === p,
      {},
      modules.find((m) => m.id === lesson.module).bridge,
    );
    console.log('Completed lesson and bridge:', lesson.id);
  }
  for (const lesson of [lessons[0], lessons[2], lessons[3]])
    await play(lesson, { width: lesson.module === 'sql' ? 390 : 1440 });
  await go(academyPath);
  await contents('最佳正确率');
  await page.reload();
  await contents('最佳正确率');
  const final = await state();
  assert.equal(final.profile.xp, 300);
  assert.ok(final.profile.bestCombo >= 2);
  assert.equal(final.profile.streakDays, 1);
  assert.equal(final.profile.mode, 'guided');
  assert.equal(final.unlocks.http, 'skip_quiz');
  assert.equal(final.unlocks.sql, 'completed');
  assert.equal(Object.values(final.progress).filter((p) => p.completed).length, 3);
  let minimumContrast = Infinity;
  async function contrast() {
    return page.evaluate(() => {
      const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      function luminance(element, property, base) {
        ctx.fillStyle = base;
        ctx.fillRect(0, 0, 1, 1);
        ctx.fillStyle = getComputedStyle(element)[property];
        ctx.fillRect(0, 0, 1, 1);
        const rgb = [...ctx.getImageData(0, 0, 1, 1).data]
          .slice(0, 3)
          .map((v) => v / 255)
          .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
        return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
      }
      const pairs = [
        ['.ia-module h2', '.ia-module'],
        ['.ia-module header small', '.ia-module'],
        ['.ia-nodes a', '.ia-module'],
        ['.ia-modes [aria-pressed=true]', '.ia-modes [aria-pressed=true]'],
      ];
      const module = document.querySelector('.ia-module');
      function token(name, prop, value) {
        const el = document.createElement('span');
        el.style[prop] = 'var(' + name + ')';
        module.append(el);
        const result = luminance(el, prop, value);
        el.remove();
        return result;
      }
      const surface = getComputedStyle(module).backgroundColor;
      const code = document.createElement('span');
      code.style.backgroundColor = 'var(--code-bg)';
      module.append(code);
      const codeBg = getComputedStyle(code).backgroundColor;
      code.remove();
      const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const tokenPairs = [
        ...['--code-text', '--code-muted', '--code-mint', '--code-peach'].map((name) => [
          name,
          '--code-bg',
          codeBg,
        ]),
        ...[
          '--surface',
          '--surface-muted',
          '--primary-soft',
          '--success-soft',
          '--warning-soft',
          '--danger-soft',
        ].flatMap((bg) => ['--text', '--text-secondary'].map((fg) => [fg, bg, surface])),
        ['--on-primary', '--primary', surface],
      ];
      const tokenRatios = tokenPairs.map(([fg, bg, base]) =>
        ratio(token(fg, 'color', base), token(bg, 'backgroundColor', base)),
      );
      return Math.min(
        ...tokenRatios,
        ...pairs.map(([f, b]) => {
          const el = document.querySelector(f),
            bg = document.querySelector(b),
            surface = getComputedStyle(document.querySelector('.ia-module')).backgroundColor;
          const a = luminance(el, 'color', surface),
            c = luminance(bg, 'backgroundColor', surface);
          return (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05);
        }),
      );
    });
  }
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [390, 844],
    [320, 720],
  ]) {
    await page.setViewport({ width, height });
    for (const palette of ['emerald', 'indigo'])
      for (const theme of ['light', 'dark']) {
        await page.evaluate(
          (p, t) => {
            window.csAppearance.setPalette(p);
            window.csAppearance.setTheme(t);
            document.documentElement.dataset.motion = 'reduce';
          },
          palette,
          theme,
        );
        await fits();
        await inspectMetrics();
        const ratio = await contrast();
        assert.ok(ratio >= 4.5, [width, palette, theme, ratio]);
        minimumContrast = Math.min(minimumContrast, ratio);
        if (
          (width === 1440 && palette === 'emerald' && theme === 'light') ||
          (width === 390 && palette === 'indigo' && theme === 'dark')
        )
          await shot('hub-' + width + '-' + palette + '-' + theme);
      }
  }
  await page.setViewport({ width: 1440, height: 900 });
  for (const palette of await page.evaluate(() => window.csAppearance.paletteIds)) {
    for (const theme of ['light', 'dark']) {
      await page.evaluate(
        (p, t) => {
          window.csAppearance.setPalette(p);
          window.csAppearance.setTheme(t);
        },
        palette,
        theme,
      );
      const measured = await contrast();
      assert.ok(measured >= 4.5, JSON.stringify({ palette, theme, measured }));
      minimumContrast = Math.min(minimumContrast, measured);
    }
  }
  console.log('Contrast across all nine palettes and both themes:', minimumContrast.toFixed(2));
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.setViewport({ width: 390, height: 844 });
  await go('/learn');
  await page.waitForSelector('[data-tour-ready="home"]');
  for (const anchor of ['home-hero', 'home-trail', 'home-interactions', 'home-tools']) {
    await page.waitForSelector('[data-tour="' + anchor + '"]', { visible: true });
  }
  await page.waitForSelector('.home-explore a[href="/path"]');
  await fits();
  await click('#onboarding-trigger');
  await button('新手指南');
  await button('重新体验首页导览');
  await button('开始导览（约 30 秒）');
  for (const target of ['home-hero', 'home-trail', 'home-interactions', 'home-tools']) {
    await page.waitForSelector('dialog[open][data-tour-target="' + target + '"]');
    await button(target === 'home-tools' ? '完成导览' : '下一步', 'dialog[open]');
  }
  for (const path of ['/school', '/projects', '/reviews', '/profile']) {
    await go(path);
    await page.waitForSelector('#main h1');
    await fits();
  }
  await button('课外拓展');
  await contents('与正式代码检查通关独立统计');
  await page.keyboard.down('Control');
  await page.keyboard.press('k');
  await page.keyboard.up('Control');
  await page.waitForSelector('[cmdk-input]');
  assert.ok(
    await page.$$eval('[cmdk-item]', (items) => items.some((i) => i.textContent.includes('从零做网站'))),
  );
  assert.ok(expectedFailures.some(([p, s]) => p.endsWith('/skip-unlock') && s === 422));
  assert.ok(expectedFailures.some(([p, s]) => p.endsWith('/progress') && s === 409));
  assert.deepEqual(errors, []);
  console.log(
    '300 XP, refresh persistence, 16 viewport/theme combinations, regression pages, zero unexpected console errors.',
  );
  await page.keyboard.press('Escape');
  await play(lessons[1], { width: 320 });
  assert.equal((await state()).profile.xp, 400);
  await play(lessons[0], { width: 390, replay: true });
  assert.equal((await state()).profile.xp, 400);
  assert.deepEqual(errors, []);
  console.log('All four lessons completed. Replaying the first preserved 400 XP.');
  // Verify confirmed draft recovery in account mode on a new loopback-only database.
  await page.goto('about:blank');
  const exited = once(backend, 'exit');
  backend.kill();
  await exited;
  const publicDirectory = join(data, 'account-mode');
  await mkdir(publicDirectory);
  const publicServer = launchBackend(publicDirectory, {
    CS_PUBLIC: 'true',
    CS_RUNNER_MODE: 'docker_only',
    CS_INITIAL_ADMIN_PASSWORD: randomUUID(),
    CS_JWT_SECRET: randomBytes(48).toString('base64'),
  });
  await waitReady(app + '/api/v1/auth/config', publicServer);
  const db = new DatabaseSync(join(publicDirectory, 'codesomething.db'));
  try {
    db.prepare(
      "INSERT INTO users(id,username,email,password_hash,role,status,created_at,updated_at) VALUES(?,?,?,?,'ROLE_STUDENT','active',datetime('now'),datetime('now'))",
    ).run(
      randomUUID(),
      'academy-fixture',
      'academy@example.test',
      '$2a$10$tfHzzwil3EGDD.ycDfrY2eBWQ.arEXM13ZJT4mPo/sAe69eHqQvxO',
    );
  } finally {
    db.close();
  }
  const context = await browser.createBrowserContext(),
    student = await context.newPage();
  await student.setViewport({ width: 1024, height: 768 });
  await student.goto(app + academyPath);
  await student.waitForSelector('input[name=username]');
  await student.type('input[name=username]', 'academy-fixture');
  await student.type('input[name=password]', 'Academy-QA-Student-27');
  await student.click('button[type=submit]');
  await student.waitForSelector('.ia-map');
  assert.equal(await student.$eval('.ia-stats dd', (e) => e.textContent), '0');
  const opening = student.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().endsWith('/browser-workspaces') && r.ok(),
  );
  await student.goto(app + modules[0].bridge);
  const opened = await opening,
    draft = await opened.json(),
    auth = opened.request().headers().authorization;
  const key = JSON.parse(opened.request().postData()).clientKey;
  const draftUrl = app + '/api/v1/browser-workspaces/' + draft.id;
  const headers = {
    Authorization: auth,
    'X-CS-Workspace-Authorization': 'Bearer ' + key,
    'Content-Type': 'application/json',
  };
  const legacy =
    'import com.sun.net.httpserver.HttpServer;\nclass TaskServer { public static void main(String[] a) throws Exception { HttpServer.create().start(); } }';
  const written = await fetch(draftUrl + '/draft', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      expectedRevision: draft.revision,
      files: { 'TaskServer.java': legacy },
    }),
  });
  assert.ok(written.ok, 'seeding isolated student draft ' + written.status);
  const reopened = student.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().endsWith('/browser-workspaces') && r.ok(),
  );
  await student.reload();
  headers.Authorization = (await reopened).request().headers().authorization;
  const selector = '.workspace-starter-notice button';
  const reset = student.locator(selector);
  await reset.wait();
  await student.waitForSelector('.code-editor-area .monaco-editor', { visible: true });
  await student.waitForSelector('.editor-loading-overlay', { hidden: true });
  const box = await student.evaluate(() => {
    const bounds = (selector) => document.querySelector(selector).getBoundingClientRect();
    const toolbar = bounds('.workspace-toolbar'),
      notice = bounds('.workspace-starter-notice');
    const run = bounds('.workspace-primary-actions .button.primary'),
      editor = bounds('.code-editor-area');
    return {
      toolbarGap: notice.top - toolbar.bottom,
      runGap: notice.top - run.bottom,
      editorHeight: editor.height,
      intersects:
        notice.left < run.right &&
        notice.right > run.left &&
        notice.top < run.bottom &&
        notice.bottom > run.top,
    };
  });
  assert.ok(box.toolbarGap >= -1 && !box.intersects && box.editorHeight >= 180, JSON.stringify(box));
  geometry.spacing.push(box);
  await student.screenshot({ path: join(evidence, 'legacy-draft-recovery.png') });
  let nativeDialogs = 0;
  student.on('dialog', (dialog) => {
    nativeDialogs++;
    void dialog.dismiss();
  });
  await reset.click();
  await student.waitForSelector('[role="dialog"]', { visible: true });
  const readDraft = async () => {
    const r = await fetch(draftUrl, { headers });
    assert.equal(r.status, 200);
    return r.json();
  };
  const content = (draft, path) => draft.files.find((file) => file.path === path)?.content;
  await student.keyboard.press('Escape');
  await student.waitForFunction((selector) => document.activeElement.matches(selector), {}, selector);
  assert.equal(content(await readDraft(), 'TaskServer.java'), legacy);
  await reset.click();
  const saving = student.waitForResponse((r) => r.url() === draftUrl + '/draft' && r.ok());
  await student.locator('[role="dialog"] .button.primary').click();
  await saving;
  const restored = await readDraft();
  assert.match(content(restored, 'TaskServer.java'), /System\.out\.println/);
  assert.doesNotMatch(content(restored, 'TaskServer.java'), /HttpServer/);
  assert.deepEqual(restored.files.map((file) => file.path), ['TaskServer.java']);
  assert.equal(nativeDialogs, 0);
  await student.waitForFunction(() =>
    document.activeElement.matches('.workspace-primary-actions .button.primary'),
  );
  console.log(
    'Geometry:',
    JSON.stringify({
      spacing: geometry.spacing,
      minimumPadding: Math.min(...geometry.padding),
      minimumStatGap: Math.min(...geometry.stats),
      maximumHeaderHeight: Math.max(...geometry.headers),
      minimumDockBottomGap: Math.min(...geometry.dock.map((box) => box.viewport - box.bottom)),
      oneClick: geometry.oneClick,
      minimumContrast,
    }),
  );
  assert.equal(restored.revision, (await written.json()).revision + 1);
  console.log(
    'Authenticated student isolated from local XP. Legacy draft preserved on cancel; confirmed starter saved at next revision.',
  );
  await context.close();
} finally {
  if (browser) await browser.close();
  for (const child of processes.reverse())
    if (child.exitCode === null && child.signalCode === null) {
      const stopped = once(child, 'exit');
      child.kill();
      await stopped;
    }
  const actual = await realpath(data);
  if (dirname(actual) === (await realpath(tmpdir())) && actual === resolve(data))
    await rm(actual, { recursive: true, force: true });
}
