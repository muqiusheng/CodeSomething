import type { LearningProgress, LearningResume } from '../../api/learning-api';
import { homeContext } from '../home/home-context.mjs';
import type { readStudyPosition } from '../learning/journey/study-position';

export const websiteProjects = {
  'http-json-basics': { slug: 'backend-foundations', version: '1.1.0' },
  'sql-foundations': { slug: 'sql-foundations', version: '1.0.0' },
  'boot-foundations': { slug: 'boot-foundations', version: '1.0.0' },
  'task-manager': { slug: 'task-manager', version: '1.0.0' },
  collaboration: { slug: 'collaboration', version: '1.0.0' },
} as const;

export type WebsiteCourse = keyof typeof websiteProjects;
type ProgressByCourse = Partial<Record<WebsiteCourse, LearningProgress | null>>;
export type WebsiteWork = { route: string; state: string; createdAt: string };
type StudyPosition = ReturnType<typeof readStudyPosition>;
export type ResumeLink = { courseId: string; href: string };

export function websiteResume(
  resume: LearningResume | null,
  local: StudyPosition,
  works: WebsiteWork[] | null,
  tliasChapter: string | undefined,
  courses: ProgressByCourse = {},
): ResumeLink | undefined {
  const context = homeContext(resume, local);
  const work = works?.[0];
  const active = resume?.session;
  const evidence = Object.entries(courses)
    .flatMap(([courseId, progress]) =>
      (progress?.completions ?? []).map(completion => ({ courseId, time: Date.parse(completion.completedAt) })))
    .sort((a, b) => b.time - a.time)[0];
  const workTime = Date.parse(work?.createdAt ?? '');
  const savedTime = Math.max(Date.parse(active?.updatedAt ?? '') || 0, local?.updatedAt ?? 0);
  if (work && workTime > savedTime && workTime > (evidence?.time ?? 0)) {
    return { courseId: 'portfolio', href: work.route };
  }
  if (!context.firstVisit && context.href !== '/projects'
      && (active || local || !evidence || evidence.courseId === context.courseId)) {
    return { courseId: context.courseId, href: context.href };
  }
  if (evidence && Object.hasOwn(websiteProjects, evidence.courseId)) {
    const { slug } = websiteProjects[evidence.courseId as WebsiteCourse];
    return { courseId: evidence.courseId, href: '/projects/' + slug };
  }
  if (work) return { courseId: 'portfolio', href: work.route };
  if (tliasChapter) return { courseId: 'tlias', href: '/learn/tlias/' + tliasChapter };
}

export function taskApiPassed(progress:LearningProgress|null|undefined){
  return ['a-read','a-create','a-update-delete'].every(stage=>progress?.completions.some(completion=>completion.stageId===stage));
}

export function defaultCourseEntryHref(courseId:string, progress?:LearningProgress|null):string {
  switch(courseId){
    case 'http-json-basics':
    case 'backend-foundations': {
      const hasDone = Boolean(progress?.completedCount);
      const passed = progress?.passedPractices ?? [];
      if (!hasDone && !passed.length) {
        return '/learn/http-json/1.1/workspace?tab=' + encodeURIComponent('任务') + '&step=console';
      }
      if (!hasDone && passed.includes('workspace') && !passed.includes('workspace-http-text')) {
        return '/learn/http-json/1.1/workspace?tab=' + encodeURIComponent('任务') + '&step=text';
      }
      if (!hasDone && passed.includes('workspace-http-text')) {
        return '/learn/http-json/1.1/request?tab=' + encodeURIComponent('任务') + '&step=request-log';
      }
      const nextStage = progress?.nextCodeStage || 'workspace';
      if (nextStage === 'workspace') {
        return '/learn/http-json/1.1/workspace?tab=' + encodeURIComponent('任务') + '&step=console';
      }
      return '/learn/http-json/1.1/' + nextStage + '?tab=' + encodeURIComponent('任务');
    }
    case 'sql-foundations':
      return '/learn/sql/1.0/' + (progress?.nextCodeStage || 'db-connect');
    case 'boot-foundations':
      return '/learn/boot-foundations/1.0/' + (progress?.nextCodeStage || 'boot-start');
    case 'task-manager':
      return '/learn/task-manager/1.0/' + (progress?.nextCodeStage || 'a-read');
    case 'collaboration':
      return '/learn/collaboration/1.0/' + (progress?.nextCodeStage || 'b-login');
    case 'tlias':
      return '/learn/tlias/start';
    case 'portfolio':
    case 'independent':
      return '/portfolio';
    default:
      return '/projects/' + courseId;
  }
}

