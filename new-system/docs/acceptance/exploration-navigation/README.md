# 课内外导航、工作台和动效验收

2026年11月30日在本地 Chrome 158 运行。范围为前端导航、任务说明、工具栏、新手导览、首页互动和通关彩带。基于工作区中已有的前端实现继续修改。

## 任务与主要文件

| 任务 | 修改文件 | 结果 |
| --- | --- | --- |
| 1. 任务排版 | `PracticeInstruction.tsx`、`PracticeSteps.tsx`、`HttpMicroWorkspace.tsx`、`ChapterGuidance.tsx`、`LessonContent.tsx`、`WebBasics.tsx`、`TliasLearning.tsx`、`practice-steps.css`、`chapter-guidance.css`、`web-basics.css` | 本步目标、修改位置、代码行、解释和预期结果分层。正文13.5px，行高1.65。WebBasics的「改动前」使用轻量折叠条，预览提示与目标间留8px。 |
| 2. 工具栏 | `local-project.css`、`coding-layout.css`、`browser-workspace.css` | 去掉固定高度和保存按钮固定宽度。紧凑桌面用整组或完整按钮换行，状态、文件标签和操作按钮垂直对齐。 |
| 3. 按钮分级 | `design-system.css`、`practice-steps.css`、`coding-layout.css`、`local-project.css`、`browser-workspace.css`、`website-path.css`、`portfolio.css` | 桌面工具、次级和主操作按32、36、40px最小高度。触屏保留44px区域。 |
| 4. 通关彩带 | `useLabCelebration.ts`、`celebration-motion.mjs`及其类型声明、`SchoolLabWorkspace.tsx`、`SettingsPage.tsx` | 四种配色皆从左右下角喷出两波。通关288枚，预览216枚，粒子长边10–18px。测试覆盖关闭和减少动效。 |
| 5. 导览 | `tours.ts`、`OnboardingProvider.tsx`、`OnboardingCenter.tsx`、`TourOverlay.tsx`、`onboarding-state.mjs`及其类型声明、`WorkspaceOutline.tsx`、`WorkspaceTaskPane.tsx`、`BrowserWorkspace.tsx`、`FolderProjectWorkspace.tsx`、`SqlLearning.tsx`、`FrontendBridge.tsx`、`PortfolioSteps.tsx`、`Journey.tsx` | 路线与工作台按页面自动选择导览。课外进度按账号存浏览器。课内原导览继续同步，手动课内重看支持跨标签页。 |
| 6. 首页互动 | `OptionalProjects.tsx`、`Dashboard.tsx`、`learning-home.css` | 首页下方增加互动体验区。透视镜可打开并操作待办演示，互动微练直达入口。 |
| 7. 课外导航 | `main.tsx`、`QuickNavigation.tsx`、`exploration-routes.mjs`及其类型声明、`navigation.css` | 课内侧栏单入口。课外桌面顶栏和手机菜单提供四个课外入口，保留收藏、返回课内和通用工具。 |
| 8. 新标签页 | `NewTabLink.tsx`、`Dashboard.tsx`、`SchoolHome.tsx`、`SchoolLearningProgress.tsx`、`ExamHall.tsx`、`ExamMistakes.tsx`、`BookmarksPage.tsx`、`LearningPath.tsx`、`ProjectBrowser.tsx`、`FoundationProject.tsx`、`CourseSyllabus.tsx`、`JourneyDirectory.tsx`、`AcademyOverview.tsx`、`BootLearning.tsx`、`SqlLearning.tsx`、`TliasLearning.tsx`、`Portfolio.tsx`、`PortfolioEntry.tsx` | 复用安全属性、箭头和可访问说明。保持目录和列表位置。 |
| 9. 难度徽章 | `DifficultyBadge.tsx`、`path-stages.ts`、`LearningPath.tsx`、`lessons.ts`、`WebBasics.tsx`、`portfolio-workshop.ts`、`Portfolio.tsx`、`design-system.css`、`website-path.css`、`portfolio.css` | 四格阶梯加中文难度和阶段范围。前端源码中的星号难度字符已清除。 |

## 标签页规则

- 新开标签页用于从课内首页和课内实验进入具体实验，从备考大厅打开试卷，从错题回到原题或对应试卷，从课外路线和项目目录打开独立工作台，从互动微练总览打开具体课时，从作品档案打开已有作品以及从收藏回到具体任务。课外入口本身也新开标签页，方便同时保留两个学习空间。
- 同页切换用于两空间各自的一级导航、项目大纲、作品模板选择、备考大厅与错题本目录，以及工作台内部的上一步、下一步、章节目录和教学、实践、报告标签。

## 验收

- `scripts/project.ps1 -Task frontend-test` 通过95项测试。新增路由分流、按账号隔离、彩带边界测试。
- `npm --prefix new-system/frontend run build` 通过。Vite仍报告依赖模块指令、作品模块循环分块和大文件分块提醒。
- Chromium在1280×800与1440×900检查HTTP、WebBasics、SQL、Boot、项目A、项目B、Tlias、作品C。26项工具栏与文件标签测量没有溢出、裁切或按钮相互重叠。Boot用浏览器内的临时demo目录打开pom.xml，检查有文件标签、保存和提交验证按钮的状态。
- 九套配色在两种明暗模式下分别抽查路线、WebBasics、Boot。288项计算对比度最低4.70∶1，页面无横向溢出。390×844另外检查课外手机导航。
- 四种彩带预览在1440×900实际画布中达到屏幕约82–83%宽和70–72%高的同帧覆盖。正式通关的触发条件由已有末题通过测试核对，浏览器使用真实预览。关闭与系统减少动效通过。
- 浏览器点击首页透视镜添加待办，走完课外路线导览，打开工作台，刷新后确认导览保留，切小节和一级导航保持同页，课内实验新标签页可重看导览。已登录导览用隔离的浏览器会话与请求夹具验证。最终浏览器脚本记录0个控制台错误和0个API错误。
- 自主修正横向导航继承的纵排样式、章节选中项深色描边、透视镜面板边线、打开新标签页后的导览重看传递，以及课内实验入口同时出现两个跳转箭头的问题。
- 课包和后端路径的Git状态为空。Git差异空白检查通过。

## 证据

- [调整后的迷你网页实验](1280-web.png) · [带文件标签的Boot工具栏](1440-boot-connected.png)
- [首页课外互动区](1440-home-explore.png) · [网站透视镜实际运行](1440-home-lens.png)
- [课外导航](1440-explore-home.png) · [课外路线导览](1440-explore-tour.png) · [手机导航](390-explore-nav.png)
- [彩带](1440-celebration.png) · [浏览器测量和互动记录](results.json) · [重跑脚本](../../../frontend/tests/browser/check-exploration-navigation.mjs)
