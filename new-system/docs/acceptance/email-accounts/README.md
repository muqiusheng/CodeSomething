# 邮箱注册与试用名额 · 本地验收

后端 0.12.0、前端 0.38.0、SQLite V29。生产基线取自 2026-11-26 发布记录，分别为 0.11.0、0.37.0 和 V28.1。验收使用临时数据库、本机回环端口及进程内收件箱。测试收件接口仅在测试类路径中运行，正式 JAR 不包含该接口。

文中的截图和 JSON 明细链接用于本地验收，文件保存在本目录。

## 发信加固复验

- 回环 SMTP 465 隐式 TLS、587 STARTTLS 均完成 AUTH 后才接受邮件。接收端核对中文 From、Date、Message-ID 和纯文本验证码。HTTPS 回环验证了 Bearer、JSON 发件人、收件人和正文，以及上游 403 的脱敏诊断。测试服务故意回显测试 Token、邮箱和验证码，应用日志和管理员响应只保留安全说明。复测入口为 `new-system/tooling/checks/check-mail-transports.py --java <JDK 21 java> --jar <打包后的 JAR> --openssl <OpenSSL>`。
- 后端专项回归 44 项。覆盖非法邮箱返回 400、同步发信失败立即可重试且保留小时上限、异步找回失败记数、邮箱验证审计、测试邮件权限与限频、V28.1 旧库升级。管理员测试邮件每人 10 分钟限 5 次，全站 10 分钟限 20 次。发信失败计数按进程保留滚动 24 小时，重启清零。
- `npm test` 73 项通过，`npm run build` 通过，网关 8 项通过。Chromium 使用 1440×900、390×844 和浅深两色检查 36 组账号页面，实测管理员发送测试邮件。用 `--accounts-only` 运行下面的浏览器入口可单独复测本次范围。 [布局记录](mail-hardening-layouts.json)
- 默认预览地址由 Chromium 发起注册发码并收到 200，错误 Origin 仍收到 403。真实模式以私有测试配置连接本机不可用的 HTTPS 端点，连续两次请求都进入发信并返回 503。两次预览按 Enter 退出，确认前后端端口释放和独立构建、数据库目录清除。
- `preflight.sh` 的 shell 语法和邮件配置校验通过。用合成参数对生产和 ECS 两份环境模板运行 Compose `config --quiet`，均通过。Instabox 出站与供应商收件待验收。
- 关键截图和布局记录归档后，已清理本轮验收的 `new-system/runtime/email-hardening-browser-20261128`（2,975,935 字节）和 `new-system/runtime/email-hardening-transport-build-20261128`（45,230,263 字节）。
- 名额弹窗 [桌面浅色](quota-1440-light.png) · [桌面深色](quota-1440-dark.png) · [手机浅色](quota-390-light.png) · [手机深色](quota-390-dark.png)
- 邮件服务 [桌面浅色](mail-1440-light.png) · [桌面深色](mail-1440-dark.png) · [手机浅色](mail-390-light.png) · [手机深色](mail-390-dark.png)

## 从本机浏览器试收邮件

请在仓库根目录从 PowerShell 7.2+ 执行下列命令。本机需要 JDK 21、Maven 和前端依赖。默认访问 `http://127.0.0.1:15278/register`，后端绑定 `127.0.0.1:15288`。端口可用 `-FrontendPort` 和 `-BackendPort` 指定，始终使用脚本打印的地址，含相同主机名和端口。预览会编译独立 JAR、创建临时账号库，并在终端显示本次预览的管理员登录信息。按 Enter 结束后会关闭前后端并删除该次工作目录。

```powershell
& new-system/tooling/start-email-preview.ps1
```

默认捕获模式可以离线注册和找回密码。申请验证码后，按终端打印的命令读取最近一封本地邮件。真实发信模式先将 [私有配置模板](../../../tooling/local-mail.env.example) 复制到 Git 忽略的 `new-system/runtime/local-mail.env`，取消 QQ SMTP 465、阿里云 SMTP 465 或 Resend HTTPS 三组中一组的注释，再填写凭据。文件使用 UTF-8 `KEY=VALUE`，可用配对引号，脚本按原值读取。

