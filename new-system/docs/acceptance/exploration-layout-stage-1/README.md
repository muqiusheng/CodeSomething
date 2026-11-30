# 课外探索布局重构 · 阶段一

2026年11月29日，本地验收。

## 页面与交互

- 桌面共用可折叠目录、教学任务、工程与结果三列。1440×900 默认展开目录，1024×900 默认用窄列，手动展开和收起按宽度记忆。Tlias 目录按章列出小节，继续沿用浏览器阅读位置。
- SQL 拆除教学数据库卡片、顶栏章节下拉和重复任务块。环境状态、检查连接和重置数据合为代码区的一行，运行、试运行、查看数据仍各走原流程。工程导出移入「更多工具」。
- HTTP、SQL、Boot、项目 A、项目 B 的当前任务集中呈现。次要说明集中在「更多提示与参考」，学习者可以按需展开。
- 建站首页展示续学行动、里程碑和五站路线。透视镜由顶部按钮打开，互动微练同处顶部。网页入门放在第 1 站旁，第 4 站的唯一主操作随接口通过状态切换，建站配方从路线末尾展开。

## 验收记录

| 检查 | 结果 |
| --- | --- |
| PowerShell 项目入口的前端单元测试 | 82 项通过 |
| TypeScript 和 Vite 生产构建 | 通过。Vite 保留模块指令和大资源包提示 |
| Chrome 158 两档尺寸、浅深模式 | 12 个页面共 48 组通过。包括课内实验、现行和旧版 HTTP、SQL、Boot、项目 A/B、Tlias、迷你网页工坊、生成项目、独立作品和建站首页 |
| 九套配色的两种明暗模式 | 对首页、透视镜、SQL、项目 B 和 Tlias 的关键文字共测量 1,098 个样本，最低 4.63:1 |
| 浏览器交互 | 透视镜添加任务及 Esc 焦点恢复、配方深链、目录切换、SQL 步骤与导出入口、Tlias 小节与草稿模式通过 |
| 浏览器测试数据 | SQL 重置取消、试运行和正式检查的请求模式、报告与通关推进通过。生成项目、作品 C 的切换通过 |
| 受保护路由 | 课内实验三列、复习、收藏、留言板页面和学员访问后台的权限分流通过 |

本机隔离 MySQL 未就绪。SQL 请求、报告和通关交互使用测试响应，实际数据库执行与重置未覆盖。管理员会话未使用。浏览器测试数据在页面请求层提供。

## 截图

- [建站首页，1440×900，浅色](path-light-1440.png)
- [SQL 工作台，1024×900，深色](sql-dark-1024.png)
- [项目 B，1440×900，浅色](collaboration-light-1440.png)
- [Tlias，1024×900，深色](tlias-dark-1024.png)
- [课内实验，1024×900，深色](school-dark-1024.png)

## 复跑

~~~powershell
.\scripts\project.ps1 -Task frontend-test
npm --prefix new-system/frontend run build
. 'D:/Document/codex/杂项/skill-workbench/video-browser-runtime/activate.ps1'
$env:CS_EXPLORATION_URL = 'http://127.0.0.1:5778'
node new-system/frontend/tests/browser/check-exploration-layout.mjs
~~~

浏览器检查使用可访问课程 API 的本地学习站点。可通过 CS_EXPLORATION_OUTPUT 指定截图和测量 JSON 的输出目录。

## 本轮文件清单

- 路线页与入口。LearningPath.tsx、WebsiteLens.tsx、WebsiteRecipes.tsx、website-path.css。
- 学习工作台。SqlLearning.tsx、BootLearning.tsx、HttpMicroWorkspace.tsx、LessonWorkspace.tsx、TliasLearning.tsx、WebBasics.tsx。
- 工程工作台。GeneratedLearning.tsx、Portfolio.tsx、main.tsx。
- 共享组件。WorkspaceOutline.tsx、WorkspaceLayout.tsx、PracticeSteps.tsx、ChapterGuidance.tsx。
- 样式。boot-learning.css、chapter-guidance.css、coding-layout.css、design-system.css、portfolio.css、practice-steps.css、project-studio.css、report-refinements.css、sql-learning.css、tlias-learning.css、web-basics.css。
- 浏览器用例。check-exploration-layout.mjs、check-experience-refinement.mjs、check-layout-refactor.mjs、check-task-website.mjs、check-website-path.mjs、check-workshop-refinement.mjs。阶段一矩阵通过。旧用例更新了受界面改动影响的选择器，并通过脚本语法检查。
- 项目记录。PRODUCT.md、DESIGN.md、docs/实施追踪.md、progress.txt、本验收记录和五张截图。
