export interface LandingMotionController {
  syncMotion: () => void;
}

interface LabExperiment {
  label: string;
  topic: string;
  sql: string;
  expected: string;
  actualOk: string;
  actualDiff: string;
  hint: string;
}

const LAB_EXPERIMENTS: readonly LabExperiment[] = [
  {
    label: '实验 1',
    topic: '建表与约束',
    sql: 'CREATE TABLE sc (Sno CHAR(8), Cno CHAR(4), Grade SMALLINT, PRIMARY KEY (Sno, Cno));',
    expected: '复合主键 (Sno, Cno) · Grade 允许 NULL',
    actualOk: '表结构与主键、外键约束完全一致 · 10 / 10',
    actualDiff: '缺少联合主键 (Sno, Cno)，仅设置单列 Sno 为主键',
    hint: '检查第 1 题：PRIMARY KEY 需同时包含学号与课程号',
  },
  {
    label: '实验 2',
    topic: '单表条件查询',
    sql: "SELECT Sno, Sname FROM student WHERE Sdept = 'CS' AND Sage >= 20;",
    expected: '4 行结果 · 按学号升序',
    actualOk: '结果集 4 行与字段顺序完全匹配 · 10 / 10',
    actualDiff: '返回 6 行：遗漏 Sage >= 20 年龄过滤条件',
    hint: '差异诊断：WHERE 子句需要同时校验系别与年龄下限',
  },
  {
    label: '实验 3',
    topic: '分组与连接',
    sql: 'SELECT Cno, COUNT(*) AS selected_count FROM sc GROUP BY Cno ORDER BY Cno;',
    expected: '3 门课程 · 列名 selected_count',
    actualOk: '分组计数与列别名完全通过 · 10 / 10',
    actualDiff: '列名为 COUNT(*)，未按要求使用别名 selected_count',
    hint: '差异诊断：检查 SELECT 投影中的 AS 列别名拼写',
  },
  {
    label: '实验 4',
    topic: '嵌套与存在量词',
    sql: 'SELECT Sname FROM student s WHERE NOT EXISTS (SELECT * FROM course c WHERE NOT EXISTS (...));',
    expected: '选修全部课程的学生姓名 · 2 行',
    actualOk: '双重 NOT EXISTS 逻辑正确 · 10 / 10',
    actualDiff: '返回空集：内层关联条件缺失 s.Sno = sc.Sno',
    hint: '差异诊断：全称量词转换需核对内外层相关性条件',
  },
  {
    label: '实验 5',
    topic: '数据更新与删除',
    sql: "UPDATE sc SET Grade = Grade + 5 WHERE Cno = '002' AND Grade <= 95;",
    expected: '影响 7 行 · 成绩上限不超过 100',
    actualOk: '更新行数与边界条件完全一致 · 10 / 10',
    actualDiff: '影响 8 行：部分成绩加分后超出 100 分边界',
    hint: '差异诊断：批量 UPDATE 前需约束成绩有效区间',
  },
  {
    label: '实验 6',
    topic: '视图与权限',
    sql: 'CREATE VIEW v_cs_student AS SELECT Sno, Sname, Sage FROM student WITH CHECK OPTION;',
    expected: '视图定义含 WITH CHECK OPTION',
    actualOk: '视图可更新性检查通过 · 10 / 10',
    actualDiff: '视图存在，但未开启 WITH CHECK OPTION 约束',
    hint: '差异诊断：插入校验需在视图末尾附加 WITH CHECK OPTION',
  },
  {
    label: '实验 7',
    topic: '存储过程与触发器',
    sql: 'CREATE TRIGGER trg_grade_guard BEFORE INSERT ON sc FOR EACH ROW ...',
    expected: '触发器拦截非法成绩并回滚写入',
    actualOk: '异常测试写入已成功拦截 · 10 / 10',
    actualDiff: '非法负分仍写入表 sc，BEFORE INSERT 校验未生效',
    hint: '差异诊断：核对 SIGNAL SQLSTATE 错误触发条件',
  },
];