```powershell
& new-system/tooling/start-email-preview.ps1 -MailMode real
# 也可显式传入 -EnvFile 'D:/private/local-mail.env'
```

在预览注册页填写自己的收件邮箱，收到验证码后完成注册，再退出并用「忘记密码」验证找回。可先进入 `/admin/runners` 使用「发送测试邮件」检查配置。收件验收包括收件箱、垃圾邮件和投递耗时。

### maqibu.online 真实收件清单

1. Resend 优先使用 HTTPS 443。Cloudflare 发布退信子域的 SPF TXT 和 MX、供应商给出的 DKIM TXT，以及发件域的 DMARC TXT。阿里云 DirectMail 使用所在地域的 SMTP 465，发布发件域的 SPF TXT、控制台所给 DKIM TXT 和 DMARC TXT，并完成控制台要求的验证记录。环境变量、DNS 记录填写和 Instabox 出站检查命令见[部署发信指南](../../../deployment/README.md#主站邮件出站与上海恢复)。
2. 上线窗口进入「运行环境 → 邮件服务」，分别向 QQ、163、Gmail、Outlook、校内测试邮箱各发一封，记录实际到达时间、所在文件夹与邮件头认证结果。供应商接收邮件后仍需检查目标收件箱与服务商退信记录。当前工作区未发现私有发信配置，真实账号收件和 Instabox 出站留待提供凭据和测试邮箱后核对。

## 核对结果

- 后端三个运行开关均开启，本地全量回归按测试类合并为 45 类、219 项，零失败、零错误、零跳过。首轮执行在课内 SQL 回归中断，续跑未完成的 11 类，最后重跑受修改影响的 4 类。逐类对照 Surefire XML；重复执行只计一次。真实 MySQL 验证包括 55 道考试 SQL 与 177 道实验参考答案。[后端逐类结果](backend-results.json)

- 使用 V28.1 数据构造两个共用邮箱的旧账号，保留历史邀请码和登记关系。迁移后两账号均未验证，完整性检查为 ok，外键检查无记录。先验证的账号获得找回资格，第二个账号收到 409。独立学员库按原 Flyway 入口升级，V24 定向补迁移保留。
- 最后一个名额由两个并发注册请求争用，仅一个成功。重复用户名、无效验证码、弱密码和满额拒绝后，合法验证码仍可用于符合条件的注册。冻结不释放邮箱与名额，删除释放两者。管理员调低、暂停、扩容都立即生效。
- 验证码有效期 10 分钟，最多五次猜测。哈希绑定随机记录 ID，按用途、邮箱和学员匹配。验证和写入处于同一 SQLite IMMEDIATE 事务。找回邮件带用户名，HTTP 统一中性响应；管理员、冻结或未验证学员不会收到邮件。重置后用新密码登录成功，旧 Access 和 Refresh 均返回 401。
- 浏览器覆盖公开介绍、注册、重复邮箱、名额调整、暂停注册、档案验证状态、存量空邮箱补绑及忘记密码。每个状态取 1440×900 / 390×844 和浅色 / 深色四组，共 32 组。公开介绍页回归另检查 15 组布局、18 组主题对比度、无 JavaScript FAQ、页面入口和已登录学员返回首页。[账号布局记录](account-layouts.json) · [公开介绍页记录](public-landing.json)
- 四份现有 Compose 与追加邮件出站的五份 Compose 均通过本地 config 解析。比较结果确认 backend 保留私有 api 网络及原卷映射，只有 backend 新接邮件网络。Instabox 模板替换为测试参数后，使用本地 edge 镜像运行 nginx -t 成功。在无外网容器内，可信入口的 IPv4 和 IPv6 均透传给回显后端，缺少入口凭据返回 409。代理信任链的 HTTP 回归还验证了第二位学员在首位触发 429 后仍可正常请求。

- 正式单 JAR 使用临时数据库与仅信任本机测试证书的 JVM，分别向回环 SMTP 465、587 STARTTLS 与 HTTPS 接收端发送注册邮件。三次均核对到正确收件地址及六位验证码；SMTP 连接在认证前完成 TLS，HTTPS 接收端核对 Bearer 凭据与 JSON 正文。真实邮件供应商及实际投递率属于生产验收。

- 账号、迁移、角色隔离和本机模式的最终四类专项合计 40 项通过。前端单测 68 项通过，生产构建通过；网关 8 项通过。无需外部发信账号。浏览器使用回环地址，全部验收服务已退出，620 个一次性文件已按确切目录清理，释放 317,001,495 字节。共核对 6 个临时主库和学员分库的 SQLite 完整性及外键约束。

## 复测入口

在仓库根目录执行。前端命令在 new-system/frontend 中执行。Windows 的 JDK 与浏览器工具路径沿用仓库的本机环境。

1. 后端常规命令为 `& new-system/tooling/backend.ps1 test`。运行完整判题回归前启用 CS_RUN_DOCKER_TESTS、CS_RUN_PUBLIC_DOCKER_TESTS、CS_RUN_LOCAL_TESTS（均为 true），准备仓库测试指定的本机 Docker 镜像和 Maven 缓存。账户专项及可运行 JAR 使用 `& new-system/tooling/backend.ps1 package -TestName 'PublicAccessTest,EmailAccountTest,ProductionUpgradeTest,InteractiveLearningApiTest'`。
2. 前端执行 `npm test` 和 `npm run build`。多个本地任务共用工作区时，使用 `npm run build -- --outDir <独立构建目录>`。
3. 网关执行 `node --test new-system/tooling/tests/instabox-gateway.test.mjs`。该测试使用本地模拟源站与管理 API，不访问 Cloudflare 账户。
4. 先激活 video-browser-runtime，设置 CS_JAVA_HOME 为 JDK 21 路径、CS_BROWSER_BIN 为 agent-browser 原生可执行文件；本机需具备 Python Playwright 和 Chrome。执行 `python new-system/tooling/checks/run-email-acceptance.py --site <独立构建目录> --output <本次证据目录>`。入口读取 PublicAccessTest 的 Surefire 测试类路径，自行创建新数据库、启动与关闭服务，并运行两个浏览器套件。

## 截图

[桌面注册](register-1440-light.png) · [重复邮箱](duplicate-390-dark.png) · [管理员名额](quota-1440-light.png) · [暂停注册](paused-390-light.png) · [旧账号补验证](verify-390-light.png) · [学员档案](profile-1440-dark.png) · [手机忘记密码](reset-390-dark.png)

## 生产上线待办

1. 在同批备份的隔离副本上升级主库及学员分库，检查 integrity_check / foreign_key_check、邀请码审计和当前学员数。核对主库重复邮箱、未验证账号、空邮箱及冻结账号；历史同邮箱账号须人工核对归属。可按以下只读查询列出涉及的账号。
2. 为 codesomething 配置 SMTP 465/587 TLS 或兼容 JSON/Bearer 的 HTTPS 邮件服务、发件人及凭据，落实按目的地址与端口限制的出站网络，确认上海恢复环境同样具备该配置。初次试用名额默认为 max(50, 当前学员数)，显式默认值替代 50，后续以后台保存值为准。
3. 同批发布主站后端、前端、Nginx 和 Worker。真实域名通过专用测试学员核对收件、冷却、试用名额以及真实来源 IP 的限频分桶。确认判题隔离及备用站 409，然后把同批版本和可恢复数据同步至上海，保留悉尼冷备。
4. 候选版的真实供应商投递、目标平台出站规则及生产数据核对均待上线窗口执行。

```sql
SELECT id, username, email, status, email_verified_at
FROM users
WHERE deleted_at IS NULL AND email IN (
    SELECT email FROM users WHERE email IS NOT NULL AND deleted_at IS NULL
    GROUP BY email HAVING count(*) > 1
)
ORDER BY email, created_at;
```

设计参考：[OWASP 密码恢复](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)。
