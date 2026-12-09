# 服务器部署与恢复

已有网站更新时，按 [正常升级逐步说明](upgrade.md) 执行；发布包中的 `DEPLOY.md` 对应这份升级说明。首次上线且明确允许丢弃旧演示数据时，才使用 [全新部署说明](first-launch.md)，发布包中另存为 `FIRST-INSTALL.md`。

目标环境是单台 Linux 服务器：Nginx 提供 HTTPS 和前端静态文件，把 `/api` 转发到本机 Java 服务；MySQL 保存业务数据，媒体保存在持久磁盘目录。当前实现可继续使用服务器磁盘，无需额外购买 OSS。

## 准备环境

安装 JDK 17+、MySQL 8、FFmpeg/FFprobe、Nginx 和证书管理工具。部署模板兼容 Ubuntu 24.04 的 Nginx 1.24，HTTPS 入口使用 `listen 443 ssl http2`。准备域名、有效 HTTPS 证书和可以真实投递邮件的 SMTP 账号；Mailpit 只用于开发与隔离测试。

创建数据库 `htw`，使用 utf8mb4；为应用创建仅管理该库的账号。MySQL 监听本机，防火墙只开放所需的管理入口和 HTTP/HTTPS，不开放应用、数据库和测试邮件端口。

创建系统用户 `htw`，准备以下目录：

```text
/srv/htw/backend/app.jar       后端构建产物
/srv/htw/frontend/            frontend/dist 的内容
/etc/htw/backend.env          服务器配置与密钥
/var/lib/htw/media/           持久媒体
/var/log/htw/                 后端滚动日志
```

systemd 单元会为 htw 用户创建状态和日志目录；配置文件限制为服务账号可读。不要把媒体目录放在每次替换的发布目录里。

## 构建与安装

```sh
mvn -f backend/pom.xml verify
cd frontend
npm ci
npm test
npm run check:backend
npm run build
```

把 JAR 复制为 `/srv/htw/backend/app.jar`，把 `frontend/dist/` 的内容部署到 `/srv/htw/frontend/`。普通前端构建只使用真实接口；页面回归专用入口、模拟数据和测试媒体不包含在生产构建中。旧命令 `build:real` 仍作为 `build` 的兼容别名可用。

复制 `deploy/backend.env.example` 为 `/etc/htw/backend.env`，填写空值。模板已配置 `heretheworld.cn` 和阿里云杭州区域 SMTP：

| 配置                                    | 服务器含义                                                         |
| --------------------------------------- | ------------------------------------------------------------------ |
| DB_URL / DB_USERNAME / DB_PASSWORD      | 实际 MySQL 库与应用账号                                            |
| HTW_SECRET                              | 至少 32 字节且稳定保存的随机密钥；可用 `openssl rand -hex 32` 生成 |
| FRONTEND_ORIGIN / ALLOWED_ORIGINS       | 真实前端 `https://域名`；多个允许来源用逗号分隔，不加空格          |
| PUBLIC_API_BASE_URL                     | `https://域名/api/v1`，决定返回给浏览器的媒体地址                  |
| MEDIA_ROOT / LOGGING_FILE_NAME          | 持久媒体与日志的绝对路径                                           |
| SECURE_COOKIES                          | 正式 HTTPS 环境保持 true                                           |
| SMTP_* / MAIL_FROM                      | 阿里云杭州 `smtpdm.aliyun.com:465`；SMTP_AUTH/SMTP_SSL=true，SMTP_STARTTLS=false，填写发信地址专用 SMTP 密码；其他服务按提供商要求调整 |
| FORWARD_HEADERS_STRATEGY                | Nginx 部署使用 native；本地直接运行默认 none                       |
| SERVER_TOMCAT_REMOTEIP_INTERNAL_PROXIES | 仅信任本机代理；示例为 IPv4/IPv6 回环地址                          |
| JOBS_ENABLED / TASK_POLL_MS             | 启用后台队列和维护；初期保持 true / 1000                           |
| FFMPEG / FFPROBE                        | 服务器可执行文件的绝对路径                                         |

环境文件由 systemd 加载，不要直接作为 shell 脚本执行；JDBC URL 中可能含有 `&`。前端环境不能包含数据库密码、SMTP 密码或 HTW_SECRET。

