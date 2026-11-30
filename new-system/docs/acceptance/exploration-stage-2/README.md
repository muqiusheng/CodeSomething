# 课外探索重构阶段二 · 本地验收

2026年11月29日。验收使用 Chrome 和独立的本地 SQLite。作品流程调用后端 0.12.0 的现有 API；验收作品和记录全部写入临时测试库。

## 截图

| 页面 | 浅色 | 深色 |
| --- | --- | --- |
| 三阶段建站路线 | [查看](path-light.png) | [查看](path-dark.png) |
| 极简待办页四节实验 | [查看](web-basics-light.png) | [查看](web-basics-dark.png) |
| 作品模板选择 | [查看](portfolio-create-light.png) | [查看](portfolio-create-dark.png) |
| 五步三列作品工坊 | [查看](portfolio-workshop-light.png) | [查看](portfolio-workshop-dark.png) |

[个性化网页联调](website-bridge-light.png)显示浏览器草稿承接入口。[作品迁移报告](portfolio-report-dark.png)显示隔离运行的真实断言及五步完成状态。桌面截图使用1440px宽视口，移动端检查覆盖390px。

## 验证范围

- 前端单测86项通过，含结构化设计的 Markdown 往返、旧自由文本兼容和三阶段课程路线。TypeScript 与 Vite 生产构建通过。
- 路线显示三段共10张主卡，每张只有一个主按钮。换题材指南默认折叠，已有学员可续接原学习位置。
- 四节网页实验都使用同一份自定义 HTML，通过点击及模拟请求检查，刷新恢复草稿，支持按节恢复起步代码。把联调工坊生成的网页交给测试任务接口，在独立页面执行读、增、改、删及分页读取。
- 真实作品接口核对选模板与自定义题材、自动加载起步工程、保存四段 Markdown 并刷新回显，以及旧笔记原文、目录切换和续学位置。作品 C 的平台记录仍使用 design、practice、explain、archive；骨架和核心两步共享 practice，浏览器保留所选小步。
- 从浏览器选取仓库 R8 工程夹具，实际使用 Docker 与 MySQL 检查，同一快照核心 27 项、迁移 33 项全部通过。浏览器保存四问讲解和测试回访，确认五个真实里程碑完成，校验了作品档案 JSON 内容。另验证关闭评测时，界面能显示现有服务的 503 说明。
- 路线专项回归通过 8 组 Chromium 场景、20 次路线跳转、4 条旧路由、真实续学与账号隔离，九套色板的抽样最低对比度为 4.63:1。四个目标页面的主要区域各进行一次 axe 检查，均为 0 项确定违规。
- 课包、后端源码和迁移未改动。未新增依赖或上线。后续真人逐章学习和首轮回访效果需要实际学习者验证。

## 复跑

在仓库根目录执行前端测试与构建。浏览器测试使用空白的本地测试站点和可丢弃的独立数据库，会写入验收作品。

~~~powershell
.\scripts\project.ps1 -Task frontend-test
npm --prefix new-system/frontend run build
. 'D:/Document/codex/杂项/skill-workbench/video-browser-runtime/activate.ps1'
$env:CS_EXPLORATION_URL = 'http://127.0.0.1:5779'
node new-system/frontend/tests/browser/check-exploration-stage-2.mjs
~~~

后端使用现有 JAR，本机独立端口及临时 CS_DATA_DIRECTORY，并由 Vite 的 CS_BACKEND_URL 指向该服务。浏览器脚本默认验证禁用评测时的错误反馈。使用启用了评测且配置好 Docker/MySQL 镜像的隔离后端时，设置 CS_EXPLORATION_RUNNER=true 可跑完整作品流程。结果见 [results.json](results.json)。

## 修改文件

- 路线与承接。LearningPath.tsx、path-stages.ts、WebsiteStationNav.tsx、WebsiteRecipes.tsx、BootLearning.tsx、FrontendBridge.tsx、extend-website-draft.ts、WebBasics.tsx、lessons.ts、draft.ts。
- 作品工坊。Portfolio.tsx、PortfolioSteps.tsx、portfolio-design.ts、portfolio-workshop.ts、ProjectFileEditor.tsx。
- 样式。website-path.css、web-basics.css、portfolio.css，统一使用既有主题变量。
- 回归。portfolio-design.test.mjs、exploration-path.test.mjs、check-exploration-stage-2.mjs，以及原路线、作品和工作台浏览器脚本中受界面改版影响的选择器。
- 项目记录。PRODUCT.md、DESIGN.md、docs/实施追踪.md、progress.txt，以及本目录的验收记录与截图。
