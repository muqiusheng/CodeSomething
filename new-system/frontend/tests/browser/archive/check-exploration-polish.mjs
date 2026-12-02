import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const app = process.env.CS_EXPLORATION_URL || 'http://127.0.0.1:5778';
const output = fileURLToPath(new URL('../../../../docs/acceptance/exploration-polish/', import.meta.url));
const driver = process.env.CS_PUPPETEER_CORE ||
  'D:/Document/codex/杂项/skill-workbench/video-browser-runtime/node_modules/hyperframes/node_modules/puppeteer-core';
const {launch} = createRequire(import.meta.url)(driver);
const browser = await launch({
  executablePath: process.env.CS_CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const result = {browser: await browser.version(), viewports: [], contrast: [], palettes: [], onboarding: [], errors: []};
let onboardingRequests = 0;
const page = await browser.newPage();
const modal = '.workshop-exercise-modal';
const themePalettes = ['emerald', 'indigo', 'terracotta', 'ocean', 'graphite', 'forest', 'rose', 'amber', 'cupcake-synthwave'];
let environmentReady = false;
let context = '';
let width = 1440;
let theme = 'light';
let tag = '';
await mkdir(output, {recursive: true});
page.setDefaultTimeout(15000);
page.on('pageerror', error => result.errors.push({context, issue: error.message}));
page.on('console', message => {
  if (message.type() === 'error') result.errors.push({context, issue: message.text()});
});
page.on('requestfailed', request => {
  if (request.url().startsWith(app + '/api/')) {
    result.errors.push({context, issue: request.failure()?.errorText, route: new URL(request.url()).pathname});
  }
});
page.on('response', response => {
  if (!response.url().startsWith(app + '/api/')) return;
  const route = new URL(response.url()).pathname;
  if (route === '/api/v1/onboarding') result.onboarding.push({context, status: response.status(), method: response.request().method()});
  if (response.status() >= 400) result.errors.push({context, issue: response.status(), route});
});
await page.setRequestInterception(true);
page.on('request', request => {
  if (request.url() === app + '/api/v1/onboarding' && request.method() === 'GET') onboardingRequests++;
  if (environmentReady && request.method() === 'GET' && request.url() === app + '/api/v1/sql/environment') {
    return request.respond({status: 200, contentType: 'application/json',
      body: JSON.stringify({status: 'ready', message: '教学数据库已就绪', version: '8.4.0'})});
  }
  return request.continue();
});

async function appearance(palette = 'emerald') {
  await page.evaluate((theme, palette) => {
    window.csAppearance.setPalette(palette);
    window.csAppearance.setTheme(theme);
  }, theme, palette);
  await page.waitForFunction((theme, palette) =>
    document.documentElement.dataset.theme === theme && document.documentElement.dataset.palette === palette, {}, theme, palette);
}

async function open(path, selector) {
  context = tag + ' ' + path;
  await page.goto(app + path, {waitUntil: 'networkidle0'});
  await page.waitForSelector(selector, {visible: true});
  await appearance();
  const geometry = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  assert.ok(geometry[0] <= geometry[1] + 1, context + ' horizontal overflow: ' + geometry);
}

async function shot(name, selector) {
  if (selector) await page.$eval(selector, element => element.scrollIntoView({block: 'center', behavior: 'instant'}));
  await page.screenshot({path: join(output, tag + '-' + name + '.png')});
}

async function control(root, label, variant) {
  const handle = await page.waitForFunction((root, label) =>
    [...document.querySelectorAll(root + ' :is(button,a)')].find(element =>
      element.getClientRects().length && element.textContent.includes(label)), {}, root, label);
  const element = handle.asElement();
  if (variant) assert.ok(await element.evaluate((node, variant) => node.classList.contains(variant), variant), label);
  return element;
}

async function contrast(name, selector, minimum = 4.5, palette = 'emerald', bucket = result.contrast) {
  const data = await page.$eval(selector, (element, name) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const painter = canvas.getContext('2d', {willReadFrequently: true});
    function rgba(value) {
      painter.clearRect(0, 0, 1, 1);
      painter.fillStyle = value;
      painter.fillRect(0, 0, 1, 1);
      return [...painter.getImageData(0, 0, 1, 1).data].map(value => value / 255);
    }
    function over(front, back) {
      return front.slice(0, 3).map((channel, index) => channel * front[3] + back[index] * (1 - front[3])).concat(1);
    }
    function luminance(color) {
      const linear = color.slice(0, 3).map(value =>
        value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
      return linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722;
    }
    const chain = [];
    for (let node = element; node; node = node.parentElement) chain.unshift(getComputedStyle(node));
    let background = [1, 1, 1, 1];
    for (const style of chain) background = over(rgba(style.backgroundColor), background);
    const style = getComputedStyle(element);
    const light = [luminance(over(rgba(style.color), background)), luminance(background)].sort((a, b) => b - a);
    return {
      name, foreground: style.color, background: background.slice(0, 3).map(value => Math.round(value * 255)),
      opacity: chain.reduce((opacity, style) => opacity * Number(style.opacity), 1),
      ratio: (light[0] + .05) / (light[1] + .05),
    };
  }, name);
  bucket.push({width, theme, palette, minimum, ...data});
  assert.ok(data.opacity === 1 && data.ratio >= minimum, JSON.stringify({context, ...data, minimum}));
}

async function equalBottom(left, right) {
  const bottoms = await page.evaluate((left, right) =>
    [left, right].map(selector => document.querySelector(selector).getBoundingClientRect().bottom), left, right);
  assert.ok(Math.abs(bottoms[0] - bottoms[1]) <= 1, context + ' unequal bottoms: ' + bottoms);
  return bottoms;
}

async function showSqlModal(stage) {
  if (width < 769) await (await control('.sql-pane-switch', '学习内容')).click();
  await page.focus('.embedded-practice-launch');
  await page.keyboard.press('Enter');
  await page.waitForSelector(modal + ' .embedded-exercise', {visible: true});
  await page.waitForFunction(selector => getComputedStyle(document.querySelector(selector)).opacity === '1', {}, modal);
  const geometry = await page.$eval(modal, element => {
    const rect = element.getBoundingClientRect();
    const body = element.querySelector('.workshop-exercise-body');
    const footer = element.querySelector('.workshop-exercise-footer');
    const before = footer.getBoundingClientRect().top;
    body.scrollTop = body.scrollHeight;
    const after = footer.getBoundingClientRect().top;
    body.scrollTop = 0;
    return {
      height: rect.height, overflow: element.scrollWidth - element.clientWidth, footerBottom: footer.getBoundingClientRect().bottom,
      viewportHeight: innerHeight, footerStable: before === after, bodyScrolls: body.scrollHeight > body.clientHeight,
    };
  });
  assert.ok(geometry.height <= geometry.viewportHeight * .85 + 1 && geometry.footerBottom <= geometry.viewportHeight);
  assert.ok(geometry.footerStable && geometry.overflow <= 1, JSON.stringify(geometry));
  await control(modal, '回到编辑器写代码', 'secondary');
  const check = await control(modal, '检查这一步', 'primary');
  assert.equal(await page.$$eval(modal + ' .button.primary', nodes => nodes.length), 1);
  if (stage === 'sql-read') {
    for (const [group, label] of [['WHERE', 'completed = 0'], ['ORDER BY id', '降序 DESC'], ['LIMIT', '2']]) {
      await (await control(modal + ' [aria-label="' + group + '"]', label)).click();
    }
    await page.click(modal + ' [data-choice="last"]');
    assert.ok(await check.evaluate(element => !element.disabled));
    await contrast('微演练主按钮', modal + ' .button.primary');
    await page.$eval(modal + ' .workshop-exercise-body', element => { element.scrollTop = 0; });
    await shot('sql-filter-modal');
    await check.click();
    await page.waitForFunction(dialog => document.querySelector(dialog + ' .embedded-exercise > [role=status]').textContent.length, {}, modal);
  } else {
    const line = modal + ' button[data-line="2"]';
    const box = await page.$eval(line, element => {
      const {x, y, width, height} = element.getBoundingClientRect();
      return {x: x + width / 2, y: y + height / 2};
    });
    await page.mouse.move(box.x, box.y);
    const initial = await page.$eval(line, element => ({
      selected: element.getAttribute('aria-pressed'),
      active: element.closest('.ia-line').dataset.active,
      dot: getComputedStyle(element, '::before').content,
    }));
    assert.deepEqual(initial, {selected: 'false', active: 'false', dot: 'none'});
    assert.equal(await page.$$eval(modal + ' .ia-line[data-active=true]', nodes => nodes.length), 0);
    await shot('sql-spot-bug');
    await page.click(modal + ' button[data-line="3"]');
    await page.click(modal + ' [data-choice="where"]');
    await check.click();
    await page.waitForFunction(dialog => document.querySelector(dialog + ' .ia-repair')?.textContent.includes('影响 1 行'), {}, modal);
  }
  if (stage === 'sql-read') {
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement.matches('.embedded-practice-launch'));
  } else {
    await (await control(modal, '回到编辑器写代码')).click();
    await page.waitForFunction(() => document.activeElement.id === 'sql-current-code');
  }
  await page.waitForFunction(dialog => !document.querySelector(dialog), {}, modal);
  return geometry;
}

async function testSql() {
  environmentReady = false;
  const editor = '.sql-code-pane .monaco-editor';
  await open('/learn/sql/1.0/sql-read', editor);
  await control('.sql-code-pane', '启动教学环境', 'primary');
  await control('.sql-actions', '提交正式检查', 'secondary');
  await contrast('未启动时主按钮', '.sql-environment .button.primary');
  environmentReady = true;
  await open('/learn/sql/1.0/sql-read', editor);
  await page.waitForSelector('.sql-environment-details');
  const action = '.sql-code-pane .sql-actions .primary';
  await page.focus(editor + ' textarea');
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  await page.keyboard.press('Backspace');
  assert.ok(await page.$eval(action, element => element.disabled));
  await contrast('SQL 禁用提交', action);
  const client = await page.createCDPSession();
  await client.send('Input.insertText', {text: '-- contrast-check\nSELECT id FROM tasks;'});
  await client.detach();
  const comment = '.sql-code-pane .view-line span:not(:has(*))';
  await page.waitForFunction(selector => [...document.querySelectorAll(selector)].some(node => node.textContent.includes('contrast-check')), {}, comment);
  await page.$$eval(comment, nodes => nodes.find(node => node.textContent.includes('contrast-check')).classList.add('qa-comment'));
  await contrast('SQL 注释', '.qa-comment', theme === 'dark' ? 5.5 : 4.8);
  await page.waitForSelector(action + ':enabled');
  await contrast('SQL 正式检查主按钮', action);
  const layout = await page.$eval('.sql-code-pane', element => {
    const editor = element.querySelector('.code-editor-area');
    const probe = document.createElement('i');
    probe.style.backgroundColor = 'var(--code-bg)';
    element.append(probe);
    const codeBackground = getComputedStyle(probe).backgroundColor;
    probe.remove();
    const title = document.querySelector('.sql-workbench .bookmark-heading h1').getBoundingClientRect();
    const bookmark = document.querySelector('.sql-workbench .bookmark-heading button').getBoundingClientRect();
    return {
      background: getComputedStyle(element.querySelector('.monaco-editor-background')).backgroundColor,
      codeBackground, height: editor.getBoundingClientRect().height, resize: getComputedStyle(editor).resize,
      actions: [...element.querySelectorAll('.sql-actions > button')].map(button => ({
        title: button.textContent, bottom: button.getBoundingClientRect().bottom,
      })),
      bookmarkInline: bookmark.left >= title.right && bookmark.top < title.bottom,
    };
  });
  assert.ok(layout.height >= 180 && layout.height <= 240 && layout.resize === 'vertical', JSON.stringify(layout));
  if (theme === 'dark') assert.equal(layout.background, layout.codeBackground);
  if (width === 1440) assert.ok(layout.actions.every(item => item.bottom > 0 && item.bottom <= 900), JSON.stringify(layout));
  if (width === 980) assert.ok(layout.bookmarkInline, JSON.stringify(layout));
  await shot('sql-workbench');
  const filter = await showSqlModal('sql-read');
  await open('/learn/sql/1.0/sql-write', editor);
  const bug = await showSqlModal('sql-write');
  environmentReady = false;
  return {layout, filter, bug};
}

async function testProject() {
  await open('/learn/task-manager/1.0/a-update-delete?lesson=lesson-2', '.workshop-frame');
  if (width <= 640) await (await control('.workspace-view-switch', '代码')).click();
  if (width === 980 && await page.$('.workshop-outline .school-directory-toggle[aria-expanded=false]')) {
    await page.click('.workshop-outline .school-directory-toggle');
  }
  if (width <= 640) {
    await page.click('.workshop-outline-drawer');
    await page.waitForSelector('.workshop-outline-list', {visible: true});
  }
  assert.equal(await page.$$eval('.workshop-outline-list ol a', nodes => nodes.length), 18);
  await contrast('选中目录项', '.workshop-outline-list a[aria-current=step]');
  if (width <= 640) await page.click('.workshop-outline-drawer');
  await page.waitForSelector('.browser-workspace .workspace-files', {visible: true});
  await contrast('学习辅导', '.tutor-drawer-trigger .button');
  await contrast('代码提示', '.editor-suggestions');
  await contrast('编辑器工具栏图标', '.editor-shortcuts button svg');
  await contrast('同步状态', '.workspace-status');
  const status = await page.$eval('.workspace-status', element => {
    const label = element.querySelector('.workspace-status-label');
    return {
      title: element.title, text: label.textContent, labelClip: getComputedStyle(label).clipPath,
      display: getComputedStyle(element).display, nowrap: getComputedStyle(element).whiteSpace,
    };
  });
  assert.ok(['flex', 'inline-flex'].includes(status.display) && status.nowrap === 'nowrap' && status.title === status.text, JSON.stringify(status));
  if (width === 980) assert.notEqual(status.labelClip, 'none');
  const tabs = await page.$eval('.workspace-files', element => {
    const last = element.lastElementChild;
    element.scrollLeft = element.scrollWidth;
    const list = element.getBoundingClientRect();
    const tab = last.getBoundingClientRect();
    return {text: last.textContent, start: tab.left, end: tab.right, listStart: list.left, listEnd: list.right};
  });
  assert.ok(tabs.text.includes('运行说明') && tabs.start >= tabs.listStart - 1 && tabs.end <= tabs.listEnd + 1, JSON.stringify(tabs));
  await shot('project-a');
  return {status, tabs};
}

async function testPath() {
  await open('/path', '.lens-layout');
  const bottoms = width > 900 ? await equalBottom('.lens-browser', '.lens-trace') : undefined;
  assert.ok(await page.$$eval('.lens-flow-arrow', arrows => arrows.every(arrow => {
    const card = arrow.parentElement.getBoundingClientRect();
    const icon = arrow.getBoundingClientRect();
    return Math.abs(card.x + card.width / 2 - (icon.x + icon.width / 2)) <= 1;
  })));
  assert.equal(await page.$eval('.lens-request-body', element => element.textContent), '请求体：无');
  await contrast('透视镜命中徽章', '.lens-table td small');
  await page.click('.lens-add button');
  assert.equal(await page.$$eval('.lens-layout :is([role=alert],[role=status])', elements =>
    elements.filter(element => element.textContent.includes('请先写一个任务标题')).length), 1);
  await page.click('.lens-refresh');
  await shot('website-lens', '.lens-heading');
  await contrast('配方选中项', '.website-recipe-options input:checked + span');
  await page.click('.website-recipe-options label:has(input[value="books"])');
  await control('.website-recipe-footer', '开始独立作品 C', 'secondary');
  if (width === 980) {
    assert.ok(await page.$$eval('.website-recipe-columns code', nodes =>
      nodes.every(node => new Set([...node.getClientRects()].map(rect => rect.top)).size === 1)));
  }
  await shot('recipes', '.website-recipes');
  return bottoms;
}

async function testWeb() {
  await open('/learn/web-basics', '.web-basics-preview-empty');
  await contrast('迷你工坊激活按钮', '.web-basics .workshop-outline-list button[aria-current]');
  await contrast('迷你工坊禁用关卡', '.web-basics .workshop-outline-list button:disabled');
  assert.ok(await page.$$eval('.web-basics-card, .web-basics .workshop-outline-list button, .sidebar nav a', nodes =>
    nodes.every(node => {
      const style = getComputedStyle(node);
      return style.transitionDuration.split(',').every(value => parseFloat(value) === 0) ||
        !/all|background|(^|, )color/.test(style.transitionProperty);
    })));
  const alignment = width > 740 ? await equalBottom('.web-basics-editor', '.web-basics-output') : undefined;
  await shot('mini-web-workshop');
  await page.click('.web-basics-actions .primary');
  await page.waitForSelector('.web-basics-feedback[data-status=retry] svg', {visible: true});
  await contrast('迷你工坊失败提示', '.web-basics-feedback[data-status=retry]');
  await shot('mini-web-validation', '.web-basics-feedback');
  return alignment;
}

async function stations() {
  for (const [station, route] of [
    [1, '/projects/backend-foundations'], [2, '/projects/sql-foundations'],
    [3, '/projects/boot-foundations'], [4, '/projects/task-manager'],
  ]) {
    await open(route, '.website-station-nav');
    const nav = await page.$$eval('.website-station-nav > *', nodes => nodes.map(node => node.getBoundingClientRect().top + node.offsetHeight / 2));
    assert.ok(Math.max(...nav) - Math.min(...nav) <= 1, context + ' breadcrumb wrap: ' + nav);
    if (station === 1) await contrast('第 1 站副标题', '.foundation-subtitle');
    await shot('station-' + station);
  }
}

async function destinations() {
  await open('/projects', '.project-library');
  assert.ok(await page.$eval('.project-library', element => element.textContent.includes('18 个开发小步')));
  await control('.project-directory-links', '查看目录', 'secondary');
  await control('.project-directory-links', '展开课次', 'secondary');
  await shot('project-library');
  await open('/projects/task-manager?tab=website', '.task-website');
  await control('.task-website-heading', '去本地 IDEA 工作区', 'primary');
  await control('.task-website-heading', '4 节在线迷你网页实验', 'secondary');
  assert.ok(await page.$eval('.task-website', element => element.textContent.includes('6 节本地进阶网页练习')));
  assert.ok(await page.$eval('.task-website-template .copyable-code-tools button', element => parseFloat(getComputedStyle(element).borderTopWidth) > 0));
  const bridge = await page.$eval('.task-website', element => ({
    width: element.getBoundingClientRect().width,
    gap: parseFloat(getComputedStyle(element.querySelector('.task-website-actions')).gap),
  }));
  assert.ok(bridge.gap > 0);
  if (width === 1440) assert.ok(bridge.width >= 860 && bridge.width <= 960, JSON.stringify(bridge));
  await shot('website-bridge');
  await open('/portfolio', '.portfolio-placeholder');
  await control('.portfolio-placeholder', '先完成项目 B', 'secondary');
  await shot('portfolio', '.portfolio-placeholder');
}

try {
  for (const [viewport, height] of [[1440, 900], [980, 900], [390, 844]]) {
    width = viewport;
    await page.setViewport({width, height, isMobile: width === 390, hasTouch: width === 390});
    for (theme of ['light', 'dark']) {
      tag = width + '-' + theme;
      if (process.env.CS_EXPLORATION_CASE && process.env.CS_EXPLORATION_CASE !== tag) continue;
      console.log('Checking ' + tag);
      await open('/learn', '.learning-home');
      await shot('home', '.home-sandbox');
      const lens = await testPath();
      const miniWeb = await testWeb();
      await stations();
      const sql = await testSql();
      const project = await testProject();
      await destinations();
      result.viewports.push({width, height, theme, lens, miniWeb, sql, project});
      console.log('Passed ' + tag);
    }
  }

  width = 1440;
  await page.setViewport({width, height: 900});
  await open('/learn/web-basics', '.web-basics .workshop-outline-list');
  for (const palette of themePalettes) {
    for (theme of ['light', 'dark']) {
      await appearance(palette);
      await contrast('激活按钮', '.web-basics .workshop-outline-list button[aria-current]', 4.5, palette, result.palettes);
      await contrast('禁用关卡', '.web-basics .workshop-outline-list button:disabled', 4.5, palette, result.palettes);
    }
  }

  tag = 'regression';
  await open('/path', '.website-path');
  console.log('Checking SPA onboarding');
  const onboardingBefore = onboardingRequests;
  await page.click('.website-stage-card a[href="/projects/backend-foundations"]');
  await page.waitForSelector('.foundation-subtitle', {visible: true});
  await page.click('.website-station-nav a[href="/projects"]');
  await page.waitForSelector('.project-library', {visible: true});
  assert.equal(onboardingRequests, onboardingBefore, 'SPA remounted onboarding bootstrap');
  assert.ok(result.onboarding.some(item => item.status === 200 && item.method === 'GET'));
  console.log('Checking bookmarks and announcements');
  const bookmark = '.project-library .bookmark-button[aria-label$="个人任务管理"]';
  await page.waitForSelector(bookmark + ':enabled', {visible: true});
  if (await page.$eval(bookmark, node => node.getAttribute('aria-pressed') === 'false')) await page.click(bookmark);
  await page.waitForSelector(bookmark + '[aria-pressed=true]');
  await open('/bookmarks', 'main h1');
  await page.waitForSelector('.bookmark-list a[href="/projects/task-manager"]', {visible: true});
  await page.click('.announcement-bell');
  await page.waitForSelector('.announcement-modal', {visible: true});
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.announcement-modal'));

  console.log('Checking school, exams, feedback and login');
  await open('/school', 'main h1');
  await (await control('.exam-route-tabs', '考试冲刺备考')).click();
  await (await control('.exam-actions', '进入备考大厅')).click();
  await page.waitForFunction(() => location.pathname.endsWith('/exams') && document.querySelector('main h1'));
  await open('/login', '.learning-home');
  assert.equal(new URL(page.url()).pathname, '/learn');
  result.regressions = ['课内实验与备考页面', '项目收藏保存及查看', '全站公告弹窗', '本机免登录入口', 'SPA 导览无重复请求'];

  const publicApp = process.env.CS_EXPLORATION_PUBLIC_URL;
  if (publicApp) {
    const publicPage = await browser.newPage();
    const publicErrors = [];
    publicPage.on('pageerror', error => publicErrors.push(error.message));
    publicPage.on('console', message => {
      const guestRefresh = message.location().url === publicApp + '/api/v1/auth/refresh' &&
        /status of 401/.test(message.text());
      if (message.type() === 'error' && !guestRefresh) publicErrors.push(message.text());
    });
    try {
      await publicPage.goto(publicApp + '/login?redirect=%2Ffeedback', {waitUntil: 'networkidle0'});
      await publicPage.waitForSelector('#account-title', {visible: true});
      await publicPage.type('input[name=username]', 'exploration-fixture');
      await publicPage.type('input[name=password]', 'Academy-QA-Student-27');
      const login = publicPage.waitForResponse(response =>
        response.url() === publicApp + '/api/v1/auth/login' && response.ok());
      const feedback = publicPage.waitForResponse(response =>
        response.url() === publicApp + '/api/v1/feedback' && response.ok());
      await publicPage.click('button[type=submit]');
      await Promise.all([login, feedback]);
      await publicPage.waitForSelector('textarea', {visible: true});
      assert.equal(new URL(publicPage.url()).pathname, '/feedback');
      assert.deepEqual(publicErrors, []);
      result.regressions.push('隔离学员登录及读取留言板');
    } finally {
      await publicPage.close();
    }
  }
  assert.deepEqual(result.errors, []);
  console.log('Passed all selected Chromium checks');
} finally {
  await writeFile(join(output, 'results.json'), JSON.stringify(result, null, 2) + '\n');
  await browser.close();
}
