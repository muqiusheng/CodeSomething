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