type CapabilityState = '已点亮' | '进行中' | '待解锁' | '读取中' | '暂不可读';

export function websiteCapabilities(
  courses: ProgressByCourse,
  works: WebsiteWork[] | null,
  resume: ResumeLink | undefined,
  failures: ReadonlySet<string> = new Set(),
  activeCourse = resume?.courseId,
  taskWebsiteChecked = 0,
) {
  const http = courses['http-json-basics'];
  const sql = courses['sql-foundations'];
  const boot = courses['boot-foundations'];
  const tasks = courses['task-manager'];
  const teams = courses.collaboration;
  const passed = (progress: LearningProgress | null | undefined, ...stages: string[]) =>
    stages.every(stage => progress?.completions.some(completion => completion.stageId === stage));
  const started = (course: WebsiteCourse) =>
    activeCourse === course || Boolean(courses[course]?.completedCount || courses[course]?.passedPractices?.length);
  const taskApiReady = taskApiPassed(tasks);
  const apiState=taskApiReady?'增删改查接口已通过':tasks?'增删改查接口待通过':failures.has('task-manager')?'接口记录暂不可读':'正在读取接口记录';
  const databaseRestartVerified = passed(boot, 'boot-jdbc');
  const capabilities = [
    { title: '浏览器能打开我的 Java 程序', complete: Boolean(http?.passedPractices?.includes('workspace-http-text') || passed(http, 'run-server')), active: started('http-json-basics'), sources: ['http-json-basics'] },
    { title: '网页能读懂数据并礼貌处理 404', complete: passed(http, 'fix-response') || passed(http, 'transfer'), active: started('http-json-basics'), sources: ['http-json-basics'] },
    { title: '网站拥有数据库记忆，关机不丢数据', complete: databaseRestartVerified, active: started('sql-foundations') || started('boot-foundations'), sources: ['sql-foundations', 'boot-foundations'],
      detail: passed(sql, 'sql-write') && !databaseRestartVerified ? '已验证任务写入与读回，接上 Java 后可做重启验证。' : undefined },
    { title: '换上 Spring Boot 专业后台引擎', complete: passed(boot, 'boot-start', 'boot-http', 'boot-layers', 'boot-jdbc'), active: started('boot-foundations'), sources: ['boot-foundations'] },
    { title: '网页按钮能真正增删改查数据库', complete: taskApiReady && taskWebsiteChecked===4, active: started('task-manager') || taskWebsiteChecked>0, sources: ['task-manager'],
      detail: apiState+'（平台） · '+(taskWebsiteChecked===4?'本机网页联调已自查':'本机网页自查')+' '+taskWebsiteChecked+'/4' },
    { title: '进阶：加上登录权限，或做出独立作品', complete: passed(teams, 'b-login', 'b-roles') || Boolean(works?.some(work => work.state === 'evidence-ready')),
      active: started('collaboration') || Boolean(works?.length), sources: ['collaboration', 'portfolio'] },
  ];
  return capabilities.map(({ title, detail, complete, active, sources }) => {
    const unavailable = sources.some(source => !(source === 'portfolio' ? works : courses[source as WebsiteCourse]));
    const state: CapabilityState = complete ? '已点亮' : active ? '进行中' : !unavailable ? '待解锁'
      : sources.some(source => failures.has(source)) ? '暂不可读' : '读取中';
    return { title, detail, state };
  });
}

function hasStage(progress: LearningProgress | null | undefined, stageId: string): boolean {
  return Boolean(progress?.completions.some(item => item.stageId === stageId));
}

function isCourseDone(progress: LearningProgress | null | undefined): boolean {
  if (!progress) return false;
  if (progress.projectCompleted) return true;
  return progress.totalCodeStages > 0 && progress.completedCount >= progress.totalCodeStages;
}

