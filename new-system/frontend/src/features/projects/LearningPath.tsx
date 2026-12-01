import { ArrowRight, Check, Clock3 } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { TaskLink } from '../../components/layout/NewTabLink';
import { isTaskDestination } from '../../components/layout/exploration-routes.mjs';
import { DifficultyBadge } from '../../components/shared/DifficultyBadge';
import { useAuth } from '../auth/AuthContext';
import { taskWebsiteChecks, useTaskWebsiteChecklist } from '../learning/boot/useTaskWebsiteChecklist';
import { modulesForCourse } from '../learning/journey/catalog';
import { JourneyDirectory } from '../learning/journey/JourneyDirectory';
import { tliasChapters } from '../learning/tlias/tlias-course';
import { readWebProgress, webDraftOwner } from '../learning/web-basics/draft';
import { PathOverviewRail, type StageOverviewState } from './PathOverviewRail';
import { pathStages, type PathEntry, type PathStage } from './path-stages';
import { useWebsiteProgress } from './useWebsiteProgress';
import { WebsiteRecipes } from './WebsiteRecipes';
import {
  defaultCourseEntryHref,
  resolvePathStart,
  taskApiPassed,
  websiteCapabilities,
  type WebsiteCourse,
} from './website-progress';
import '../../styles/website-path.css';

const capabilityLabels = ['Java 响应', 'JSON 接口', '数据库', 'Spring Boot', '待办网站', '进阶作品'];
const stageBadges = ['01', '02', '03'];
const stageTags = ['第一阶段', '第二阶段', '第三阶段'];
const allEntries: readonly PathEntry[] = (pathStages as readonly PathStage[]).flatMap(stage => stage.entries);

function describeStartTarget(
  entryId: string,
  webDone: number,
  pending: boolean,
  hasAnyProgress: boolean,
): { stageLabel: string; nextTitle: string; cta: string; badgeText: string } {
  switch (entryId) {
    case 'web-basics':
      return {
        stageLabel: '第一阶段 · 第 1 步',
        badgeText: webDone === 0 ? '推荐起点' : '当前进行中',
        nextTitle:
          webDone === 0
            ? '亲手搭出我的第一个极简网页'
            : `亲手搭出我的第一个极简网页（已完成 ${webDone}/4 节）`,
        cta: webDone === 0 ? '从第 1 步开始' : `继续第 ${Math.min(4, webDone + 1)} 节`,
      };
    case 'http-json-basics':
      return {
        stageLabel: '第一阶段 · 第 2 步',
        badgeText: '当前进行中',
        nextTitle: '让 Java 给网页回话（HTTP / JSON 基础）',
        cta: '继续 Java 接口练习',
      };
    case 'sql-foundations':
      return {
        stageLabel: '第一阶段 · 第 3 步',
        badgeText: '当前进行中',
        nextTitle: '给网站装上永久记忆（任务数据实验室）',
        cta: '继续 MySQL 练习',
      };
    case 'read':
      return {
        stageLabel: '第二阶段 · 模块 A',
        badgeText: '拼装网站中',
        nextTitle: '只读展示 · 让网页读出数据库里的待办',
        cta: '继续模块 A',
      };
    case 'create':
      return {
        stageLabel: '第二阶段 · 模块 B',
        badgeText: '拼装网站中',
        nextTitle: '新增存库 · 把添加按钮接到 POST',
        cta: '继续模块 B',
      };
    case 'interact':
      return {
        stageLabel: '第二阶段 · 模块 C',
        badgeText: '拼装网站中',
        nextTitle: '完整交互 · 勾选、编辑、删除与分页',
        cta: '继续模块 C',
      };
    case 'bridge':
      return {
        stageLabel: '第二阶段 · 模块 D',
        badgeText: '联调收官',
        nextTitle: '网页联调工坊 · 用真实接口检查全流程',
        cta: '继续联调工坊',
      };
    case 'collaboration':
      return {
        stageLabel: '第三阶段 · 方向一',
        badgeText: '进阶实战',
        nextTitle: '项目 B · 多人登录与权限协作',
        cta: '继续项目 B',
      };
    case 'tlias':
      return {
        stageLabel: '第三阶段 · 方向二',
        badgeText: '进阶实战',
        nextTitle: 'Tlias · 多表教务后台实战',
        cta: '继续 Tlias 实战',
      };
    case 'portfolio':
      return {
        stageLabel: '第三阶段 · 方向三',
        badgeText: '独立作品',
        nextTitle: '独立作品 C · 手把手作品工坊',
        cta: '继续我的作品',
      };
    default:
      return {
        stageLabel: '学习进度',
        badgeText: hasAnyProgress ? '当前进行中' : '推荐起点',
        nextTitle: pending ? '正在读取你的续学位置…' : '亲手搭出我的第一个极简网页',
        cta: '继续这一步',
      };
  }
}