复制 `deploy/backend.service` 为 `/etc/systemd/system/htw-backend.service`，检查 Java 路径和服务用户后：

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now htw-backend
sudo systemctl status htw-backend
curl -f http://127.0.0.1:8080/api/v1/system/capabilities
```

该单元使用可写状态/日志目录，其余系统路径只读；媒体处理的临时文件仍可在私有临时目录创建。查看启动失败可使用 journalctl，业务日志位于配置的滚动文件。

## Nginx 与 HTTPS

复制 `deploy/nginx-proxy.conf` 和 `deploy/nginx-site.conf` 到 `/etc/nginx/snippets/htw-proxy.conf`、`/etc/nginx/snippets/htw-site.conf`。尚未签发证书时，先将 `deploy/nginx-http.conf` 安装到 `/etc/nginx/conf.d/htw.conf`；证书签发后再用 `deploy/nginx.conf` 替换同一文件，两份入口不同时启用。

模板已使用 `heretheworld.cn` 与 `www.heretheworld.cn`，兼容 Ubuntu 24.04 的 Nginx 1.24，通过 `listen 443 ssl http2` 开启 HTTP/2。准备 `/var/www/acme` 用于 HTTP 证书验证；HTTP 初始站点可用于检查静态页面和公共 GET 接口，正式登录等 Cookie 流程在 HTTPS 启用后验收。正式站点将 HTTP 和 www 统一重定向至 `https://heretheworld.cn`。将 `deploy/renew-nginx.sh` 安装为 Certbot 的 deploy hook，并启用证书续期定时器，续期成功后检查并重载 Nginx。

```sh
sudo nginx -t
sudo systemctl reload nginx
curl -f https://你的域名/api/v1/system/capabilities
```

前端深层路径通过 try_files 回到 index.html；`/api` 原样转发，不去掉 `/api/v1`。只有二进制上传入口放宽到 500MiB，并关闭请求缓冲；其他请求保持 1MiB 上限。Cookie、Authorization、Range 与条件请求头继续传给后端，API 的错误响应不被替换成 Nginx HTML 页面。

Nginx 覆盖来源转发头，应用仅信任本机代理，从而按实际客户端地址限流。不要把 native 转发配置直接用于暴露在公网、可被任意客户端绕过 Nginx 访问的后端。

公开媒体保留后端 60 秒缓存策略，私有媒体 no-store；不为 API 配置共享代理缓存。Nginx 访问日志使用 `$uri`，不记录带上传票据的查询字符串。

