import type { Difficulty } from '../../components/shared/DifficultyBadge';

export const webBasicsPath = '/learn/web-basics';
export const bridgePath = '/projects/task-manager?tab=website';

export type PathEntry = {
  id: string;
  stepLabel: string;
  milestoneTag?: string;
  title: string;
  level: Difficulty;
  detail?: string;
  time?: string;
  href: string;
  action: string;
  deliverable?: string;
  result: string;
  course?: string;
  links?: readonly (readonly [string, string])[];
};

export type PathStage = {
  id: string;
  shortTitle: string;
  title: string;
  level: Difficulty;
  through: Difficulty;
  modeLabel: string;
  outcome: string;
  goal: string;
  entries: readonly PathEntry[];
};

export const pathStages = [
 {
  id:'foundations',
  shortTitle:'备齐三块零件',
  title:'最小前置与搭出第一个网页壳子',
  level:'入门',
  through:'基础',
  modeLabel:'按 1 → 2 → 3 顺序完成',
  outcome:'做出待办网页 + Java 回话 + MySQL 建表',
  goal:'先做出看得见的待办页，再学让 Java 回话和用 MySQL 留住数据。',
  entries:[
   {id:'web-basics', stepLabel:'第 1 步 · 做网页', title:'亲手搭出我的第一个极简网页', level:'入门', detail:'4 节实验', time:'约 1 小时', href:webBasicsPath, action:'开始 4 节迷你网页实验', deliverable:'得到一个可添加、勾选的待办网页雏形', result:'从空白搭出待办页，加上样式、添加按钮和模拟请求。草稿留给后面的模块继续用。'},
   {id:'http-json-basics', stepLabel:'第 2 步 · 写接口', title:'让 Java 给网页回话', level:'入门', detail:'12 节实践', time:'约 3–5 小时', href:'/projects/backend-foundations', action:'进入 Java 请求练习', deliverable:'用 Java 接住网页请求并返回规范 JSON', result:'用你会的 Java 接住网页发来的请求，返回任务 JSON，找不到时说明原因。', course:'http-json-basics'},
   {id:'sql-foundations', stepLabel:'第 3 步 · 建数据库', title:'给网站装上永久记忆', level:'基础', detail:'6 章 30 小节', time:'约 3–5 小时', href:'/projects/sql-foundations', action:'进入 MySQL 练习', deliverable:'设计待办数据表并掌握增删改查 SQL', result:'为待办建表并练习增删改查，让任务重启后还在。', course:'sql-foundations'},
  ],
 },
 {
  id:'build',
  shortTitle:'拼装完整网站',
  title:'分段拼装我的第一个完整网站',
  level:'基础',
  through:'进阶',
  modeLabel:'同一工程 4 步累加',
  outcome:'在同一个工程里跑通增删改查与真实前后端联调',
  goal:'沿用第一步的网页和同一份项目 A 工程。从只读到完整交互，每次只接一组新功能。',
  entries:[
   {id:'read', stepLabel:'A', milestoneTag:'只读展示', title:'模块 A · 只读展示', level:'基础', detail:'读取与 Boot 起步', time:'约 1–2 小时', href:'/learn/task-manager/1.0/a-read', action:'进入项目 A · 读取任务', deliverable:'网页首次真实读出 MySQL 里的待办列表', result:'在项目 A 用 Spring Boot 从 MySQL 读取任务数组，让自己的网页显示数据库里的待办。需要时先补练 Boot。', course:'boot-foundations', links:[
    ['补练 Spring Boot 连接 MySQL','/learn/boot-foundations/1.0/boot-jdbc'],
    ['把自己的网页接成只读列表',bridgePath+'&feature=read'],
   ]},
   {id:'create', stepLabel:'B', milestoneTag:'新增存库', title:'模块 B · 新增存库', level:'基础', detail:'POST 入库', time:'约 1 小时', href:'/learn/task-manager/1.0/a-create', action:'进入新增关', deliverable:'点网页添加按钮把新任务真正写进数据库', result:'把原来的输入框和添加按钮接到 POST。提交后从 MySQL 重读，刷新网页和重启服务都能看到新任务。', links:[
    ['把原来的添加按钮接到 POST',bridgePath+'&feature=create'],
   ]},
   {id:'interact', stepLabel:'C', milestoneTag:'完整交互', title:'模块 C · 完整交互', level:'进阶', detail:'改删 · 校验 · 分页', time:'约 2–3 小时', href:'/learn/task-manager/1.0/a-update-delete', action:'进入修改与删除关', deliverable:'在同一网页补齐勾选、编辑、删除、报错提示与分页', result:'在原列表加上勾选、编辑和删除，再把表单错误与分页结果显示在同一个网页上。', links:[
    ['校验与统一错误','/learn/task-manager/1.0/a-validation'],
    ['稳定分页与筛选','/learn/task-manager/1.0/a-pagination'],
    ['在原网页接好完整交互',bridgePath],
   ]},
   {id:'bridge', stepLabel:'D', milestoneTag:'联调收官', title:'模块 D · 联调与换题材巩固', level:'进阶', detail:'4 项真接口联调', time:'约 1–2 小时', href:bridgePath, action:'打开网页联调工坊', deliverable:'把亲手写的网页放进工程完成全链路联调', result:'把亲手写的网页放进当前工程，用真实接口检查读写、错误和分页。联调完成后可选一个新题材复刻。', links:[
    ['项目 A · 书签迁移与回归测试','/learn/task-manager/1.0/a-transfer'],
   ]},
  ],
 },
 {
  id:'electives',
  shortTitle:'选方向做作品',
  title:'进阶功能实战与独立作品',
  level:'进阶',
  through:'综合',
  modeLabel:'完成后 3 选 1',
  outcome:'按兴趣三选一，做出可演示的进阶业务或独立作品',
  goal:'第一个网站做好后，选一个方向继续。',
  entries:[
   {id:'collaboration', stepLabel:'方向一 · 权限协作', title:'项目 B · 多人登录与权限', level:'进阶', detail:'8 章 33 小节', time:'约 8–12 小时', href:'/projects/collaboration', action:'进入项目 B', deliverable:'做出多账号登录与按权限隔离数据的协作工程', result:'让不同账号登录后，只能访问自己有权限的计划和任务。', course:'collaboration'},
   {id:'tlias', stepLabel:'方向二 · 多表后台', title:'Tlias · 多表教务后台实战', level:'实战', detail:'14 章 56 小节', time:'约 14–20 小时', href:'/projects/tlias', action:'进入 Tlias 实战', deliverable:'完成部门、员工、班级与学员等多表联动后台', result:'管理部门、员工、班级与学员，练习多表查询和后台业务。'},
   {id:'portfolio', stepLabel:'方向三 · 独立作品', title:'独立作品 C · 手把手作品工坊', level:'综合', detail:'5 步工坊', time:'按自己节奏', href:'/portfolio', action:'选择作品模板', deliverable:'独立做出可运行、能向别人讲清的个人作品', result:'选一个生活里的题材，沿五步里程碑做出能运行、能演示的作品。', course:'portfolio'},
  ],
 },
] as const satisfies readonly PathStage[];
