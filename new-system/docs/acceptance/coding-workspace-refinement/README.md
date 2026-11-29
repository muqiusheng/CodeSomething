# 第 2 批精修本地验收

2026-11-28，前端 0.39.1。隔离的本机免登录实例使用独立 SQLite 数据目录和回环端口。截图由 Chromium 158 通过实际页面操作生成。

## 工作区

- 两站均在 1440×900、1024×768、390×844 的浅色和深色打开，共 12 组。桌面栏宽约 42:58，无页面横向溢出。两站首进均显示网页编辑器，模式按钮位于工具栏。[HTTP 中屏深色](http-1024-dark.png) · [Boot 桌面](boot-1440-light.png) · [Boot 手机](boot-390-dark.png)
- 桌面水平和垂直分隔条可用方向键调整。HTTP 切到本地 IDEA 再切回网页后可以继续编辑。此轮没有点选 Windows 原生文件夹选择器。
- 默认任务栏可读前后对照、逐行拆解和当前书写位置。截屏复核时发现旧样式把短代码和解释排在同一行，改为上下两行后重新采集。

## 运行与互动

- 用网页编辑器提交真实 HTTP 和 Boot 代码。真实文本、HTTP 200 健康状态和 Echo 请求参数与回显留在编辑器下方。验收脚本断言运行后没有浮窗，再主动放大并按 Esc 还原。[HTTP 内嵌](http-inline-result.png) · [Boot 健康内嵌](boot-inline-result.png) · [Boot Echo 内嵌](boot-echo-inline-result.png) · [主动放大](result-expanded-on-request.png)
- 实测 Boot 启动解剖与参数填空弹窗。桌面宽 820px，启动示例为双栏。移动端启动示例为单栏，代码区可单独横向滚动。检查了选中三个注解、已完成状态、Esc 返回启动卡、「回到编辑器写代码」聚焦编辑器。[Boot 启动弹窗](modal-boot-start-1440.png) · [Boot 参数弹窗](modal-boot-http-1440.png) · [手机弹窗](modal-boot-start-390.png)
- 本轮实际提交覆盖 HTTP 文本、Boot 健康和 Echo。任务布尔值与 404 的真实运行证据仍可在[上一轮验收](../coding-workspace/README.md)查看。

## 回归与清理

- `scripts/project.ps1 -Task frontend-test` 79 项通过，`frontend-build` 通过。
- 后端 `BrowserWorkspaceApiTest,BootCourseApiTest,InteractiveLearningApiTest,PublicAccessTest` 51 项通过，1 项按环境条件跳过。
- [结构化验收结果](results.json)。脚本位于 `new-system/frontend/tests/browser/check-workshop-refinement.mjs`。脚本结束后关闭 Chromium 和两套验收服务，并清理本次唯一临时数据库目录。日常本地预览服务继续运行。
