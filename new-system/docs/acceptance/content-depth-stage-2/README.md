# 内容深度扩充阶段 2 · 本地验收

前端 0.42.0，2026 年 11 月 29 日。浏览器为 Chrome 158.0.8127.37，使用独立本地应用端口与 SQLite 测试目录。

## 命令与结果

- `./scripts/project.ps1 frontend-test` 通过 82 项。
- `./scripts/project.ps1 frontend-build` 构建成功。构建输出包含第三方模块指令和体积提示。
- `./scripts/project.ps1 backend-test` 执行 223 项，179 项通过，44 项按测试条件跳过。
- `node new-system/frontend/tests/browser/content-depth-stage-2.mjs` 运行浏览器验收。使用空白的隔离数据目录才能重现首次响应彩带。后续可用 `--layout-only` 重测布局。
- `git diff --check` 通过。已发布课包、SQLite 迁移、InteractiveLearningStore.java 和后端源码在本轮无差异。

## Chromium 验收

HTTP、Spring Boot 和项目 A 共检查了 18 组组合，覆盖 1440×900、980×900、390×844 的浅色和深色。页面无横向溢出。1440px 初始目录 232px，980px 初始目录 56px。手动切换宽度后重新加载仍保留该档偏好。980px 六组编辑器实测均为 280px。390px 验证顶部目录抽屉和三视图切换。

桌面讲义实际滚至底部，吸顶页签保持原位置、铺满滚动容器并使用不透明表面。命中测试确认页签位于讲义内容上方。深色编辑器背景跟随当前配色的代码表面。个人菜单指南项和相邻菜单项一致，验证了方向键和 Escape。

结果区以鼠标拖动后从约 340px 变为 295px，再用方向键调为 311px。

- [1440px 浅色](http-1440-light.png)、[980px 深色](http-980-dark.png)、[390px 深色](http-390-dark.png)
- [Boot 三列](boot-1440-light.png)、[项目 A 三列](project-a-1440-dark.png)、[390px 个人菜单](personal-menu-390.png)

## 真实运行与反馈

- `Ctrl+Enter` 提交存在真实语法错误的 Java，诊断反馈文件和行号。点击后 Monaco 标记该行。修复后真实控制台输出通过，目录变为绿勾。
- HTTP 服务先实际返回错误的 Content-Type。报告显示期望和实际两栏，快捷按钮展开踩坑诊所。修复后真实 HTTP 200 与纯文本检查通过，进度变为 2/12。首次响应播放彩带，浏览器切换为减少动效后立即停止。Enter 进入请求日志课。
- 请求日志微课依据本次真实日志显示通过。继续实际提交 HTTP 三道正式关，通关逐关保存，最后一道通过时播放整站彩带。
- 设置页显示四种样式和关闭选项，切换绿色样式可预览，选关闭会立即取消当前效果。
- HTTP 12 步与 Boot 16 节的目录数量和收尾复述卡已在浏览器核对。Boot `bookmarks` 保留为本地扩展，原 JDBC 正式判题仍以 tasks 为准。本轮浏览器实判集中在 HTTP，未重跑本地 IDEA 连接流程或 Boot JDBC 书签接口。

[编译诊断](compile-diagnostic.png) · [期望与实际](http-expected-actual.png) · [首次响应彩带](http-first-response-celebration.png) · [减少动效](http-pass-reduced-motion.png) · [整站彩带](http-station-complete.png) · [彩带设置](celebration-settings.png) · [完整测量记录](results.json)

## 隔离验收清理

本轮隔离服务使用 5286 和 5287。已停止这两个验收进程，并清理下列本轮创建的运行目录。仓库的日常数据库、构建出口和历史验收证据保留。

- `new-system/runtime/content-depth-stage-2-qa`，889,020 字节。
- `new-system/runtime/content-depth-stage-2-verify`，876,732 字节。
- `new-system/runtime/content-depth-stage-2-final`，968,837 字节。