配置依据：[Nginx proxy 模块](https://nginx.org/en/docs/http/ngx_http_proxy_module.html)、[Nginx 下载与版本](https://nginx.org/en/download.html)、[Compose 变量插值](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/)。

## 上线验收

检查 HTTPS 页面和深层路由、邮件投递、注册验证、登录刷新、退出、图片/音视频上传、草稿的私有读取、发布后的匿名读取、Range 播放，以及后台失败状态是否能展示。浏览器 Cookie 应具有 HttpOnly、合适的 Path、SameSite=Lax，并在 HTTPS 下带 Secure。

日志不应持续出现缺文件、转码失败或数据库连接错误。上传被拒绝时同时检查 Nginx 限制、项目能力接口和实际文件格式；不要只改其中一层的大小上限。

模板需要按服务器实际环境填写并验证。仓库中的本地测试不代表已完成某台公开服务器的部署；每次上线都应检查上述实际地址和服务。

## 备份和恢复

数据库、媒体、后端配置及 HTW_SECRET 需要配套保存。只有数据库没有媒体，作品仍会缺文件；只有媒体没有数据库，无法可靠还原归属和引用。

初期可在维护窗口暂停后端写入后备份：

```sh
sudo systemctl stop htw-backend
mysqldump --host=127.0.0.1 --user=htw --password --single-transaction --no-tablespaces --default-character-set=utf8mb4 --result-file=htw-backup.sql htw
sudo tar -czf htw-media-backup.tar.gz -C /var/lib/htw media
sudo systemctl start htw-backend
```

密码通过交互输入，不放在命令行。若某项备份失败，先处理失败并恢复服务，不把不完整文件当作可恢复备份。配置与密钥用访问受限的独立备份保存，备份应复制到服务器之外并定期演练恢复。

恢复时停止后端，在独立目标库中导入 SQL，还原相应时点的媒体和同一密钥，检查文件权限和配置，然后启动并验证。备份包含 Flyway 历史，不删除历史表或修改已执行的 V1 来绕过校验。

## 升级

已有部署使用 [正常升级步骤](upgrade.md) 和发布包中的 `deploy/upgrade.sh`。脚本先备份旧程序、数据库、媒体与环境文件，再替换前后端并检查后端就绪；保留 Nginx、证书和现有环境配置。`deploy/install-files.sh` 会写入 HTTP 初始站点，用于首次安装。

先验证、备份，再替换 JAR 与前端产物；不替换媒体目录。新增数据库结构通过后续 Flyway 迁移脚本实现。保留上一版产物用于程序回退；数据库结构发生变化时，是否能回退必须单独验证，不能仅换旧 JAR。

当前本地存储适合单机部署；将来增加多台应用服务器时，除共享数据库外，还需要所有实例能访问同一份媒体存储。仅复制 JAR 不会自动共享磁盘文件。

## 管理功能升级

本次代码包含 V2__admin_role.sql 和 V3__admin_users_and_audit.sql；已部署 V1 的环境应先备份数据库和媒体，再按普通发布流程替换 JAR 与前端静态文件。启动时 Flyway 顺序执行增量迁移，无需重建数据库，也不要修改已执行的 V1。回退旧 JAR 不会自动撤销数据库迁移，发布前保留备份与旧构建产物。

### 设置首个管理员

先通过正常页面注册并完成邮箱验证，用数据库维护账号连接实际应用库。下面使用占位用户 ID，先查询、确认账号属于你，再填写实际 ID；不要把用户名或邮箱猜作 ID。

```sql
SELECT id,username,email,email_verified,role,status FROM users WHERE email='你的已验证邮箱';

UPDATE users SET role='ADMIN'
WHERE id='已核对的实际用户ID' AND email_verified=TRUE AND status='ACTIVE' AND role='USER';

SELECT id,username,role,status FROM users WHERE id='已核对的实际用户ID';
```

预期 UPDATE 影响 1 行。刷新个人资料或重新登录后，昵称旁出现管理员徽标，导航出现“管理后台”，也可直接访问 `/admin`。服务器每次按数据库角色鉴权；没有默认管理员密码，也没有前端修改角色的接口。

角色撤销同样由维护者在数据库中将指定账号改回 USER；下一次管理请求就会被拒绝。角色授予/撤销属于维护操作，需要维护者自行留存变更记录，当前站内审计覆盖封禁、解封、管理删除和举报处理。日常管理操作要求填写原因；管理员不能在页面封禁自己或其他管理员。所有管理删除均无法恢复，请先核对目标。

这份说明是后续发布步骤，本地实现和推送仓库不会自动更新已运行的服务器。

## 二级评论升级

新增 V4__comment_replies.sql，已有 V1/V2/V3 均保持原样。先备份数据库，再同步部署后端与前端；Flyway 会增加可空引用字段、外键和索引，已有评论无需手动搬迁，仍是一级评论。升级会执行 ALTER TABLE，数据量较大时应在维护窗口操作。

V4 不删除既有评论数据。上线后删除一级评论会一并物理删除其回复，前端提供确认；管理员管理删除遵循同一规则。当前文档与仓库更新不会自动替换服务器上的程序。

## 访问活跃度升级

V5__site_activity.sql 新增 daily_visits，不改既有表或 V1–V4。同步部署新版后端与前端后，启动时自动迁移；无需新增配置、统计服务或任务队列。原有数据库账号需要具备当前库的建表权限。

访客 Cookie 沿用 SECURE_COOKIES：本地 HTTP 使用 false，正式 HTTPS 使用 true。ALLOWED_ORIGINS 与浏览器实际来源保持一致，否则登记返回 403。浏览器通过同源 /api/v1/system/visits 上报，不要在反向代理中丢弃 Origin 或 Set-Cookie，也不要为该 POST 配置共享缓存。

升级前的访问不会回溯补算；没有访问数据的日期显示 0。指标是每日独立浏览器的近似人数，不能当作严格自然人数或登录用户日活。统计 Cookie、密钥和数据库配套保存；本地测试及推送不会自动更新线上服务。

## 作品搜索升级

V6__work_search.sql 只新增作品类型分页索引，不修改既有迁移或作品数据。后端启动自动执行，前端同步部署后提供 /search。无需新增服务和配置；关键词为数据库字面包含查询，规模增大后应通过压测评估扫描成本。

## 举报升级

V7__content_reports.sql 新增举报表与分页索引，不修改 V1–V6。同步发布前后端后即可使用作品/评论举报、本人进度和管理处理，无需新增配置。处理记录与操作原因会保存在数据库备份中，删除内容不删除举报记录；处理说明会向举报人展示。

## 站内通知升级

V8__site_notifications.sql 新增通知表和收件人分页／未读索引，不修改 V1–V7。先备份，再同步部署前后端并启动，Flyway 自动迁移，无需新增配置、Redis 或消息队列。历史点赞、收藏、评论和已处理举报不补发通知；从新版业务操作开始记录。

通知保存在应用数据库中，当前不自动过期。删除作品或评论不会保留原文快照，通知会显示内容不可用。收藏通知的操作者不向收件人公开，但数据库记录仍用于去重，应与其他业务数据一起限制访问并备份。

## 上线线上五子棋

新版启动会执行 V9__online_gomoku.sql，仅新增房间与落子表。先按常规备份数据库，再同步更新前后端；无需新增账号配置或独立服务。普通登录用户均可在“小游戏”中进入对局。当前推荐沿用单实例后端部署。

Nginx 需要在普通 /api/ 代理之外加入 deploy/nginx.conf 中 /api/v1/games/gomoku/socket 的精确匹配 location，转发 Upgrade 和 Connection: upgrade，并使用 HTTP/1.1。已有通用代理片段将 Connection 清空，不能原样用于 WebSocket。修改后执行 sudo nginx -t，成功再 reload。客户端在 HTTPS 页面自动使用 wss，Origin 必须包含在现有 ALLOWED_ORIGINS 中；不需要额外开放后端端口。WebSocket 不可用时每 5 秒同步快照并尝试重连，但应检查代理配置以保证实时体验。

JOBS_ENABLED 控制房间定期清理，生产保持 true。等待房间 15 分钟到期，进行中棋局连续 30 分钟无落子到期；结束数据保留 7 天。部署重启会断开实时连接，客户端重连并读取数据库棋局；按既有备份策略包含新表即可。