export function matchEntryIdForHref(href: string, courses: ProgressByCourse = {}): string | undefined {
  if (!href) return undefined;
  if (href.startsWith('/learn/web-basics')) return 'web-basics';
  if (href.includes('http-json') || href.includes('backend-foundations')) return 'http-json-basics';
  if (href.includes('/learn/sql') || href.includes('sql-foundations')) return 'sql-foundations';
  if (href.includes('boot-foundations')) return 'read';
  if (href.includes('tab=website') || href.includes('a-transfer')) return 'bridge';
  if (href.includes('a-create') || href.includes('feature=create')) return 'create';
  if (href.includes('a-update-delete') || href.includes('a-validation') || href.includes('a-pagination')) return 'interact';
  if (href.includes('a-read') || href.includes('feature=read')) return 'read';
  if (href.includes('task-manager')) {
    const tasks = courses['task-manager'];
    if (!hasStage(tasks, 'a-read')) return 'read';
    if (!hasStage(tasks, 'a-create')) return 'create';
    if (!['a-update-delete', 'a-validation', 'a-pagination'].every(stage => hasStage(tasks, stage))) return 'interact';
    return 'bridge';
  }
  if (href.includes('collaboration')) return 'collaboration';
  if (href.includes('tlias')) return 'tlias';
  if (href.includes('portfolio')) return 'portfolio';
  return undefined;
}

export type PathStartOptions = {
  position: ResumeLink | undefined;
  webDone: number;
  courses: ProgressByCourse;
  works: WebsiteWork[] | null | undefined;
  selectedChecks: number;
  defaultEntryHrefs: {
    http: string;
    sql: string;
    collaboration: string;
    tlias: string;
  };
};

export type PathStartResolution = {
  href: string;
  entryId: string;
  hasAnyProgress: boolean;
  lastVisitedHref?: string;
  lastVisitedEntryId?: string;
};

export function resolvePathStart({
  position,
  webDone,
  courses,
  works,
  selectedChecks,
  defaultEntryHrefs,
}: PathStartOptions): PathStartResolution {
  const hasAnyProgress =
    webDone > 0 ||
    selectedChecks > 0 ||
    Boolean(works?.length) ||
    Object.values(courses).some(course => Boolean(course?.completedCount || course?.passedPractices?.length));

  if (!hasAnyProgress) {
    const visitedEntryId = position?.href ? matchEntryIdForHref(position.href, courses) : undefined;
    return {
      href: '/learn/web-basics',
      entryId: 'web-basics',
      hasAnyProgress: false,
      ...(position?.href && visitedEntryId && visitedEntryId !== 'web-basics'
        ? { lastVisitedHref: position.href, lastVisitedEntryId: visitedEntryId }
        : {}),
    };
  }

  if (position?.href) {
    const matched = matchEntryIdForHref(position.href, courses);
    if (matched) {
      return { href: position.href, entryId: matched, hasAnyProgress: true };
    }
  }

  if (webDone < 4) return { href: '/learn/web-basics', entryId: 'web-basics', hasAnyProgress: true };
  if (!isCourseDone(courses['http-json-basics'])) {
    return { href: defaultEntryHrefs.http, entryId: 'http-json-basics', hasAnyProgress: true };
  }
  if (!isCourseDone(courses['sql-foundations'])) {
    return { href: defaultEntryHrefs.sql, entryId: 'sql-foundations', hasAnyProgress: true };
  }
  const tasks = courses['task-manager'];
  if (!hasStage(tasks, 'a-read')) {
    return { href: '/learn/task-manager/1.0/a-read', entryId: 'read', hasAnyProgress: true };
  }
  if (!hasStage(tasks, 'a-create')) {
    return { href: '/learn/task-manager/1.0/a-create', entryId: 'create', hasAnyProgress: true };
  }
  if (!['a-update-delete', 'a-validation', 'a-pagination'].every(stage => hasStage(tasks, stage))) {
    return { href: '/learn/task-manager/1.0/a-update-delete', entryId: 'interact', hasAnyProgress: true };
  }
  if (selectedChecks < 4) {
    return { href: '/projects/task-manager?tab=website', entryId: 'bridge', hasAnyProgress: true };
  }
  return { href: '/portfolio', entryId: 'portfolio', hasAnyProgress: true };
}
