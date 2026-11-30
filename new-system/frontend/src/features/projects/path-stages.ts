export const webBasicsPath = '/learn/web-basics';
export const bridgePath = '/projects/task-manager?tab=website';

export const pathStages = [
 {
  title:'最小前置与搭出第一个网页壳子', level:'入门', through:'基础', goal:'先做出看得见的待办页，再学让 Java 回话和用 MySQL 留住数据。',
  entries:[
   {id:'web-basics', title:'亲手搭出我的第一个极简网页', level:'入门', detail:'4 节实验', time:'约 1 小时', href:webBasicsPath, action:'开始 4 节迷你网页实验', result:'从空白搭出待办页，加上样式、添加按钮和模拟请求。草稿留给后面的模块继续用。'},
   {id:'http-json-basics', title:'让 Java 给网页回话', level:'入门', detail:'12 节实践', time:'约 3–5 小时', href:'/projects/backend-foundations', action:'进入 Java 请求练习', result:'用你会的 Java 接住网页发来的请求，返回任务 JSON，找不到时说明原因。', course:'http-json-basics'},
   {id:'sql-foundations', title:'给网站装上永久记忆', level:'基础', detail:'6 章 30 小节', time:'约 3–5 小时', href:'/projects/sql-foundations', action:'进入 MySQL 练习', result:'为待办建表并练习增删改查，让任务重启后还在。', course:'sql-foundations'},
  ],
 },
 {
  title:'分段拼装我的第一个完整网站', level:'基础', through:'进阶', goal:'沿用第一步的网页和同一份项目 A 工程。从只读到完整交互，每次只接一组新功能。',
  entries:[
   {id:'read', title:'模块 A · 只读展示', level:'基础', href:'/learn/task-manager/1.0/a-read', action:'进入项目 A · 读取任务', result:'在项目 A 用 Spring Boot 从 MySQL 读取任务数组，让自己的网页显示数据库里的待办。需要时先补练 Boot。', course:'boot-foundations', links:[
    ['补练 Spring Boot 连接 MySQL','/learn/boot-foundations/1.0/boot-jdbc'],
    ['把自己的网页接成只读列表',bridgePath+'&feature=read'],
   ]},
   {id:'create', title:'模块 B · 新增存库', level:'基础', href:'/learn/task-manager/1.0/a-create', action:'进入新增关', result:'把原来的输入框和添加按钮接到 POST。提交后从 MySQL 重读，刷新网页和重启服务都能看到新任务。', links:[
    ['把原来的添加按钮接到 POST',bridgePath+'&feature=create'],
   ]},
   {id:'interact', title:'模块 C · 完整交互', level:'进阶', href:'/learn/task-manager/1.0/a-update-delete', action:'进入修改与删除关', result:'在原列表加上勾选、编辑和删除，再把表单错误与分页结果显示在同一个网页上。', links:[
    ['校验与统一错误','/learn/task-manager/1.0/a-validation'],
    ['稳定分页与筛选','/learn/task-manager/1.0/a-pagination'],
    ['在原网页接好完整交互',bridgePath],
   ]},
   {id:'bridge', title:'模块 D · 联调与换题材巩固', level:'进阶', href:bridgePath, action:'打开网页联调工坊', result:'把亲手写的网页放进当前工程，用真实接口检查读写、错误和分页。联调完成后可选一个新题材复刻。', links:[
    ['项目 A · 书签迁移与回归测试','/learn/task-manager/1.0/a-transfer'],
   ]},
  ],
 },
 {
  title:'进阶功能实战与独立作品', level:'进阶', through:'综合', goal:'第一个网站做好后，选一个方向继续。',
  entries:[
   {id:'collaboration', title:'项目 B · 多人登录与权限', level:'进阶', detail:'8 章 33 小节', time:'约 8–12 小时', href:'/projects/collaboration', action:'进入项目 B', result:'让不同账号登录后，只能访问自己有权限的计划和任务。', course:'collaboration'},
   {id:'tlias', title:'Tlias · 多表教务后台实战', level:'实战', detail:'14 章 56 小节', time:'约 14–20 小时', href:'/projects/tlias', action:'进入 Tlias 实战', result:'管理部门、员工、班级与学员，练习多表查询和后台业务。'},
   {id:'portfolio', title:'独立作品 C · 手把手作品工坊', level:'综合', detail:'5 步工坊', href:'/portfolio', action:'选择作品模板', result:'选一个生活里的题材，沿五步里程碑做出能运行、能演示的作品。', course:'portfolio'},
  ],
 },
] as const;
