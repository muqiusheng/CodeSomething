# 第 3 批 · 项目 A 网页联调验收

前端 0.40.0，本机隔离验收。浏览器连接的是临时平台实例和单独启动的 Spring Boot 学习工程。项目 A 的判题报告由平台实际运行后生成。验收数据库预置 HTTP、SQL 和 Boot 的先修完成夹具，项目 A 的接口完成状态通过正式判题和完成接口写入。

## 工作台和真实预览

- 工作台在 1440×900、1024×768、390×844 的浅色和深色检查。桌面默认约 42:58，手机按任务、代码、结果切换。复核默认逐行拆解、网页与 IDEA 工具栏切换及内嵌结果。[桌面工作台](workspace-1440-light.png) · [中屏深色](workspace-1024-dark.png) · [手机任务](workspace-390-light.png)
- 请求方法、输入校验和分页微演练在各视口都可打开。桌面为 820px，窄屏内的长代码可单独滚动，按 Esc 回到启动按钮。三套演练各完成一次正确作答。[方法微演练](modal-a-create-1440-light.png) · [校验微演练](modal-a-validation-1024-dark.png) · [手机分页微演练](modal-a-pagination-390-light.png)
- 通过与失败的运行结果保留真实状态和正文。[读取失败的实际 404](run-a-read-failure.png) · [真实新增 201](run-a-create.png) · [删除 204](run-a-update-delete.png) · [输入校验](run-a-validation.png) · [真实分页](run-a-pagination.png) · [真实书签](run-a-transfer.png)
- Boot Echo 的两个 400 请求有不同名称。1440×900 启动对照中，左侧原生代码的最后一行完整可见，代码底部内边距为 12px，末行距离弹窗底部约 47px。[Echo 状态](run-boot-http.png) · [Boot 启动弹窗](modal-boot-start-1440-light.png)

## 装上真网页

- 用 Chromium 点击「复制完整 HTML」，逐字核对剪贴板。把复制内容置入项目 A 分页阶段的临时 Spring Boot 工程，由它在 http://localhost:8080/index.html 提供网页。MySQL 8.4 使用独立容器和临时本机端口。
- 真网页读出 MySQL 的任务。用按钮新增，停掉 Spring Boot 并重新启动，再读到原任务。实测勾选、改名、筛选、翻页和删除，空标题得到实际 400，查询已经删除的编号得到实际 404。[新增后的真实网页](real-website-created.png) · [筛选与改名](real-website-filtered.png) · [输入错误](real-website-validation.png)
- 工坊从项目目录和关卡可达。分步代码与解释上下排列，重新核对三个尺寸的浅深模式。「去本地 IDEA 工作区」直接进入本地模式。查看分步讲解后用鼠标与键盘勾选，刷新保留自查。[手机工坊](workshop-390-dark.png) · [分步讲解](workshop-code-1440-light.png) · [本机自查](workshop-self-check.png) · [能力墙待通过](capability-pending.png) · [能力墙点亮](capability-verified.png)

## 回归与复跑

- `scripts/project.ps1 -Task frontend-test` 通过 82 项，`frontend-build` 通过。
- 后端两组回归分别通过 51 项与 46 项，工作区测试有重叠。第一次按环境跳过 5 项，其中本地原生运行相关测试在第二组通过，另有 4 项独立 Docker 策略测试按条件跳过。实际浏览器验收调用了项目 A 的隔离 MySQL 判题，另使用真实 MySQL 跑通了独立网页工程。
- 复跑时先用 `new-system/tooling/backend.ps1 -Action package -SkipTests -BuildDirectory new-system/runtime/task-website-qa-build` 构建隔离后端 JAR。启动本机 Docker 后，运行 `new-system/frontend/tests/browser/check-task-website.mjs`。验收脚本使用三个回环端口 5478、5488、8080，并在结束时关闭浏览器、服务、测试容器和临时卷。
- [结构化验收结果](results.json)。课包、SQLite 迁移和 InteractiveLearningStore.java 共 376 个文件的 SHA-256 汇总与开工基线一致。

本轮临时 SQLite 数据、独立 Spring Boot 工程、MySQL 容器及临时卷均已清理。临时构建目录 task-website-qa-build 已清理，释放约 46 MB。验收目录保留 48 张截图。
