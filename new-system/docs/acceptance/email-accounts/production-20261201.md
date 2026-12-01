# 邮箱收信域名校验生产发布

2026 年 12 月 1 日 14:44（北京时间），Instabox `codesomething` 切换至前端 0.44.1 和后端 0.13.1，构建提交 `3b3708b89c994073f1142796cd2269b3eeb3ae83`。继续使用 SQLite V30、Cloudflare 入口及现有 Java、MySQL 判题节点。切换前保留可回滚的双镜像及原 Compose。用户在本地真实发信预览中确认正常邮箱收件并完成注册。

## 切换与公网验收

- 前端 111 项单测及构建通过。后端域名和账号测试中，50 项 DNS 与账号回归通过，新加的私有中转路径测试与 3 项域名专项复跑也通过。发布包上传后通过 SHA-256 校验。
- 生产 API 容器的默认 DNS 无法查询外部域名。发布新增私有收信域名中转，保留 API 内网。宿主静态程序通过系统 DNS 查询，应用只传域名。切换前验证 QQ、163、Gmail、`pku.edu.cn` 可通过，`soporielem.ne` 和 Null MX 域名 `example.com` 被拒绝。
- 公网首页、注册、找回密码、登录、健康和账户配置返回 200。SQLite 为 `UP`，生产库 V30 的快检和外键检查通过。公网入口脚本 `app-CVUxwux6.js` 的 SHA-256 `236171d6813a9fd2087432d66e46e9c18aca2a0998514497bd6957e29f6349d1` 与构建产物一致。
- 公网浏览器实测 `foxmial.con` 提示并可一键修正。公网注册和找回密码接口对 `soporielem.ne` 返回 400 和 `EMAIL_DOMAIN_INVALID`。注册接口向 Resend 保留测试地址发码返回 200。生产普通邮箱收件和登录操作留给真实使用验证。 [Resend 测试地址](https://resend.com/changelog/sending-test-emails)
- 主站后端、前端和邮件中转运行中，未观察到重启或切换后的后端错误日志。

## 恢复与备份

- 切换前保存 `codesomething-20261201T064401.786926Z.tar.gz`，在隔离目录核对 17 份 SQLite 的完整性和外键。
- 已生成加密恢复包 `release-0441-131-20261201`，SHA-256 为 `eb7702d396f58ce7e6cdae2c840bee5d174dde0f6cfc40f3cf63879f5c02a2da`。包包括双镜像的运行产物、课程包、加密运行配置和邮箱域名查询服务。上海已接收该批 Java 通知配置，恢复包仍由 `maqibu-release-0441-transfer.service` 上传。启动命令超时后独立核对了服务运行状态和上传文件的读取进度，完整回执待核对。
- 发布临时目录已停止使用。执行策略拦截了递归清理命令，本机临时目录 `C:/Users/lenovo/AppData/Local/Temp/maqibu-email-prod-3b3708b` 和主站 `/var/tmp/maqibu-email-prod-3b3708b` 分别保留约 43 MB 和 98 MB。