function ActionButton({
  href,
  label,
  className,
}: {
  href: string;
  label: string;
  className: string;
}) {
  return (
    <TaskLink className={className} to={href}>
      {label}
      {!isTaskDestination(href) && <ArrowRight size={15} aria-hidden="true" />}
    </TaskLink>
  );
}

export function LearningPath() {
  const { hash } = useLocation();
  const records = useWebsiteProgress();
  const { courses, failures, position, pending, retry, works, resume } = records;
  const { selected } = useTaskWebsiteChecklist();
  const { user, config } = useAuth();
  const webDone = readWebProgress(webDraftOwner(user?.userId, config?.enabled)).passed.filter(Boolean).length;
  const unavailable = failures.size > 0 || Boolean(resume.error && !resume.data);
  const capabilities = websiteCapabilities(
    courses,
    works.data,
    position,
    failures,
    resume.data?.session?.courseId,
    selected.size,
  );
  const litCount = capabilities.filter(item => item.state === '已点亮').length;

  const httpEntryHref = defaultCourseEntryHref('http-json-basics', courses['http-json-basics']);
  const sqlEntryHref = defaultCourseEntryHref('sql-foundations', courses['sql-foundations']);
  const collaborationEntryHref = defaultCourseEntryHref('collaboration', courses.collaboration);
  const tliasEntryHref = records.tlias ? '/learn/tlias/' + records.tlias : defaultCourseEntryHref('tlias');

  const startResolution = resolvePathStart({
    position,
    webDone,
    courses,
    works: works.data,
    selectedChecks: selected.size,
    defaultEntryHrefs: {
      http: httpEntryHref,
      sql: sqlEntryHref,
      collaboration: collaborationEntryHref,
      tlias: tliasEntryHref,
    },
  });
  const startHref = startResolution.href;
  const summary = describeStartTarget(
    startResolution.entryId,
    webDone,
    pending,
    startResolution.hasAnyProgress,
  );
  const startEntry = allEntries.find(item => item.id === startResolution.entryId);
  const lastVisitedEntry = startResolution.lastVisitedEntryId
    ? allEntries.find(item => item.id === startResolution.lastVisitedEntryId)
    : undefined;

  function status(id: string): { text: string; complete: boolean; title?: string } | undefined {
    if (id === 'web-basics') {
      return {
        text: `已完成 ${webDone} / 4 节`,
        complete: webDone >= 4,
        title: '网页实验草稿会自动保存在当前浏览器',
      };
    }
    if (id === 'portfolio') {
      if (!works.data) return undefined;
      if (works.data.length === 0) {
        return { text: '尚未创建作品 · 选个模板即可起步', complete: false };
      }
      const ready = works.data.filter(work => work.state === 'evidence-ready').length;
      return { text: `已完成 ${ready} / ${works.data.length} 件作品证据`, complete: ready > 0 };
    }
    if (id === 'tlias') {
      const currentChapter = tliasChapters.find(chapter => chapter.id === records.tlias);
      return {
        text: currentChapter
          ? `上次学到：${currentChapter.title}`
          : `共 ${tliasChapters.length} 章 · 按需自查实战`,
        complete: false,
      };
    }
    if (id === 'bridge') {
      return {
        text: `联调自查 ${selected.size} / ${taskWebsiteChecks.length} 项`,
        complete: selected.size === taskWebsiteChecks.length,
      };
    }
    if (id === 'read') {
      const tasks = courses['task-manager'];
      const boot = courses['boot-foundations'];
      if (!tasks && !boot) return undefined;
      const readDone = Boolean(tasks?.completions.some(item => item.stageId === 'a-read'));
      const bootDone = boot?.completedCount ?? 0;
      const bootTotal = boot?.totalCodeStages ?? 4;
      const bootNote = !readDone && bootDone > 0 && bootTotal > 0 ? ` · Boot 预备 ${bootDone}/${bootTotal}` : '';
      return { text: `正式通关 ${readDone ? 1 : 0} / 1 关${bootNote}`, complete: readDone };
    }
    if (id === 'create' || id === 'interact') {
      const required = id === 'create' ? ['a-create'] : ['a-update-delete', 'a-validation', 'a-pagination'];
      const progress = courses['task-manager'];
      if (!progress) return undefined;
      const completed = required.filter(stage =>
        progress.completions.some(item => item.stageId === stage),
      ).length;
      return { text: `正式通关 ${completed} / ${required.length} 关`, complete: completed === required.length };
    }
    const course = courses[id as WebsiteCourse];
    return course
      ? {
          text: `正式通关 ${course.completedCount} / ${course.totalCodeStages} 关`,
          complete: course.completedCount >= course.totalCodeStages && course.totalCodeStages > 0,
        }
      : undefined;
  }

  const stageDoneCounts = pathStages.map(
    stage => stage.entries.filter(entry => status(entry.id)?.complete).length,
  );
  const foundationsDone = stageDoneCounts[0] === pathStages[0].entries.length;
  const buildDone = stageDoneCounts[1] === pathStages[1].entries.length;
  const currentStageIndex = pathStages.findIndex(stage =>
    stage.entries.some(entry => entry.id === startResolution.entryId),
  );

  const stageOverviewStates: StageOverviewState[] = pathStages.map((stage, index) => {
    const done = stageDoneCounts[index];
    const total = stage.entries.length;
    const isComplete = index < 2 ? done === total : done > 0;
    const isCurrent = currentStageIndex === index;
    const overviewStatus = isComplete ? 'complete' : isCurrent ? 'active' : 'upcoming';
    const summaryText = index < 2 ? `${done} / ${total} 步` : done > 0 ? `已推进 ${done} 项` : '3 选 1';
    return { doneCount: done, totalCount: total, status: overviewStatus, summaryText };
  });

  const electivesUpcoming = !foundationsDone && !buildDone;

  return (
    <div className="page path-page website-path" data-tour-ready="explore-home">
      <section className="website-command" aria-labelledby="website-path-title">
        <header className="website-command-heading">
          <div>
            <h1 id="website-path-title">从零做网站</h1>
            <p>围绕同一个待办项目，从零搭网页、写 Java 接口、接 MySQL，一步步拼出能跑的完整网站。</p>
          </div>
        </header>

        <PathOverviewRail
          stageStates={stageOverviewStates}
          capabilities={capabilities}
          capabilityLabels={capabilityLabels}
          litCount={litCount}
        />

        <div className="website-start" data-tour="explore-start">
          <div className="website-start-info">
            <div className="website-start-eyebrow">
              <span className="website-stage-pill">{summary.stageLabel}</span>
              <span className="website-start-state">{summary.badgeText}</span>
              {startEntry && 'time' in startEntry && startEntry.time && (
                <span className="website-start-meter">
                  <Clock3 size={13} aria-hidden="true" />
                  {startEntry.time}
                </span>
              )}
            </div>
            <h2>{summary.nextTitle}</h2>
            {startEntry?.deliverable && <p>{startEntry.deliverable}</p>}
            {lastVisitedEntry && startResolution.lastVisitedHref && (
              <p className="website-start-visited-row">
                之前刚看过：
                <TaskLink className="website-start-visited" to={startResolution.lastVisitedHref}>
                  {lastVisitedEntry.title}
                </TaskLink>
              </p>
            )}
          </div>
          <ActionButton
            href={startHref}
            label={summary.cta}
            className="button primary website-start-cta"
          />
        </div>

        {unavailable && (
          <button className="text-button" type="button" onClick={retry}>
            重新读取学习记录
          </button>
        )}
      </section>

      <section className="website-map website-stage-map" aria-label="建站路线">
        {pathStages.map((stage, index) => {
          const isBuildTimeline = stage.id === 'build';
          const isElectivesUpcoming = stage.id === 'electives' && electivesUpcoming;
          const stageDone = stageDoneCounts[index];
          return (
            <section
              id={'website-stage-section-' + (index + 1)}
              className="website-stage"
              data-stage={index + 1}
              data-upcoming={isElectivesUpcoming || undefined}
              key={stage.title}
              aria-labelledby={'website-stage-' + index}
            >
              <header
                className="website-stage-header"
                data-tour={index === 0 ? 'explore-stages' : undefined}
              >
                <span className="website-stage-badge" aria-hidden="true">
                  {stageBadges[index]}
                </span>
                <div className="website-stage-title">
                  <div className="website-stage-heading-row">
                    <h2 id={'website-stage-' + index}>
                      {stageTags[index]} · {stage.title}
                    </h2>
                    <DifficultyBadge level={stage.level} to={stage.through} />
                    <span className="website-stage-mode">{stage.modeLabel}</span>
                    {index < 2 ? (
                      <span className="website-stage-counter">
                        {stageDone} / {stage.entries.length} 已完成
                      </span>
                    ) : (
                      isElectivesUpcoming && (
                        <span className="website-stage-unlock-hint">
                          完成前两阶段后解锁推荐 · 可随时提前预览
                        </span>
                      )
                    )}
                  </div>
                  <p>{stage.goal}</p>
                </div>
              </header>

              <ol
                className={
                  isBuildTimeline ? 'website-stage-grid website-stage-timeline' : 'website-stage-grid'
                }
                role="list"
              >
                {stage.entries.map((entry, entryIndex) => {
                  const progress = status(entry.id);
                  const entryHref =
                    entry.id === 'http-json-basics'
                      ? httpEntryHref
                      : entry.id === 'sql-foundations'
                        ? sqlEntryHref
                        : entry.id === 'collaboration'
                          ? collaborationEntryHref
                          : entry.id === 'tlias'
                            ? tliasEntryHref
                            : entry.href;
                  const isCurrent = startResolution.entryId === entry.id;
                  const hasDisclosure = 'links' in entry || 'course' in entry;

                  return (
                    <li
                      key={entry.id}
                      className="website-stage-card"
                      data-complete={progress?.complete || undefined}
                      data-current={isCurrent || undefined}
                      data-step={entry.stepLabel}
                    >
                      {isBuildTimeline && (
                        <div className="website-timeline-marker" aria-hidden="true">
                          <span className="website-timeline-dot">
                            {progress?.complete ? <Check size={14} /> : entry.stepLabel}
                          </span>
                        </div>
                      )}

                      <div className="website-card-body">
                        <div className="website-card-step-row">
                          {index === 0 && (
                            <span className="website-step-connector" aria-hidden="true">
                              <span className="website-step-num">0{entryIndex + 1}</span>
                            </span>
                          )}
                          <span className="website-step-kicker">
                            {isBuildTimeline && 'milestoneTag' in entry
                              ? `第 ${entryIndex + 1} 站 · ${entry.milestoneTag}`
                              : entry.stepLabel}
                          </span>
                          {progress?.complete ? (
                            <span className="website-done-badge">
                              <Check size={12} aria-hidden="true" />
                              已通关
                            </span>
                          ) : (
                            isCurrent && <span className="website-current-badge">当前这一步</span>
                          )}
                        </div>

                        <div className="website-card-head">
                          <h3>{index === 0 ? `${entryIndex + 1}. ${entry.title}` : entry.title}</h3>
                        </div>

                        <div className="website-station-meta">
                          <DifficultyBadge level={entry.level} />
                          {'detail' in entry && entry.detail && <span>{entry.detail}</span>}
                          {'time' in entry && entry.time && (
                            <span>
                              <Clock3 size={14} aria-hidden="true" />
                              {entry.time}
                            </span>
                          )}
                        </div>

                        <p className="website-card-desc">{entry.result}</p>
                        {'deliverable' in entry && entry.deliverable && isBuildTimeline && (
                          <p className="website-card-deliverable">本步产出：{entry.deliverable}</p>
                        )}
                      </div>

                      <div className="website-card-footer">
                        {progress && (
                          <small className="website-card-progress" title={progress.title}>
                            {progress.text}
                          </small>
                        )}
                        <div className="website-station-actions">
                          <ActionButton
                            href={entryHref}
                            label={entry.action}
                            className={`button ${isCurrent ? 'primary' : 'secondary'}`}
                          />
                        </div>
                        {hasDisclosure ? (
                          <details className="website-stage-details">
                            <summary>
                              {'links' in entry ? '配套关卡与网页步骤' : '详细章节与逐课练习'}
                            </summary>
                            {'links' in entry && (
                              <ul>
                                {entry.links.map(([label, href]) => (
                                  <li key={href}>
                                    <TaskLink to={href}>{label}</TaskLink>
                                  </li>
                                ))}
                              </ul>
                            )}
                            {'course' in entry && (
                              <JourneyDirectory
                                newTabs
                                selection={modulesForCourse(entry.course)}
                                from="/path"
                                label={entry.title + '逐课练习'}
                              />
                            )}
                          </details>
                        ) : (
                          !isBuildTimeline && (
                            <p className="website-stage-footnote">
                              {entry.id === 'web-basics'
                                ? '包含 4 节网页互动实验，草稿实时保存'
                                : `包含 ${tliasChapters.length} 章讲义与多表业务拆解`}
                            </p>
                          )
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>

              {index === 1 && (
                <details
                  className="website-recipe-details"
                  open={hash === '#website-recipes' || undefined}
                >
                  <summary>
                    选做 · 换张表就是另一个网站 <DifficultyBadge level="实战" />
                  </summary>
                  <WebsiteRecipes
                    hideHeading
                    finished={
                      taskApiPassed(courses['task-manager']) &&
                      selected.size === taskWebsiteChecks.length
                    }
                  />
                </details>
              )}
            </section>
          );
        })}
      </section>
    </div>
  );
}
