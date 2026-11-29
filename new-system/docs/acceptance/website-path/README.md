# 课外探索第 1 批本地验收

2026年11月28日，前端 0.38.0、后端 0.12.0。使用生产前端构建、环回地址上的独立后端和临时 SQLite。登录专用测试学员，演示的待办数据留在浏览器页面。

## 结果

- `frontend-test` 76 项通过，`frontend-build` 通过。构建报告包含依赖的 `use client` 提示和分块大小提示。
- `InteractiveLearningApiTest` 3 项通过，零失败、零跳过。
- Chromium 实测 1440×900、390×844，覆盖云杉翡翠、海洋配色的浅色和深色，共 8 组。每组验证打开与刷新、添加自定义任务、勾选及撤销、404 后刷新。同步核对请求体、Java 命中行、SQL 与数据行。键盘可提交和勾选，两个尺寸的主页、路径、项目库无页面级横向溢出。
- 在两个尺寸分别点击七个真实项目入口，逐个抵达对应目录。展开五站仍有 90 节逐课练习。项目库顺序、搜索、筛选、列表与卡片切换、展开课次和收藏过滤通过。
- 旧学院、定位、课次、跳级 URL 可达。互动专项回归覆盖四节微课、跳级、进度刷新、草稿取消和确认恢复。
- 通过现有学习位置 API 给测试学员保存 Boot 首章的「检查报告」页签。路径和首页恢复到该位置，另一学员仍为首次学习。能力墙反映这次真实的进行中状态。
- 九套配色共 18 个明暗组合，路径页可见文字最低对比度 4.70:1。390px 的路径页 axe 4.12.1 扫描为 0 违规、0 待判断。系统减少动效与站内减少动效开启时，透视镜更新反馈即时且无动画。

项目 A 的正式检查提供接口增删改查证据。带网页的能力项显示接口结果，并引导学员在自己的网页验证联调。Tlias 展示保存在当前账号浏览器中的阅读位置。

## 截图和复现

- [桌面 · 勾选任务](desktop-toggle-emerald-light.png) · [桌面 · 404](path-1440-emerald-dark.png) · [手机 · 完整路径](path-390-ocean-dark.png)
- [五站与展开课次](desktop-map-expanded.png) · [项目库排序](project-library-order.png) · [首页真实续学](home-resume.png)
- [Chromium 检查明细](results.json) · [axe 扫描结果](accessibility.json)
- [路径页脚本](../../../frontend/tests/browser/check-website-path.mjs) · [课程目录回归](../../../frontend/tests/browser/check-project-journey-entries.mjs) · [互动微练回归](../../../frontend/tests/browser/check-interactive-foundations.mjs)

测试服务和浏览器会话结束后关闭。路径主流程清理临时 SQLite 目录，最终轮释放 2,555,904 字节。独立辅助检查的临时目录 `maqibu-website-agent-20261128-batch1` 用于目录与 axe 检查，隔离数据库 851,968 字节已清理。截图和回归结果留在本目录。
