export interface HeroSqlController {
  syncMotion: () => void;
}

interface SqlPreset {
  id: string;
  label: string;
  title: string;
  labTag: string;
  lines: string[];
  columns: [string, string] | [string, string, string];
  rows: string[][];
  durationMs: number;
  checks: [string, string, string];
}

const PRESETS: readonly SqlPreset[] = [
  {
    id: 'group',
    label: '分组统计',
    title: '查询各课程的选课人数',
    labTag: '实验 03 · 分组聚合',
    lines: [
      'SELECT Cno, COUNT(*) AS selected_count',
      'FROM sc',
      'GROUP BY Cno',
      'ORDER BY Cno;',
    ],
    columns: ['课程号', '选课人数'],
    rows: [
      ['001', '8'],
      ['002', '12'],
      ['003', '5'],
    ],
    durationMs: 14,
    checks: ['GROUP BY 分组正确', 'COUNT 计数一致', '排序与列别名匹配'],
  },
  {
    id: 'join',
    label: '多表连接',
    title: '查询选修「数据库原理」的学生成绩',
    labTag: '实验 04 · 连接查询',
    lines: [
      'SELECT s.Sname, c.Cname, sc.Grade',
      'FROM student s',
      'JOIN sc ON s.Sno = sc.Sno',
      'JOIN course c ON sc.Cno = c.Cno',
      "WHERE c.Cname = '数据库原理'",
      'ORDER BY sc.Grade DESC;',
    ],
    columns: ['姓名', '课程', '成绩'],
    rows: [
      ['林晨', '数据库原理', '96'],
      ['周扬', '数据库原理', '91'],
      ['苏宁', '数据库原理', '88'],
    ],
    durationMs: 18,
    checks: ['三表连接条件准确', '课程过滤精准', '成绩降序一致'],
  },
  {
    id: 'having',
    label: '高分筛选',
    title: '统计平均分 85 分以上的课程',
    labTag: '实验 05 · HAVING 筛选',
    lines: [
      'SELECT Cno, ROUND(AVG(Grade), 1) AS avg_grade',
      'FROM sc',
      'GROUP BY Cno',
      'HAVING AVG(Grade) >= 85',
      'ORDER BY avg_grade DESC;',
    ],
    columns: ['课程号', '平均分'],
    rows: [
      ['002', '91.5'],
      ['001', '87.2'],
    ],
    durationMs: 11,
    checks: ['HAVING 过滤聚合', '保留 1 位小数', '结果集完全匹配'],
  },
];

const SQL_KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'GROUP', 'BY', 'ORDER', 'HAVING',
  'JOIN', 'ON', 'AS', 'DESC', 'ASC', 'COUNT', 'AVG', 'ROUND',
]);

function appendHighlightedSqlLine(parent: HTMLElement, line: string) {
  const tokenRegex = /('[^']*'|\b[A-Za-z_]+\b|\b\d+\b)/g;
  let lastIndex = 0;
  for (const match of line.matchAll(tokenRegex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) parent.append(line.slice(lastIndex, idx));
    const token = match[0];
    if (token.startsWith("'")) {
      const span = document.createElement('span');
      span.className = 'hero-sql-str';
      span.textContent = token;
      parent.append(span);
    } else if (/^\d+$/.test(token)) {
      const span = document.createElement('span');
      span.className = 'hero-sql-num';
      span.textContent = token;
      parent.append(span);
    } else if (SQL_KEYWORDS.has(token.toUpperCase())) {
      const span = document.createElement('span');
      span.className = 'hero-sql-kw';
      span.textContent = token;
      parent.append(span);
    } else {
      parent.append(token);
    }
    lastIndex = idx + token.length;
  }
  if (lastIndex < line.length) parent.append(line.slice(lastIndex));
}

