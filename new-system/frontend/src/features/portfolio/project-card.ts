import type {LearningProgress} from '../../api/learning-api';
import {markdownText} from '../../components/shared/markdown-export.ts';
import type {Work} from './Portfolio';
import {parseDesign} from './portfolio-design.ts';

export const taskRecapPrompts = [
  '这是什么项目，解决了什么问题？',
  '选一条做过的操作，讲清请求怎样到达数据库。',
  '说一个关键取舍，以及你用什么结果验证它。',
] as const;
export type TaskRecap = [string, string, string];

const taskChecks = [
  ['a-read', '读取任务：GET /api/tasks、GET /api/tasks/{id}，覆盖空列表和 404'],
  ['a-create', '新增任务：POST /api/tasks，验证生成编号和写入后读回'],
  ['a-update-delete', '修改和删除：PUT /api/tasks/{id}、DELETE /api/tasks/{id}，核对目标记录'],
  ['a-validation', '输入校验：POST /api/tasks 对非法输入返回 400，并检查数据库无误写'],
  ['a-pagination', '状态筛选和稳定分页：GET /api/tasks?completed=false&page=0&size=2'],
  ['a-transfer', '书签迁移：/api/bookmarks 的读写、分页和重启后持久化'],
] as const;

const portfolioChecks = [
  ['应用启动：GET /api/health', '应用可启动'],
  ['登录：POST /api/auth/login，校验登录失败和两位测试用户登录', '密码错误拒绝', '登录 alice', '登录 bob'],
  ['资源与余量：GET /api/resources，核验身份和余量', '资源要求身份', '初始资源与容量'],
  ['创建预约：POST /api/reservations，验证非法输入、扣减余量和防超卖', '非法预约拒绝', '预约原子扣减', '不足库存无副作用', '并发争抢不能超卖'],
  ['查询本人预约：GET /api/reservations，验证用户隔离和资源筛选', '身份隔离与伪造userId无效', '资源筛选'],
  ['取消预约：DELETE /api/reservations/{id}，核验归属和重复取消', '他人不能取消', '幂等取消0', '幂等取消1'],
  ['批量预约：POST /api/reservations/batch，核验整批回滚和重复资源校验', '批量成功', '失败整批回滚', '重复资源累计校验'],
  ['网页入口：GET / 返回带业务表单的 HTML', '部署前端入口'],
  ['重启后可读回预约和余量', '部署重启持久化'],
] as const;

const stack = '课程工程采用 Java、Spring Boot、MySQL 和 Maven。';
const section = (title: string, lines: string[]) => '## ' + title + '\n\n' + lines.join('\n');
const notes = (value: string, empty = '待填写') => value.trim()
  ? value.trim().split(/\r?\n/).map(line => '> ' + markdownText(line)).join('\n') : empty;
const code = (value: string) => '\x60' + value + '\x60';

function card(title: string, verified: string[], pending: string[], sections: string[]) {
  return [
    '# ' + markdownText(title.replace(/\s+/g, ' ')) + ' · 项目简历与讲解卡片',
    section('技术栈', [stack]),
    section('已验证接口与能力', verified.length ? verified.map(value => '- ' + value) : ['暂无符合条件的通过记录。']),
    ...(pending.length ? [section('待完成', pending.map(value => '- ' + value))] : []),
    ...sections,
  ].join('\n\n') + '\n';
}

export function taskProjectCard(progress: LearningProgress, recap: TaskRecap) {
  const evidence = new Map(progress.completions.filter(completion => completion.courseId === 'task-manager'
    && completion.courseVersion === progress.courseVersion && completion.jobId && completion.snapshotDigest)
    .map(completion => [completion.stageId, completion]));
  const digests = new Map([...evidence].map(([stage, completion]) => [stage, completion.snapshotDigest]));
  if (progress.courseId === 'task-manager') {
    for (const check of progress.projectChecks ?? []) digests.set(check.stageId, check.snapshotDigest);
  }
  const verified = taskChecks.flatMap(([stage, label]) => {
    const digest = digests.get(stage);
    return digest ? [label + '（通过快照 ' + code(digest.slice(0, 12)) + '）'] : [];
  });
  const pending = taskChecks.filter(([stage]) => !digests.get(stage)).map(([, label]) => label);
  return card('项目 A · 待办任务管理', verified, pending, [
    section('数据表摘要（课程工程）', [
      '- ' + code('tasks') + '：id 标识任务，title 保存标题，completed 保存完成状态。',
      ...(digests.get('a-transfer') ? ['- ' + code('bookmarks') + '：id 标识书签，title 保存标题，saved 保存收藏状态。'] : []),
    ]),
    section('关键取舍（学员自述）', [notes(recap[2])]),
    section('面试讲解提纲 · 3 句话讲清项目', taskRecapPrompts.map((prompt, index) =>
      '### ' + prompt + '\n\n' + notes(recap[index]) + '\n')),
  ]);
}

export function portfolioProjectCard(work: Work) {
  const latest = work.checks.at(-1);
  const evidence = latest?.design_revision === work.revision && latest.status === 'passed'
    && latest.report?.functionalPassed && latest.report.snapshotDigest === latest.digest ? latest : undefined;
  const passed = new Set(evidence?.report?.assertions.filter(assertion => assertion.passed).map(assertion => assertion.name));
  const verified: string[] = [];
  const pending: string[] = [];
  for (const [label, ...checks] of portfolioChecks) {
    (checks.every(check => passed.has(check)) ? verified : pending).push(label);
  }
  const design = parseDesign(work.design);
  const explanation = work.explanations.find(item => item.check_id === evidence?.id && item.digest === evidence?.digest)?.payload;
  return card(work.theme, verified, pending, [
    ...(evidence ? [section('验证依据', ['设计版本 ' + work.revision + ' · 通过快照 ' + code(evidence.digest.slice(0, 12))])] : []),
    section('数据表摘要（学员设计）', [notes(design.tables, '尚未填写数据表设计。')]),
    section('关键取舍（学员自述）', [notes(explanation?.tradeoff || design.failure)]),
    section('面试讲解提纲（学员自述）', [
      ['项目目标与范围', design.scope || design.legacy],
      ['从请求到数据库', explanation?.flow],
      ['失败场景与验证方式', explanation?.failure || design.failure],
      ['本地运行与演示', explanation?.deployment],
    ].map(([label, value]) => '### ' + label + '\n\n' + notes(value ?? '') + '\n')),
  ]);
}
