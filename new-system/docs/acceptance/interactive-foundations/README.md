# 基础闯关学院本地验收

2026年11月28日。前端 0.38.0，浏览器联调用独立构建目录内的后端 0.12.0、SQLite V29 和隔离的测试数据。互动课沿用 V24 数据表、五个互动端点、原题库与进度同步契约。

## 修改与验收

| 范围 | 实现 |
| --- | --- |
| P0-1 · 浏览器工作区 | `BrowserWorkspace.tsx`、`browser-workspace.css`、`modal.tsx`。工具栏、恢复条、文件栏、编辑器和结果区按文档流排列。Radix 确认弹窗只替换 `TaskServer.java`，取消和确认各自归还至可用控件。 |
| P0-2 · 布局冲突 | `interactive-learning.css`。指标卡明确垂直排列，主次按钮保有独立内边距，SQL 表头单行显示，表格溢出时在容器内横向滚动。 |
| P0-3 · 起点定位 | `PlacementWizard.tsx`、`placement-recommendation.ts`。逐题提交后立即显示结果。后退并重答时重新初始化该题状态。切换模式即时预览推荐课程、模块和原因。 |
| P1 · 代码舞台与六题型 | `steps/CodeSurface.tsx`、`steps/syntax.ts` 与 `steps/`。统一文件头、独立行号及语法着色。支持手打与芯片填空、定位错行与修复对照、自动预测轨迹与手动回放、代码热区解剖、HTTP 往返与 SQL 查询胶囊、积木拖动和键盘排序。 |
| P1 · 播放与结算 | `InteractiveLessonPlayer.tsx`、`LessonSummaryCard.tsx`、`useLabCelebration.ts`。吸底栏显示提示、诊断和继续按钮。错行点击在本题暂存。探索完成后一次点击保存并进入下一关。结算显示本次 XP、首次正确率和最高连击，提供下一节、重练及专业实战入口。 |
| P1 · 学院与拓展路线 | `FoundationsHub.tsx`、`AcademyOverview.tsx`、`LearningPath.tsx`。焦点卡提供定位或续学，双模块加入收藏、进度条与贴底实战入口。拓展路线保留紧凑前哨和七阶段大纲，仅对主目录按钮应用解锁提示。 |

## 命令与结果

```powershell
powershell -ExecutionPolicy Bypass -File scripts/project.ps1 -Task frontend-test
powershell -ExecutionPolicy Bypass -File scripts/project.ps1 -Task frontend-build
./new-system/tooling/backend.ps1 -Action test -TestName 'InteractiveLearningApiTest,PublicAccessTest'
. 'D:/Document/codex/杂项/skill-workbench/video-browser-runtime/activate.ps1'
node new-system/frontend/tests/browser/check-interactive-foundations.mjs
```

- 前端单测 73/73 通过，含原 68 项及新加的 5 项语言着色、槽位和推荐规则测试。TypeScript 与 Vite 构建成功，输出有既有第三方模块指令和大分块警告。
- 后端 `InteractiveLearningApiTest` 3/3，`PublicAccessTest` 27/27，均零失败、零跳过。
- 浏览器脚本使用 `CS_TEST_BACKEND_JAR` 指向 `backend.ps1 -Action package -SkipTests -BuildDirectory` 隔离打包的 JAR。执行四节样板课、六题型、手动和自动轨迹、站内与系统减少动效、422 重答、409 重读与提示保存。四节合计 400 XP，重练首节后仍为 400 XP。
- 1440×900、1024×768、390×844、320×720 分别检查 emerald 和 indigo 的浅深色，共 16 组且学院页面无横向溢出。另抽测全部九套配色的浅深色，共 18 组。首页走完四步导览，验证课内实验、项目、复习、个人中心与 Ctrl+K 搜索入口。
- 隔离公网模式的测试学员初始为 0 XP，与本机记录隔离。HTTP 草稿接口仅允许一个 `TaskServer.java`，因此浏览器夹具使用实际支持的单文件工程。取消恢复后服务器内容不变，确认后打印代码保存为下一修订。

## 几何硬验收

| 断言 | Chromium 实测 |
| --- | --- |
| 1024×768 旧草稿提示 | 提示条顶部与工具栏底部相接，间距 0px。运行按钮底部距提示条顶部 9px，无相交。编辑器区域高 196px。确认使用 `[role="dialog"]`，原生弹窗计数 0。Esc 返回恢复按钮，确认后返回运行按钮。 |
| 主按钮左右内边距 | 抽检最小值左右各 14px，要求至少 12px。 |
| 指标垂直间距 | 数字顶部与标签底部的最小间距 4px。 |
| 390×844 SQL 表头 | 最大高度 29px，各列均为 `nowrap`。 |
| 1440×900 首屏操作栏 | 各受测答题页操作按钮无需滚动即可点击。按钮底部距视口底边最近 227.4px。 |
| 探索一步推进 | 实测 5 次，覆盖 HTTP 请求演示和两节课的代码解剖。每次仅点一次，服务端关卡索引恰好增加 1。 |

九套配色浅深共 18 组的抽测最低对比度为 **4.70:1**，覆盖学院正文、次要文字、节点链接、选中模式按钮、语义反馈表面及代码文字令牌。

测试子进程和浏览器临时数据已退出并清理。隔离打包目录 `new-system/backend/target/academy-ui-20261128-final` 仍占 43,323,179 字节，无验收进程占用。命令策略拦截了该目录的删除操作。

## 截图

- 学院与定位：[桌面学院](hub-1440-emerald-light.png)、[手机深色学院](hub-390-indigo-dark.png)、[定位第 3 步](placement-step3.png)、[拓展路线](path-compact-bridge.png)。
- 互动题型：[代码解剖](anatomy-stage.png)、[HTTP 往返](http-pipeline.png)、[预测轨迹](predict-trace.png)、[代码积木](parsons-stage.png)、[填空诊断](fill-diagnostics.png)、[找茬修复](bug-diff.png)、[手机 SQL 筛选](sql-filter.png)。
- 结算与恢复：[Java 接口课结算](http-03-java-to-endpoint-summary.png)、[旧草稿恢复](legacy-draft-recovery.png)。
- 补充回归：[HTTP 首课结算](http-01-request-lifecycle-summary.png)、[JSON 课结算](http-02-json-contract-summary.png)、[SQL 课结算](sql-summary.png)、[跳级重答](http-challenge-feedback.png)。