export function initHeroSqlRunner(
  root: HTMLElement,
  reduceMotion: () => boolean,
): HeroSqlController {
  const presetButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-sql-preset]')];
  const runButton = root.querySelector<HTMLButtonElement>('#hero-sql-run');
  const titleEl = root.querySelector<HTMLElement>('#sql-preview-title');
  const tagEl = root.querySelector<HTMLElement>('[data-sql-tag]');
  const codeEl = root.querySelector<HTMLElement>('[data-sql-code]');
  const headRow = root.querySelector<HTMLTableRowElement>('[data-sql-head]');
  const bodyEl = root.querySelector<HTMLTableSectionElement>('[data-sql-body]');
  const durationEl = root.querySelector<HTMLElement>('[data-sql-duration]');
  const scoreEl = root.querySelector<HTMLElement>('[data-sql-score]');
  const checksEl = root.querySelector<HTMLElement>('[data-sql-checks]');
  const scanlineEl = root.querySelector<HTMLElement>('.hero-sql-scanline');
  const sparksHost = root.querySelector<HTMLElement>('.hero-sql-sparks');

  if (!runButton || !titleEl || !tagEl || !codeEl || !headRow || !bodyEl || !durationEl || !scoreEl || !checksEl) {
    return {syncMotion: () => {}};
  }
  const titleNode = titleEl;
  const tagNode = tagEl;
  const codeNode = codeEl;
  const headNode = headRow;
  const bodyNode = bodyEl;
  const durationNode = durationEl;
  const scoreNode = scoreEl;
  const checksNode = checksEl;

  let currentIndex = 0;
  let userInteracted = false;
  let autoTimer: number | undefined;
  let stepTimers: number[] = [];
  let activeAnimations: Animation[] = [];
  let isVisible = true;

  function clearRunTimers() {
    stepTimers.forEach(t => clearTimeout(t));
    stepTimers = [];
    activeAnimations.forEach(a => a.cancel());
    activeAnimations = [];
  }

  function renderCode(lines: string[]) {
    codeNode.replaceChildren();
    lines.forEach((line, idx) => {
      const row = document.createElement('span');
      row.className = 'hero-sql-line';
      row.dataset.line = String(idx + 1);
      appendHighlightedSqlLine(row, line);
      codeNode.append(row);
    });
  }

  function renderTable(preset: SqlPreset, animate: boolean) {
    headNode.replaceChildren();
    preset.columns.forEach(col => {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = col;
      headNode.append(th);
    });

    bodyNode.replaceChildren();
    preset.rows.forEach((rowValues, index) => {
      const tr = document.createElement('tr');
      rowValues.forEach(val => {
        const td = document.createElement('td');
        td.textContent = val;
        tr.append(td);
      });
      bodyNode.append(tr);
      if (animate && !reduceMotion()) {
        activeAnimations.push(
          tr.animate(
            [
              {opacity: 0, transform: 'translateY(8px)'},
              {opacity: 1, transform: 'none'},
            ],
            {
              duration: 240,
              delay: index * 60,
              fill: 'backwards',
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            },
          ),
        );
      }
    });
  }

  function emitSparks() {
    if (!sparksHost || reduceMotion()) return;
    sparksHost.replaceChildren();
    const count = 12;
    for (let i = 0; i < count; i++) {
      const dot = document.createElement('span');
      dot.className = 'hero-sql-spark';
      sparksHost.append(dot);
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3;
      const distance = 22 + Math.random() * 28;
      const dx = Math.cos(angle) * distance;
      const dy = Math.sin(angle) * distance;
      const anim = dot.animate(
        [
          {opacity: 1, transform: 'translate(0, 0) scale(1)'},
          {opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(0.2)`},
        ],
        {duration: 520, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards'},
      );
      anim.onfinish = () => dot.remove();
      activeAnimations.push(anim);
    }
  }

  function renderPreset(index: number, withRunMotion: boolean) {
    clearRunTimers();
    currentIndex = index;
    const preset = PRESETS[index];

    presetButtons.forEach((btn, idx) => {
      btn.setAttribute('aria-pressed', String(idx === index));
      btn.disabled = false;
    });

    titleNode.textContent = preset.title;
    tagNode.textContent = preset.labTag;
    renderCode(preset.lines);

    const checkItems = [...checksNode.querySelectorAll<HTMLElement>('li')];

    if (!withRunMotion || reduceMotion()) {
      root.dataset.sqlState = 'passed';
      renderTable(preset, false);
      durationNode.textContent = `${preset.durationMs} ms`;
      scoreNode.textContent = '10 / 10 满分';
      checkItems.forEach((li, idx) => {
        li.textContent = preset.checks[idx] || '';
        li.dataset.state = 'passed';
      });
      return;
    }

    root.dataset.sqlState = 'running';
    scoreNode.textContent = '判分中…';
    durationNode.textContent = '-- ms';
    checkItems.forEach((li, idx) => {
      li.textContent = preset.checks[idx] || '';
      li.dataset.state = 'pending';
    });

    if (scanlineEl) {
      activeAnimations.push(
        scanlineEl.animate(
          [
            {opacity: 0, transform: 'translateY(0)'},
            {opacity: 0.95, transform: 'translateY(32%)', offset: 0.25},
            {opacity: 0.9, transform: 'translateY(82%)', offset: 0.78},
            {opacity: 0, transform: 'translateY(100%)'},
          ],
          {duration: 420, easing: 'ease-in-out'},
        ),
      );
    }

    const codeLines = [...codeNode.querySelectorAll<HTMLElement>('.hero-sql-line')];
    codeLines.forEach((lineEl, lineIdx) => {
      activeAnimations.push(
        lineEl.animate(
          [{opacity: 0.35, transform: 'translateX(-4px)'}, {opacity: 1, transform: 'none'}],
          {duration: 200, delay: lineIdx * 36, fill: 'backwards', easing: 'ease-out'},
        ),
      );
    });

    stepTimers.push(window.setTimeout(() => {
      renderTable(preset, true);
      durationNode.textContent = `${preset.durationMs} ms`;
      checkItems.forEach((li, idx) => {
        stepTimers.push(window.setTimeout(() => {
          li.dataset.state = 'passed';
          if (idx === checkItems.length - 1) {
            root.dataset.sqlState = 'passed';
            scoreNode.textContent = '10 / 10 满分';
            activeAnimations.push(
              scoreNode.animate(
                [{transform: 'scale(0.84)'}, {transform: 'scale(1.08)', offset: 0.55}, {transform: 'scale(1)'}],
                {duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)'},
              ),
            );
            emitSparks();
          }
        }, idx * 85));
      });
    }, 240));
  }

  function stopAutoRotate() {
    if (autoTimer) {
      clearInterval(autoTimer);
      autoTimer = undefined;
    }
  }

  function startAutoRotate() {
    stopAutoRotate();
    if (userInteracted || reduceMotion() || !isVisible || document.hidden) return;
    autoTimer = window.setInterval(() => {
      if (userInteracted || reduceMotion() || !isVisible || document.hidden) return;
      renderPreset((currentIndex + 1) % PRESETS.length, true);
    }, 6400);
  }

  presetButtons.forEach((btn, idx) => {
    btn.disabled = false;
    btn.addEventListener('click', () => {
      userInteracted = true;
      stopAutoRotate();
      renderPreset(idx, true);
    });
  });

  runButton.disabled = false;
  runButton.addEventListener('click', () => {
    userInteracted = true;
    stopAutoRotate();
    renderPreset(currentIndex, true);
  });

  root.addEventListener('focusin', () => {
    userInteracted = true;
    stopAutoRotate();
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      isVisible = entries.some(entry => entry.isIntersecting);
      if (isVisible) startAutoRotate();
      else stopAutoRotate();
    }, {threshold: 0.15}).observe(root);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopAutoRotate();
    else startAutoRotate();
  });

  renderPreset(0, false);
  startAutoRotate();

  return {
    syncMotion() {
      if (reduceMotion()) {
        stopAutoRotate();
        clearRunTimers();
        renderPreset(currentIndex, false);
      } else {
        startAutoRotate();
      }
    },
  };
}
