import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, mkdir, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';

const system = fileURLToPath(new URL('../../../../', import.meta.url));
const frontend = join(system, 'frontend');
const evidence = process.env.CS_WEBSITE_PATH_OUTPUT || join(system, 'docs/acceptance/website-path');
const tempRoot = await realpath(tmpdir());
const data = await mkdtemp(join(tempRoot, 'maqibu-website-path-'));
const children = [];
const require = createRequire(import.meta.url);
const driver = process.env.CS_PUPPETEER_CORE
  || 'D:/Document/codex/杂项/skill-workbench/video-browser-runtime/node_modules/hyperframes/node_modules/puppeteer-core';
const palettes = ['emerald', 'indigo', 'terracotta', 'ocean', 'graphite', 'forest', 'rose', 'amber', 'cupcake-synthwave'];
const projects = ['backend-foundations', 'sql-foundations', 'boot-foundations', 'task-manager', 'collaboration', 'tlias', 'independent'];
const mainRoutes=['/learn/web-basics','/projects/backend-foundations','/projects/sql-foundations','/learn/task-manager/1.0/a-read',
  '/learn/task-manager/1.0/a-create','/learn/task-manager/1.0/a-update-delete','/projects/task-manager?tab=website',
  '/projects/collaboration','/projects/tlias','/portfolio'];
const disclosures=async(page,open)=>page.$$eval('.website-stage-details', (items,open)=>items.forEach(item=>{item.open=open}),open);
const results = { scenarios: [], contrasts: [], routes: [], legacyRoutes: [], cleanup: {} };
let browser;

async function port() {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const number = server.address().port;
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return number;
}

function start(binary, args, cwd, env) {
  const child = spawn(binary, args, { cwd, env: { ...process.env, ...env }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  child.output = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { child.output = (child.output + chunk).slice(-5000); });
  return child;
}

async function ready(url, child) {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (child.exitCode !== null) break;
    if (await fetch(url).then(response => response.ok).catch(() => false)) return;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw Error('Test service did not start at ' + url + '\n' + child.output);
}

async function pathSize(path) {
  const info = await stat(path);
  if (!info.isDirectory()) return info.size;
  const children = await readdir(path);
  return (await Promise.all(children.map(name => pathSize(join(path, name))))).reduce((total, value) => total + value, 0);
}

async function contrast(page, palette, theme) {
  return page.evaluate(({ palette, theme }) => {
    document.documentElement.dataset.motion = 'reduce';
    document.documentElement.dataset.palette = palette;
    document.documentElement.dataset.theme = theme;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    function rgba(color) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    }
    function composite([r, g, b, alpha], base) {
      return [r, g, b].map((value, index) => value * alpha + base[index] * (1 - alpha));
    }
    function luminance(channels) {
      const [r, g, b] = channels.map(channel => {
        const x = channel / 255;
        return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      });
      return .2126 * r + .7152 * g + .0722 * b;
    }
    const samples = [];
    for (const element of document.querySelectorAll('.website-path *')) {
      if (element.closest('.sr-only, [hidden]') || !element.getClientRects().length) continue;
      const text = [...element.childNodes].filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent).join('').trim();
      if (!text && !element.matches('#lens-task-title')) continue;
      const chain = [];
      for (let parent = element; parent; parent = parent.parentElement) chain.unshift(parent);
      const background = chain.reduce((base, part) => composite(rgba(getComputedStyle(part).backgroundColor), base), [255, 255, 255]);
      const ink = element.matches('#lens-task-title') ? getComputedStyle(element, '::placeholder').color : getComputedStyle(element).color;
      const foreground = composite(rgba(ink), background);
      const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
      samples.push({ ratio: (values[0] + .05) / (values[1] + .05), text: text || '新任务标题占位文字', selector: element.className });
    }
    return { palette, theme, samples: samples.length, lowest: samples.sort((a, b) => a.ratio - b.ratio).slice(0, 3) };
  }, { palette, theme });
}

