# 从零做网站 · 内容深度扩充阶段 1 验收

2026 年 11 月 29 日，前端 0.41.0 本地候选。Chromium 引擎版本 Chrome 158.0.8127.37。浏览器访问生产构建的本机预览、隔离的学习平台，以及单独启动的 Spring Boot + MySQL 8.4 待办工程。

## 网页工坊与 SQL

在 1440×900、980×900、390×844 各跑浅色和深色，六组均完整写完四关、看到真实渲染、自动判定通过并在刷新后恢复到 4/4。另验证初始代码返回失败提示、重置本关、输入并手动添加任务、勾选划线、正常响应、404 提示及两个入口的返回路径。独立浏览器上下文从 0/4 开始，本机验收的存储键带本机账号命名空间。登录学员的键以用户 ID 区分，通用账号存储隔离有自动测试。

iframe 的 sandbox 值为 `allow-scripts`，父页面无法读取它的 DOM。验收输入包含外部图片、链接和脚本，预览未接收这些节点。Worker 原生 fetch 的外部请求被拦截，浏览器记录到的外部测试请求数为零。模拟接口的正常数据和 404 由工坊离线提供。

- 工坊截图：[HTML](web-1-1440-light.png) · [CSS](web-2-1440-light.png) · [点击和勾选](web-3-1440-light.png) · [桌面 fetch](web-4-1440-light.png) · [980px 深色](web-4-980-dark.png) · [390px 浅色](web-4-390-light.png)
- 六章工作台：[连接](sql-db-connect.png) · [建模](sql-db-model.png) · [查询](sql-sql-read.png) · [写入](sql-sql-write.png) · [分页](sql-sql-page.png) · [书签](sql-sql-transfer.png)

六组均核对每章逐行拆解、外壳、语法参考、1 分钟实验和踩坑诊所。逐个完成查询筛选、写入找茬、分页排序和填空。桌面弹窗实测 820px，390px 视口实测 366px，弹窗和页面均通过横向溢出检查。弹窗可从键盘进入，Esc 关闭后焦点回到入口。布局回归启用了减少动效。

- SQL 弹窗截图：[WHERE／ORDER BY／LIMIT](modal-sql-read-980-light.png) · [漏写 WHERE](modal-sql-write-1440-light.png) · [子句拼装](modal-sql-page-order.png) · [手机分页填空](modal-sql-page-390-dark.png)

## 项目 A 真网页

从工坊点击「复制完整 HTML」，与源文件逐字核对后放入临时工程的 `src/main/resources/static/index.html`，由 Spring Boot 在本机 8080 端口提供页面。三种尺寸的浅深色模板均通过横向溢出检查。实际点击验证列表查询、添加 201、改标题和完成状态 200、按编号查询 200、删除 204、按完成状态筛选、分页、空标题 400、已删除编号 404。重启 Spring Boot 后，新增任务仍可从 MySQL 读出。工坊中的三个挑战均可展开。

- 真网页截图：[桌面浅色](real-website-1440-light.png) · [980px 深色](real-website-980-dark.png) · [手机深色](real-website-390-dark.png) · [新增后翻页](real-website-created.png) · [筛选与改名](real-website-filtered.png) · [400 提示](real-website-validation.png) · [404 提示](real-website-not-found.png)

## 回归、复跑与清理

- `scripts/project.ps1 -Task frontend-test` 通过 82 项，`frontend-build` 通过。Vite 仍提示个别打包块超过 500 kB。
- `scripts/project.ps1 -Task backend-test` 共 223 项，179 项通过，44 项按环境开关跳过。启用 `CS_RUN_DOCKER_TESTS=true` 后，`new-system/tooling/backend.ps1 -Action test -TestName SqlLearningApiTest` 的 7 项全部通过，其中含常规回归跳过的 2 项。
- 复跑时先执行 `frontend-build`，然后用 `new-system/tooling/backend.ps1 -Action package -SkipTests -BuildDirectory new-system/runtime/content-depth-stage-1-build` 准备隔离后端。启动 Docker 后，从项目根目录运行 `node new-system/frontend/tests/browser/check-task-website.mjs --content-depth-stage-1`。结果见 [results.json](results.json)，本目录留存 44 张截图。
- 本轮关闭了独立 Chromium 会话、学习平台和 Spring Boot 工程，删除了临时 MySQL 容器及卷、临时工程及 SQLite 数据。单次完整验收使用约 24.7 MB 临时工程与数据。43.3 MB 验收构建和中途取消的 JUnit 临时目录移入回收站。
- 已发布课包、SQLite 迁移及 `InteractiveLearningStore.java` 共 377 个跟踪文件。按路径核对每个文件的 SHA-256，开工和收尾汇总均为 `E5FE9B6E6EC217AD18B1BF20B335BBD9B61541A72809264ED8A4D7771344372B`。

