# 课外探索第 2 批 · 编码工作区验收

2026年11月28日。本地候选前端 0.39.0，后端沿用 0.12.0。使用本机免登录和隔离公网账号配置分别验收。两个实例使用独立临时 SQLite 和回环端口。

## 浏览器与运行证据

- Chromium 在 1440×900、1024×768、390×844 各测浅色与深色。HTTP 前两节默认打开网页编辑器，学员可以用键盘切换 IDEA；回到网页、跨章、回看、刷新均恢复当前草稿，旧检查显示对应旧快照。[桌面编辑器](http-workspace-1440-light.png) · [中屏深色](http-workspace-1024-dark.png) · [手机编辑器](http-workspace-390-light.png) · [IDEA 模式](idea-mode-1440-light.png)
- 用编辑器提交真实 Java 代码。第一节读取打印结果，第二节显示自己写出的纯文本。HTTP 烟测核对了题目卡、字符串 `"false"` 的划线效果、404 与原始正文。手机运行由代码视图转入报告。Boot 用实际编译和探针返回健康接口 HTTP 200 与 `status: ok`。[纯文本预览](http-text-1440-light.png) · [手机运行](http-text-390-mobile.png) · [404 及正文](http-json-404-1440-light.png) · [Boot 健康接口](boot-health-1440-light.png)
- 实际操作 HTTP 三处、Boot 四处微演练和对应诊所，覆盖请求流、JSON 找茬、键盘移动代码积木，以及 Boot 注解、参数、构造器调用和 JDBC 找茬。关掉微演练后可提交检查。[HTTP 请求流](http-request-exercise.png) · [响应顺序](http-trace-exercise.png) · [Boot 启动](boot-start-exercise-1440.png) · [Boot 参数](boot-http-exercise-1440.png) · [Boot 三层](boot-layers-exercise-1440.png) · [Boot JDBC](boot-jdbc-exercise-1440.png)
- 390px 顶栏完整显示「从零做网站」。浏览器核对剪贴板内容，检查页面无横向溢出，并覆盖系统减少动效。工作区切换按钮、诊所和预览文字在九套配色的 18 个浅深组合中，最低对比度为 4.83:1。[390 浅色](path-title-390-light.png) · [390 深色](path-title-390-dark.png) · [浏览器结果](browser-results.json)

## 自动回归

- `scripts/project.ps1 -Task frontend-test`，79 项通过。覆盖旧报告、文本/JSON 边界、重复 Boot 探针、草稿及目录冲突。
- `scripts/project.ps1 -Task frontend-build`，构建通过。Vite 仍提示部分既有依赖代码块超过 500 kB。
- 后端运行 `BrowserWorkspaceApiTest,CourseWorkspaceApiTest,BootCourseApiTest,BootStrategyRunnerTest,InteractiveLearningApiTest,PublicAccessTest`，共 67 项，62 通过，5 按环境条件跳过。补跑启用 Docker 的 BootStrategyRunnerTest，4 项全部通过，覆盖 Boot 各阶段真实构建、接口检查和 MySQL。Chromium 另有真实 Boot 健康接口运行证据。
- 浏览器脚本为 `new-system/frontend/tests/browser/check-coding-workspace.mjs`。默认在 5278/5279 回环地址访问两套隔离环境，用专用学员验证公网配置。IDEA 部分实际验证了模式切换和网页草稿恢复，磁盘文件写入和冲突保护由现有回归覆盖。

隔离浏览器会话和四个验收服务已关闭。自动审批拒绝了递归删除命令，两份专用临时数据目录仍在系统临时目录中，共 2,844,956 字节。目录名为 maqibu-batch2-9e613-local 和 maqibu-batch2-9e613-public。截图与验收记录已保留。