try {
  const { default: puppeteer } = await import(pathToFileURL(require.resolve(driver)).href);
  const backendPort = await port();
  const frontendPort = await port();
  const app = 'http://127.0.0.1:' + frontendPort;
  const source = 'http://127.0.0.1:' + backendPort;
  const java = process.env.CS_JAVA_HOME ? join(process.env.CS_JAVA_HOME, 'bin/java') : 'C:/Program Files (x86)/jdk/jdk21/bin/java.exe';
  const jar = process.env.CS_TEST_BACKEND_JAR || 'backend/target/codesomething-backend-0.12.0.jar';
  const backend = start(java, ['-jar', jar], system, {
    CS_PUBLIC: 'true', CS_DATA_DIRECTORY: data, CS_BACKEND_PORT: String(backendPort), CS_RUNNER_ENABLED: 'false',
    CS_RUNNER_MODE: 'docker_only', CS_FRONTEND_ORIGIN: app, CS_INITIAL_ADMIN_PASSWORD: randomUUID(),
    CS_JWT_SECRET: randomBytes(48).toString('base64'),
  });
  await ready(source + '/api/v1/auth/config', backend);
  const front = start(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(frontendPort), '--strictPort'], frontend, { CS_BACKEND_URL: source });
  await ready(app + '/api/v1/auth/config', front);

  const db = new DatabaseSync(join(data, 'codesomething.db'));
  try {
    const insert = db.prepare("INSERT INTO users(id,username,email,password_hash,role,status,created_at,updated_at) VALUES(?,?,?,?,'ROLE_STUDENT','active',datetime('now'),datetime('now'))");
    for (const name of ['website-fixture', 'website-other']) {
      insert.run(randomUUID(), name, name + '@example.test', '$2a$10$tfHzzwil3EGDD.ycDfrY2eBWQ.arEXM13ZJT4mPo/sAe69eHqQvxO');
    }
  } finally {
    db.close();
  }

  browser = await puppeteer.launch({
    executablePath: process.env.CS_CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
  });
  results.browser = await browser.version();
  await mkdir(evidence, { recursive: true });
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const network = [];
  let authorization;
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    network.push(path);
    if (request.url().startsWith(app + '/api/v1/')) {
      authorization = request.headers().authorization || authorization;
    }
  });
  const defaultViewport = { width: 1440, height: 900 };
  await page.setViewport(defaultViewport);
  const open = async (path, selector) => {
    await page.goto(app + path);
    try {
      await page.waitForSelector(selector, { visible: true });
    } catch (error) {
      const heading = await page.evaluate(() => document.querySelector('h1')?.innerText || document.title);
      throw new Error('Opening ' + path + ' ended at ' + page.url() + ' (' + heading + ')', { cause: error });
    }
  };
  const waitText = (selector, value) => page.waitForFunction((selector, value) =>
    document.querySelector(selector)?.textContent.includes(value), {}, selector, value);
  const click = selector => page.locator(selector).click();
  const sidebar = async href => {
    if (await page.$eval('.mobile-menu', toggle => toggle.getClientRects().length > 0)) {
      await click('.mobile-menu[aria-expanded="false"]');
    }
    await click('#site-sidebar nav a[href="' + href + '"]');
    await page.waitForFunction(href => location.pathname === href, {}, href);
  };
  const fits = async () => {
    const sizes = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(sizes[0] <= sizes[1], 'Page overflows: ' + sizes.join(' > '));
  };
  const capture = async (file, fullPage = false) => {
    await page.screenshot({ path: join(evidence, file + '.png'), fullPage });
  };
  const readyStart = async () => {
    await waitText('.website-start a', '从第 1 步开始');
    await page.waitForFunction(() => !document.querySelector('.website-start p')?.textContent.includes('正在'));
  };

  await open('/path', 'input[name=username]');
  await page.type('input[name=username]', 'website-fixture');
  await page.type('input[name=password]', 'Academy-QA-Student-27');
  const login = page.waitForResponse(response => response.url() === app + '/api/v1/auth/login' && response.ok());
  await click('button[type=submit]');
  const { token } = await (await login).json();
  assert.ok(token);
  await readyStart();
  const accountRequest = async (path, method = 'GET', body) => {
    const response = await fetch(app + '/api/v1' + path, {
      method, headers: { Authorization: authorization || 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.ok(response.ok, path + ': ' + response.status);
    return response.json();
  };
  assert.equal(await page.$$eval('.website-milestones [data-state="待解锁"]', nodes => nodes.length), 6);
  assert.equal(await page.$eval('.website-start a', link => link.pathname), '/learn/web-basics');

  for (const viewport of [defaultViewport, { width: 390, height: 844, isMobile: true, hasTouch: true }]) {
    await page.setViewport(viewport);
    for (const palette of ['emerald', 'ocean']) {
      for (const theme of ['light', 'dark']) {
        await open('/path', '.website-tools button');
        await readyStart();
        await page.evaluate(({ palette, theme }) => {
          document.documentElement.dataset.palette = palette;
          document.documentElement.dataset.theme = theme;
        }, { palette, theme });
        await click('.website-tools button');
        await page.waitForSelector('.website-lens', {visible: true});
        await fits();
        assert.match(await page.$eval('.lens-request code', node => node.textContent), /GET \/api\/tasks$/);
        assert.equal(await page.$$eval('.lens-table tr[data-hit=true]', nodes => nodes.length), 2);
        await click('.lens-refresh');
        await waitText('.lens-feedback', '已读取 2 条任务');
        const input = '#lens-task-title';
        await page.focus(input);
        await page.keyboard.press('Enter');
        await page.waitForSelector('#lens-title-error');
        const title = '做我的第一个网页';
        await page.type(input, title);
        await page.keyboard.press('Enter');
        await waitText('.lens-feedback', '已添加任务');
        assert.match(await page.$eval('.lens-request-body code', node => node.textContent), /做我的第一个网页/);
        assert.equal(await page.$eval('.lens-task-list li:last-child span', node => node.textContent), title);
        assert.match(await page.$eval('.lens-layer:nth-child(3) pre', node => node.textContent), /INSERT INTO tasks/);
        const checkbox = '.lens-task-list li:last-child input';
        await page.focus(checkbox);
        await page.keyboard.press('Space');
        await waitText('.lens-request code', 'PATCH /api/tasks/3');
        assert.equal(await page.$eval(checkbox, node => node.checked), true);
        assert.equal(await page.$eval('.lens-task-list li:last-child span', node => getComputedStyle(node).textDecorationLine), 'line-through');
        assert.match(await page.$eval('.lens-code-line[data-hit=true]', node => node.textContent), /tasks.update/);
        assert.match(await page.$eval('.lens-table tr[data-hit=true]', node => node.textContent), /3.*已完成/);
        if (palette === 'emerald' && theme === 'light' && viewport.width === 1440) await capture('desktop-toggle-emerald-light');
        await page.keyboard.press('Space');
        assert.equal(await page.$eval(checkbox, node => node.checked), false);
        await click('.lens-missing');
        await waitText('.lens-feedback', '找不到该任务 · 404');
        await waitText('.lens-request code', 'GET /api/tasks/99');
        assert.match(await page.$eval('.lens-code-line[data-hit=true]', node => node.textContent), /notFound/);
        assert.equal(await page.$$eval('.lens-table tr[data-hit=true]', nodes => nodes.length), 0);
        assert.equal(await page.$$eval('.lens-task-list li', nodes => nodes.length), 3);
        await fits();
        await page.evaluate(() => scrollTo(0, 0));
        await capture('path-' + viewport.width + '-' + palette + '-' + theme, viewport.width === 390);
        await click('.lens-refresh');
        await waitText('.lens-feedback', '已读取 3 条任务');
        assert.equal(await page.$$eval('.lens-table tr[data-hit=true]', nodes => nodes.length), 3);
        results.scenarios.push({ viewport: [viewport.width, viewport.height], palette, theme, demo: 'GET, POST, PATCH, 404' });

        await page.keyboard.press('Escape');
        await page.waitForSelector('.website-lens', {hidden: true});
        const entries = await page.$$eval('.website-station-actions a.button',
          links => links.map(link => link.getAttribute('href')));
        assert.deepEqual(entries,mainRoutes);
        assert.equal(await page.$$eval('.website-stage-grid', nodes => nodes.length), 3);
        assert.equal(await page.$('.website-map [role=dialog]'), null);
        await disclosures(page,true);
        assert.ok(await page.$('.website-stage-details[open] .journey-directory'));
        await fits();
        await disclosures(page,false);
        await sidebar('/projects');
        await page.waitForSelector('.project-grid', { visible: true });
        await fits();
        assert.deepEqual(await page.$$eval('.project-grid .project-directory-links > a', links => links.map(link => link.pathname)), projects.map(slug => '/projects/' + slug));
        await sidebar('/learn');
        await page.waitForSelector('.home-explore a[href="/path"]', { visible: true });
        if (await page.$('dialog[open][data-onboarding-tour]')) await page.keyboard.press('Escape');
        await fits();
        assert.equal(await page.$$eval('.home-explore a[href="/path"]', nodes => nodes.length), 1);
        assert.equal(await page.$('.home-explore .ia-entry'), null);
      }
    }
  }
  assert.ok(!network.some(path => path.startsWith('/api/tasks')), 'The demo must stay inside the browser');

  await page.setViewport(defaultViewport);
  await open('/path', '.website-tools button');
  await readyStart();
  await disclosures(page,true);
  await page.click('.website-evidence summary');
  for (const palette of palettes) for (const theme of ['light', 'dark']) results.contrasts.push(await contrast(page, palette, theme));
  const below = results.contrasts.filter(result => result.lowest[0].ratio < 4.5);
  assert.ok(!below.length, 'Below 4.5:1: ' + JSON.stringify(below.map(({ palette, theme, lowest }) => ({ palette, theme, lowest: lowest[0] }))));
  await page.evaluate(() => { document.documentElement.dataset.palette = 'emerald'; document.documentElement.dataset.theme = 'light'; scrollTo(0, 0); });
  await capture('desktop-map-expanded', true);

  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.evaluate(() => { document.documentElement.dataset.motion = 'reduce'; });
  await click('.website-tools button');
  await page.waitForSelector('.website-lens', {visible: true});
  await click('.lens-missing');
  await waitText('.lens-feedback', '找不到该任务 · 404');
  assert.equal(await page.$eval('.website-lens', node =>
    node.getAnimations({ subtree: true }).length), 0);
  await page.keyboard.press('Escape');
  await page.waitForSelector('.website-lens', {hidden: true});

  for (const viewport of [defaultViewport, { width: 390, height: 844, isMobile: true, hasTouch: true }]) {
    await page.setViewport(viewport);
    for (const route of mainRoutes) {
      await page.waitForSelector('.website-map');
      await click('.website-station-actions a[href="' + route + '"]');
      await page.waitForFunction(route => location.pathname + location.search === route && !document.querySelector('.website-path') && !!document.querySelector('#main h1'), {},route);
      assert.doesNotMatch(await page.$eval('#main h1', node => node.textContent), /这个页面不存在/);
      results.routes.push({width:viewport.width,route});
      await page.evaluate(() => history.back());
      await page.waitForSelector('.website-map');
    }
  }

  console.log('Passed the viewport, contrast and project route checks.');
  const legacy = {
    '/learn/foundations': '.ia-map',
    '/learn/foundations/placement': '#main h1',
    '/learn/foundations/lesson/http-01-request-lifecycle': '[data-step]',
    '/learn/foundations/skip/http': '[data-quiz]',
  };
  for (const [path, marker] of Object.entries(legacy)) {
    await open(path, marker);
    assert.equal(new URL(page.url()).pathname, path);
    results.legacyRoutes.push(path);
  }

  console.log('Legacy route URLs work.');
  await page.setViewport(defaultViewport);
  await open('/projects', '.project-grid');
  await capture('project-library-order', true);
  await click('.layout-toggle button[aria-label="卡片布局"]');
  await page.waitForSelector('.project-grid:not(.project-list)');
  await click('button[aria-controls="project-lessons-backend-foundations"]');
  await page.waitForSelector('#project-lessons-backend-foundations .journey-directory', { visible: true });
  await page.type('input[placeholder="搜索项目或技术…"]', 'MyBatis');
  assert.deepEqual(await page.$$eval('.project-grid .project-directory-links a', links => links.map(link => link.pathname)), ['/projects/tlias']);
  await page.$eval('input[placeholder="搜索项目或技术…"]', input => input.focus());
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  await page.keyboard.press('Backspace');
  await click('.segmented button:nth-child(4)');
  assert.deepEqual(await page.$$eval('.project-grid .project-directory-links a', links => links.map(link => link.pathname)), ['/projects/collaboration', '/projects/tlias']);
  await page.reload();
  await page.waitForSelector('.project-grid [aria-label*="收藏"]');
  await click('.project-grid [aria-label*="收藏"]');
  await click('.segmented button:last-child');
  await page.waitForSelector('.project-grid a[href="/projects/backend-foundations"]');
  assert.deepEqual(await page.$$eval('.project-grid .project-directory-links a', links => links.map(link => link.pathname)), ['/projects/backend-foundations']);

  console.log('Project library tools work.');
  const fresh = await accountRequest('/learning/continue');
  assert.equal(fresh.session, null);
  const saved = await accountRequest('/learning/sessions/local', 'PUT', {
    courseId: 'boot-foundations', courseVersion: '1.0.0', stageId: 'boot-start', step: 'report', expectedRevision: 0,
  });
  assert.equal(saved.stageId, 'boot-start');
  await open('/path', '.website-start');
  await waitText('.website-start a', '继续搭建我的网站');
  const resume = await page.$eval('.website-start a', link => link.pathname + '?' + new URL(link.href).searchParams.get('tab'));
  assert.equal(resume, '/learn/boot-foundations/1.0/boot-start?检查报告');
  assert.equal(await page.$$eval('.website-milestones [data-state="已点亮"]', nodes => nodes.length), 0);
  assert.match(await page.$eval('.website-milestones li:nth-child(4)', node => node.textContent), /进行中/);
  await open('/learn', '.home-explore a[href="/path"]');
  await waitText('.home-explore', '继续搭建我的网站');
  assert.ok(await page.$('.home-explore a[href^="/learn/boot-foundations/1.0/boot-start"]'));
  await page.$eval('.home-explore', element => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await capture('home-resume');
  results.accountResume = resume;

  const secondContext = await browser.createBrowserContext();
  const second = await secondContext.newPage();
  await second.goto(app + '/path');
  await second.waitForSelector('input[name=username]');
  await second.type('input[name=username]', 'website-other');
  await second.type('input[name=password]', 'Academy-QA-Student-27');
  await second.locator('button[type=submit]').click();
  await second.waitForFunction(() => document.querySelector('.website-start a')?.textContent.includes('从第 1 步开始'));
  await second.waitForFunction(()=>document.querySelectorAll('.website-milestones [data-state="待解锁"]').length===6);
  await secondContext.close();
  results.noCrossAccountProgress = true;
  assert.deepEqual(errors, []);
  results.status = 'passed';
  const minimum = Math.min(...results.contrasts.map(result => result.lowest[0].ratio));
  console.log('PASS ' + results.scenarios.length + ' Chromium scenarios, ' + results.routes.length
    + ' project route clicks, four legacy URLs, authentic learning cursor, account isolation and minimum contrast ' + minimum.toFixed(2) + ':1.');
} finally {
  if (browser) await browser.close();
  for (const child of children.reverse()) {
    if (child.exitCode === null && child.signalCode === null && child.pid) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
  }
  const actual = await realpath(data);
  assert.equal(actual, resolve(data));
  assert.equal(dirname(actual), tempRoot);
  const bytes = await pathSize(actual);
  console.log('Removing test directory ' + actual + ' (' + bytes + ' bytes)');
  results.cleanup = { directory: actual, bytes };
  if (results.status === 'passed') await writeFile(join(evidence, 'results.json'), JSON.stringify(results, null, 2) + '\n');
  await rm(actual, { recursive: true, force: true });
}