const RADAR_DIMS = [
  {name: 'HTTP / JSON', score: 92, summary: '完成 JDK HttpServer 响应头、状态码与 JSON 字段契约验证（8 章）。'},
  {name: 'SQL 实战', score: 95, summary: '通过 7 次课内实验 177 题，掌握建表约束、多表连接、视图与触发器。'},
  {name: 'Spring Boot', score: 86, summary: '完成 Maven 工程搭建、分层控制器、REST 接口与隔离 MySQL 联调。'},
  {name: '业务建模', score: 84, summary: '实现个人任务管理 CRUD、分页校验、团队协作权限与数据库表关联。'},
  {name: '排错定位', score: 89, summary: '依据差异诊断面板与五阶段日志定位编译、启动和断言失败原因。'},
  {name: '独立讲解', score: 82, summary: '从空工程完成独立作品 C，并用证据链讲清网页、Java 与数据库数据流。'},
] as const;

export function initLandingMotion(reduceMotion: () => boolean): LandingMotionController {
  document.documentElement.classList.add('landing-js');

  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const header = document.querySelector<HTMLElement>('.landing-header');
  const scrollBar = document.querySelector<HTMLElement>('.landing-scroll-progress');
  const nav = document.querySelector<HTMLElement>('.landing-nav');
  const navPill = document.querySelector<HTMLElement>('.landing-nav-pill');

  function updateScrollState() {
    const y = window.scrollY || document.documentElement.scrollTop || 0;
    if (header) header.dataset.scrolled = String(y > 18);
    if (scrollBar) {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, Math.max(0, y / maxScroll));
      scrollBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }
  }

  let scrollTicking = false;
  window.addEventListener('scroll', () => {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(() => {
      scrollTicking = false;
      updateScrollState();
    });
  }, {passive: true});
  updateScrollState();

  // Navigation sliding pill
  if (nav && navPill) {
    const links = [...nav.querySelectorAll<HTMLAnchorElement>('a')];
    const movePill = (target: HTMLAnchorElement) => {
      if (reduceMotion() || !finePointer.matches) return;
      const navRect = nav.getBoundingClientRect();
      const linkRect = target.getBoundingClientRect();
      navPill.style.width = `${linkRect.width}px`;
      navPill.style.transform = `translateX(${linkRect.left - navRect.left}px)`;
      navPill.style.opacity = '1';
    };
    links.forEach(link => {
      link.addEventListener('pointerenter', () => movePill(link));
      link.addEventListener('focus', () => movePill(link));
    });
    nav.addEventListener('pointerleave', () => {
      navPill.style.opacity = '0';
    });
  }

  // Hero SQL 3D perspective tilt + specular cursor spotlight
  const sqlStage = document.querySelector<HTMLElement>('.hero-sql-stage');
  let tiltRaf = 0;
  let targetRx = 0;
  let targetRy = 0;
  let currentRx = 0;
  let currentRy = 0;

  function stepTilt() {
    if (!sqlStage || reduceMotion() || !finePointer.matches) {
      tiltRaf = 0;
      return;
    }
    currentRx += (targetRx - currentRx) * 0.14;
    currentRy += (targetRy - currentRy) * 0.14;
    sqlStage.style.transform = `perspective(1100px) rotateX(${currentRx.toFixed(2)}deg) rotateY(${currentRy.toFixed(2)}deg)`;
    if (Math.abs(targetRx - currentRx) > 0.03 || Math.abs(targetRy - currentRy) > 0.03) {
      tiltRaf = requestAnimationFrame(stepTilt);
    } else {
      tiltRaf = 0;
    }
  }

  if (sqlStage && finePointer.matches) {
    sqlStage.addEventListener('pointermove', event => {
      if (reduceMotion()) return;
      const rect = sqlStage.getBoundingClientRect();
      const nx = (event.clientX - rect.left) / rect.width;
      const ny = (event.clientY - rect.top) / rect.height;
      sqlStage.style.setProperty('--spot-x', `${(nx * 100).toFixed(1)}%`);
      sqlStage.style.setProperty('--spot-y', `${(ny * 100).toFixed(1)}%`);
      targetRy = (nx - 0.5) * 7.5;
      targetRx = (0.5 - ny) * 6.5;
      if (!tiltRaf) tiltRaf = requestAnimationFrame(stepTilt);
    }, {passive: true});
    sqlStage.addEventListener('pointerleave', () => {
      targetRx = 0;
      targetRy = 0;
      if (!reduceMotion() && !tiltRaf) tiltRaf = requestAnimationFrame(stepTilt);
    }, {passive: true});
  }

  // Bento Grid cursor spotlight
  const bentoGrid = document.querySelector<HTMLElement>('.landing-bento');
  if (bentoGrid && finePointer.matches) {
    const cards = [...bentoGrid.querySelectorAll<HTMLElement>('.bento-card')];
    bentoGrid.addEventListener('pointermove', event => {
      if (reduceMotion()) return;
      for (const card of cards) {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${(event.clientX - rect.left).toFixed(1)}px`);
        card.style.setProperty('--my', `${(event.clientY - rect.top).toFixed(1)}px`);
      }
    }, {passive: true});
  }

  // Magnetic primary buttons
  const magneticButtons = [...document.querySelectorAll<HTMLElement>('.landing-magnetic')];
  if (finePointer.matches) {
    magneticButtons.forEach(btn => {
      btn.addEventListener('pointermove', event => {
        if (reduceMotion()) return;
        const rect = btn.getBoundingClientRect();
        const dx = ((event.clientX - rect.left) / rect.width - 0.5) * 9;
        const dy = ((event.clientY - rect.top) / rect.height - 0.5) * 7;
        btn.style.translate = `${dx.toFixed(1)}px ${dy.toFixed(1)}px`;
      }, {passive: true});
      btn.addEventListener('pointerleave', () => {
        btn.style.translate = '0px 0px';
      }, {passive: true});
    });
  }

  // Scroll reveal + number count-up + SVG exam ring animation
  const revealTargets = [...document.querySelectorAll<HTMLElement>('[data-reveal]')];
  const countTargets = [...document.querySelectorAll<HTMLElement>('[data-count-to]')];
  const countDone = new WeakSet<HTMLElement>();

  function animateCount(el: HTMLElement) {
    if (countDone.has(el)) return;
    countDone.add(el);
    const target = Number(el.dataset.countTo || '0');
    const suffix = el.dataset.countSuffix || '';
    if (reduceMotion() || Number.isNaN(target)) {
      el.textContent = `${target}${suffix}`;
      return;
    }
    const start = performance.now();
    const duration = 920;
    const tick = (now: number) => {
      if (reduceMotion()) {
        el.textContent = `${target}${suffix}`;
        return;
      }
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 4);
      el.textContent = `${Math.round(target * eased)}${suffix}`;
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function revealAllImmediately() {
    revealTargets.forEach(el => el.classList.add('is-visible'));
    countTargets.forEach(el => animateCount(el));
    document.querySelector('.bento-exam')?.classList.add('is-armed');
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const target = entry.target as HTMLElement;
        observer.unobserve(target);
        target.classList.add('is-visible');
        if (target.dataset.countTo) animateCount(target);
        target.querySelectorAll<HTMLElement>('[data-count-to]').forEach(animateCount);
        if (target.classList.contains('bento-exam')) target.classList.add('is-armed');
      }
    }, {threshold: 0.12, rootMargin: '0px 0px -24px 0px'});

    revealTargets.forEach(el => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.92) {
        el.classList.add('is-visible');
        if (el.dataset.countTo) animateCount(el);
        el.querySelectorAll<HTMLElement>('[data-count-to]').forEach(animateCount);
        if (el.classList.contains('bento-exam')) el.classList.add('is-armed');
      } else {
        observer.observe(el);
      }
    });
  } else {
    revealAllImmediately();
  }

  // Bento 1: Lab experiments & pass/diff interactive preview
  const labCard = document.querySelector<HTMLElement>('.bento-lab');
  if (labCard) {
    const labButtons = [...labCard.querySelectorAll<HTMLButtonElement>('[data-lab-index]')];
    const modeButtons = [...labCard.querySelectorAll<HTMLButtonElement>('[data-lab-mode]')];
    const topicEl = labCard.querySelector<HTMLElement>('[data-lab-topic]');
    const sqlEl = labCard.querySelector<HTMLElement>('[data-lab-sql]');
    const expectedEl = labCard.querySelector<HTMLElement>('[data-lab-expected]');
    const actualEl = labCard.querySelector<HTMLElement>('[data-lab-actual]');
    const hintEl = labCard.querySelector<HTMLElement>('[data-lab-hint]');
    const boxEl = labCard.querySelector<HTMLElement>('.bento-lab-diagnosis');

    let labIdx = 2; // Default Experiment 3
    let labMode: 'pass' | 'diff' = 'pass';

    const renderLab = () => {
      const item = LAB_EXPERIMENTS[labIdx];
      labButtons.forEach((btn, idx) => btn.setAttribute('aria-pressed', String(idx === labIdx)));
      modeButtons.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.labMode === labMode)));
      if (topicEl) topicEl.textContent = `${item.label} · ${item.topic}`;
      if (sqlEl) sqlEl.textContent = item.sql;
      if (expectedEl) expectedEl.textContent = item.expected;
      if (actualEl) actualEl.textContent = labMode === 'pass' ? item.actualOk : item.actualDiff;
      if (hintEl) hintEl.textContent = labMode === 'pass' ? '逐题保存草稿，满分自动点亮通关进度' : item.hint;
      if (boxEl) boxEl.dataset.mode = labMode;
    };

    labButtons.forEach((btn, idx) => {
      btn.disabled = false;
      btn.addEventListener('click', () => {
        labIdx = idx;
        renderLab();
      });
    });
    modeButtons.forEach(btn => {
      btn.disabled = false;
      btn.addEventListener('click', () => {
        labMode = btn.dataset.labMode === 'diff' ? 'diff' : 'pass';
        renderLab();
      });
    });
    renderLab();
  }

  // Bento 4: Interactive Capability Radar
  const radarCard = document.querySelector<HTMLElement>('.bento-radar');
  if (radarCard) {
    const dimButtons = [...radarCard.querySelectorAll<HTMLButtonElement>('[data-radar-dim]')];
    const dots = [...radarCard.querySelectorAll<SVGCircleElement>('[data-radar-dot]')];
    const labelEl = radarCard.querySelector<HTMLElement>('[data-radar-summary]');
    const scoreEl = radarCard.querySelector<HTMLElement>('[data-radar-score]');

    const selectDim = (idx: number) => {
      const dim = RADAR_DIMS[idx];
      if (!dim) return;
      dimButtons.forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === idx)));
      dots.forEach((dot, i) => dot.classList.toggle('is-active', i === idx));
      if (labelEl) labelEl.textContent = dim.summary;
      if (scoreEl) scoreEl.textContent = `${dim.name} · 覆盖度 ${dim.score}%`;
    };

    dimButtons.forEach((btn, idx) => {
      btn.disabled = false;
      btn.addEventListener('click', () => selectDim(idx));
      btn.addEventListener('pointerenter', () => {
        if (finePointer.matches) selectDim(idx);
      });
    });
    selectDim(1);
  }

  function syncMotion() {
    if (reduceMotion()) {
      if (tiltRaf) cancelAnimationFrame(tiltRaf);
      tiltRaf = 0;
      if (sqlStage) sqlStage.style.transform = '';
      magneticButtons.forEach(btn => { btn.style.translate = ''; });
      revealAllImmediately();
    }
  }

  if (reduceMotion()) revealAllImmediately();

  return {syncMotion};
}
