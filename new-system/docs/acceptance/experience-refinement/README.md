# 真实体验精修本地验收

2026年11月29日，前端 0.40.1。Chromium 使用 Chrome/158.0.8127.37，连接本次隔离打包的后端和临时 SQLite 库。四站工作台编辑器高度由 Chromium 实际测量，单位为 CSS 像素。

| 视口 | HTTP | SQL | Spring Boot | 项目 A |
| --- | ---: | ---: | ---: | ---: |
| 980×900 | 280 | 284 | 280 | 280 |
| 1440×900 | 280 | 322 | 280 | 280 |
| 390×844 | 380 | 326 | 380 | 380 |

- 980×900 下全站侧栏默认收起。HTTP、Boot 和项目 A 任务栏宽度均为 365px。工具栏换行，代码区仍可用。收起并重新展开结果栏后，再次量到代码区至少 280px。
- 三尺寸分别打开 HTTP `transfer`、SQL `sql-read`、Boot `boot-http` 和项目 A `a-create`，切换页签并核对进度。12 组预览均显示预览状态，浏览器均未发出 `PUT /api/v1/learning/sessions/local`，服务器上的续学修订号未变。已解锁章节仍能保存位置。全程记录的 `409` 数量为 0。
- 三尺寸实测 Boot 启动对照、JSON 找茬、Boot 请求诊断、项目 A 查询教学、透视镜空标题与 404。980px 和 390px 下的 404 高亮代码均实际换行，代码片段全部留在高亮色块内。
- 在 980×900 输入并实际运行第一节 Java，控制台返回「体验验收」。随后打开 `run-server`，确认同一份代码仍在，并出现先补 `createContext` 的指引。
- 980×900 实走首页、从零做网站、四站详情，逐课细表默认折叠，SQL 入口在首屏。验证 SQL 模式切换、导入文件、工坊自查说明，以及项目库双列与列表切换。
- 前端 `frontend-test` 82 项通过，`frontend-build` 通过。后端 `BootCourseApiTest`、`SqlLearningApiTest`、`BrowserWorkspaceApiTest`、`InteractiveLearningApiTest` 共 31 项，28 项通过，2 项因未启用 `CS_RUN_DOCKER_TESTS` 跳过，1 项因未启用 `CS_RUN_LOCAL_TESTS` 跳过。
- 验收完成后关闭隔离浏览器和本地服务，清理系统临时目录中的测试库，并将工作区的 `new-system/runtime/experience-refinement-build`（44,830,123 字节）移入回收站。

[完整测量与网络记录](results.json) · [Chromium 验收脚本](../../../frontend/tests/browser/check-experience-refinement.mjs)

## 代表截图

- 980×900 工作台 [HTTP](http-980.png) · [SQL](sql-980.png) · [Boot](boot-980.png) · [项目 A](project-a-980.png)
- 1440×900 工作台 [HTTP](http-1440.png) · [SQL](sql-1440.png) · [Boot](boot-1440.png) · [项目 A](project-a-1440.png)
- 390×844 工作台 [HTTP](http-390.png) · [SQL](sql-390.png) · [Boot](boot-390.png) · [项目 A](project-a-390.png)
- 教学互动 [Boot 启动](exercise-boot-start-980.png) · [JSON 找茬](exercise-json-980.png) · [Boot 请求诊断](exercise-boot-http-980.png) · [项目 A 查询](a-read-teaching-980.png)
- 路径入口与工坊 [SQL 详情](sql-entry-980.png) · [项目库](project-library-980.png) · [联调工坊](task-website-980.png) · [HTTP 首节控制台](http-println-980.png) · [HTTP 代码衔接](run-server-hint-980.png)
- 网站透视镜 [空输入](lens-empty-980.png) · [404 折行](lens-404-390.png)

## 生产发布

- 构建源为 `b1b7990468082b34890a53a962a66d44ce9494d5`。发布工作树使用生产同版本后端 0.11.0，并复跑 81 项前端测试、生产构建、55 项后端专项通过及三尺寸 Chromium。另有 3 个后端用例按环境开关跳过。上面的 82 项前端测试来自此前的本地全工作区，包含本轮生产提交范围之外的邮箱账号测试。
- 主站前端切至 `codesomething-instabox-edge:0.40.1-b1b7990`。通过源站健康、应用 HTML 和静态资源检查。现场测试学员登录成功，四站进度与正式续学可读。新 `app.html` 的 SHA-256 为 `afc1414ad64d6f0f071149e37f3f0799e2cd38d51ed28abb7167f162176a6f15`。
- 首次切换时备份脚本因 Windows 换行符退出，主站自动恢复 0.37.0 并通过健康检查。将备份脚本转换为 LF 后重新切换，源站再次通过验证。
- 上海确认 `release-0401-110-20261129` 与快照 `codesomething-20261129T051832.390718Z.tar.gz` 同批。加密包 SHA-256 为 `2af584fa276c04757830a5c6e33d3728270139ab0d3240b71c89b6a0e5b1f3f3`。快照 SHA-256 为 `fb983c4a89732abce1a8f699593da9cfe89485a1cbb9fba8037f0fd742c42a82`。17 份 SQLite 文件通过完整性和外键检查，6 份 MySQL 文件随在线检查点归档。
- 发布期间公网按既定休息时段返回 503，附带 `Cache-Control: no-store`。源站已验收，开放时段的实测结果见下方。

## 14:00 开放后公网复验

2026年11月29日北京时间 14:07:08–14:07:27，使用 Chromium 154.0.8037.57、980×900 视口和现有专用测试学员。通过 Cloudflare 公网域名登录，从首页进入「从零做网站」，按第 1–4 站的项目入口进入工作台，通过章目录打开后续预览。第 4 站也打开了「装上真网页」。

| 站点 | 网页代码区高度 | 后续预览 | 续学写入 PUT | 409 | 截图 |
| --- | ---: | --- | ---: | ---: | --- |
| HTTP | 280px | `transfer` | 0 | 0 | [工作台](public-20261129/public-station-1-workbench-980.png) · [预览](public-20261129/public-station-1-preview-980.png) |
| SQL | 284px | `sql-read` | 0 | 0 | [工作台](public-20261129/public-station-2-workbench-980.png) · [预览](public-20261129/public-station-2-preview-980.png) |
| Spring Boot | 280px | `boot-http` | 0 | 0 | [工作台](public-20261129/public-station-3-workbench-980.png) · [预览](public-20261129/public-station-3-preview-980.png) |
| 项目 A | 280px | `a-create` | 0 | 0 | [工作台](public-20261129/public-station-4-workbench-980.png) · [预览](public-20261129/public-station-4-preview-980.png) |

四站侧栏默认收起。HTTP、Boot 和项目 A 的任务栏实测为 365px，SQL 为 372px。切换 Java 工作台的结果栏后，代码区仍至少有 280px。预览中切换课程页签，四站均持续显示预览提示，正式续学章节和修订号与进入预览前一致。全程未观察到 409。登录前的会话探测收到一次预期的 401，随后登录成功。

[学员首页](public-20261129/public-home-980.png) · [从零做网站](public-20261129/public-path-980.png) · [装上真网页](public-20261129/public-station-4-website-980.png) · [测量和网络摘要](public-20261129/public-results.json)
