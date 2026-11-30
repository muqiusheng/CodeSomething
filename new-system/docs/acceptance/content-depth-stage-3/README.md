# 内容深度扩充阶段 3 · 本地验收

2026年11月29日，前端 0.43.0 本地候选。Chromium 使用 Chrome 158.0.8127.37。浏览器连接本机 5297、5296 的隔离实例。

## 命令与结果

- `./scripts/project.ps1 frontend-test` 通过 82 项。
- `./scripts/project.ps1 frontend-build` 构建成功。Vite 保留第三方模块指令和分包体积提示。
- `./scripts/project.ps1 backend-test` 执行 223 项，179 项通过，44 项按环境条件跳过，失败 0。
- 设置 `CS_RUN_DOCKER_TESTS=true`、`CS_BOOT_STAGE_FILTER=a-.*` 后，`./new-system/tooling/backend.ps1 -Action test -TestName 'BootStrategyRunnerTest#eachPublishedStrategyAcceptsItsReferenceAndRejectsItsBehavioralMutant'` 通过。六个原关卡的参考实现均通过真实 Docker 判题，六个行为错误版本均被拒绝。
- `node new-system/frontend/tests/browser/content-depth-stage-3.mjs` 通过。用真实 Java 返回错误的 Content-Type，验证失败报告展示期望 `text/plain`、实际 `application/json; charset=utf-8`。
- `agent-browser a11y --selector '#website-recipes' --tags wcag2a,wcag2aa` 对配方区检测为 0 违规、0 待判断、17 项通过。
- 345 个已发布课包文件逐个比较 SHA-256，一致。后端源码、判题、SQLite 迁移与 InteractiveLearningStore.java 的 Git 差异为空。

## 工作台与教学

云杉翡翠与靛蓝极客各测浅色、深色，在三种尺寸完成 12 组布局及 12 组失败对照。页面无横向溢出。1440px 和 980px 的项目 A 三列顶线差为 0px，工具栏下的内嵌提示为 25px 高。390px 下失败对照上下排列，项目 A 的目录抽屉可打开，HTTP 的「去代码区」能切换至编辑器。桌面该按钮隐藏。折叠行用 Enter 开合。用减少动效偏好完成交互。

九套配色的浅色、深色均测量工作台说明、配方和失败对照，共 54 组主题与区域组合。抽测最低对比度分别为 5.57:1、4.70:1、8.29:1。

逐一点击项目 A 的 18 条目录链接，核对六组标题、当前步高亮、每步自己的代码、类比、实验和诊所，以及最后三问复述。写入测试注释，核对跨步、跨正式关卡、回看和刷新后的实际草稿内容与小步位置。正式进度总数维持 6 关。

- [1440 工作台 · 云杉翡翠浅色](project-a-1440-emerald-light.png) · [980 工作台 · 靛蓝深色](project-a-980-indigo-dark.png) · [390 工作台 · 云杉翡翠浅色](project-a-390-emerald-light.png)
- [做完观察和原理微演练](practice-1440-indigo-dark.png) · [展开破坏实验](project-a-break-it.png) · [第 18 步和复述卡](project-a-recap.png)
- [桌面失败对照](diagnostic-980-indigo-dark.png) · [手机失败对照](diagnostic-390-emerald-light.png)

## 建站配方

从「装上真网页」底部按链接进入配方并聚焦标题。方向键依次切换四个题材并循环，数据表、四种接口和网页按钮同步更新。聚焦主按钮后按 Enter 打开 `/portfolio`。三个尺寸中配方按三栏或竖排显示。

- [1440 配方 · 靛蓝深色](recipes-1440-indigo-dark.png) · [980 配方 · 云杉翡翠浅色](recipes-980-emerald-light.png) · [390 配方 · 靛蓝深色](recipes-390-indigo-dark.png) · [完整测量记录](results.json)

## 验收范围与收尾

Docker 判题使用已发布参考工程的隔离副本。新增关的重启读回是学员本地自查。浏览器验收覆盖草稿接续、内容呈现和真实 HTTP 失败反馈，未逐步重写 18 步的学习工程，也未操作本地 IDEA 或生产账号。

本轮两个隔离数据目录为 `runtime/content-depth-stage-3` 和 `new-system/runtime/content-depth-stage-3`，合计 1,775,576 字节。另有 4 张带旧文件名的重复截图和本轮临时哈希清单，共 998,568 字节。已关闭两个隔离服务和浏览器会话，逐项移除上述临时产物，共 2,774,144 字节。本目录保留 44 张截图和测量记录。
