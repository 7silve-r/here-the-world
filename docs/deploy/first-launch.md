# heretheworld.cn 全新部署步骤

适用环境：腾讯云 Ubuntu 24.04、Nginx 1.24、MySQL 8、Java 17 或以上，已有 `htw-backend` 服务；ICP备案已通过。主域名为 `heretheworld.cn`，发信地址为 `noreply@notify.heretheworld.cn`，邮件推送区域为阿里云华东 1（杭州）。

本文仅适用于明确允许丢弃旧演示数据并重新建立站点的情形。已有网站更新时使用 [正常升级步骤](upgrade.md)，保留账号、作品、媒体和配置。

本流程会重新创建项目数据库和媒体内容。清理仅针对 MySQL 的 `htw` 库、`/var/lib/htw/media` 和本项目部署目录；不重装服务器、不清空 MySQL 的其他库、不删除整个 Nginx 配置目录。

每个代码块都标明执行位置。遇到报错先停在当前步骤，解决后再继续。密码只在你的服务器填写，不发到聊天或 GitHub。

## 1. 确认域名和防火墙

在腾讯云 DNSPod 的 `heretheworld.cn` 下确认：

| 主机记录 | 类型 | 记录值 |
| --- | --- | --- |
| @ | A | 这台服务器的公网 IPv4 |
| www | CNAME | heretheworld.cn |

邮件的 TXT/MX/DKIM 等记录保持阿里云验证通过时的值，不把邮件子域名指向你的服务器。没有可用 IPv6 时不要额外添加 AAAA 记录。

在腾讯云轻量服务器的防火墙放行 TCP 80、443，管理端口 22 保留必要访问；8080、3306、8081 不向公网开放。SMTP 使用服务器到阿里云 465 端口的出站连接，不需要开放服务器入站 465。

**笔记本 PowerShell：**

```powershell
Resolve-DnsName heretheworld.cn -Type A
Resolve-DnsName www.heretheworld.cn -Type A
```

两者应最终指向服务器公网 IPv4。若有错误，先修正 DNS，再申请证书。

## 2. 上传和解压发布包

发布包包含后端 JAR、前端生产文件、部署模板和安装脚本，不含真实密码、本地配置或演示数据库。本文对应包内的 `FIRST-INSTALL.md`；`DEPLOY.md` 为已有网站升级说明。以下以 `htw-v1.2.1.zip` 为文件名示例，实际操作时使用收到的发布包及对应版本目录。

打开 OrcaTerm 文件管理器，进入 `/home/ubuntu`，上传 ZIP。然后在服务器终端执行：

```bash
sudo apt-get update
sudo apt-get install -y unzip rsync certbot openssl
mkdir /home/ubuntu/htw-v1.2.1
unzip /home/ubuntu/htw-v1.2.1.zip -d /home/ubuntu/htw-v1.2.1
cd /home/ubuntu/htw-v1.2.1
sha256sum -c SHA256SUMS
ls -lh app.jar frontend/index.html
```

预期：校验全部为 `OK`，并能看到 JAR 和首页文件。若目标目录已存在，不要把不同版本直接解压混在一起，应换一个空目录并在后续使用该目录。`release.json` 记录应用版本、接口契约版本、Git 标签、源码提交号和构建时间。

## 3. 停止旧后端并清空演示数据库

**服务器终端：**

```bash
sudo systemctl stop htw-backend
sudo mysql
```

进入 `mysql>` 后，先确认数据库名称，再执行以下 SQL。将两处 `填写新的数据库密码` 替换成同一个自己保存的密码，保持英文单引号；可在另一个服务器终端用 `openssl rand -hex 16` 生成只含十六进制字符的密码。

```sql
SHOW DATABASES;
DROP DATABASE IF EXISTS htw;
CREATE DATABASE htw CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'htw'@'127.0.0.1' IDENTIFIED BY '填写新的数据库密码';
ALTER USER 'htw'@'127.0.0.1' IDENTIFIED BY '填写新的数据库密码';
GRANT ALL PRIVILEGES ON htw.* TO 'htw'@'127.0.0.1';
EXIT;
```

这会删除旧 `htw` 库里的作品、账号和迁移记录。不要把库名换成 `mysql`、`sys` 或其他项目数据库。新版启动时 Flyway 自动从 V1 执行到 V9，无需手工建表。

**服务器终端：**

```bash
mysql --host=127.0.0.1 --user=htw --password htw
```

按提示输入刚设置的数据库密码，不会显示输入字符。进入后执行：

```sql
SELECT DATABASE(), CURRENT_USER();
SHOW TABLES;
EXIT;
```

预期：当前库为 `htw`、账号为 `htw@127.0.0.1`，表为空。

## 4. 清理旧媒体并安装新版文件

**服务器终端：**

```bash
sudo readlink -f /var/lib/htw/media
```

先核对输出恰好为 `/var/lib/htw/media`。确认后执行：

```bash
sudo find /var/lib/htw/media -xdev -mindepth 1 -delete
cd /home/ubuntu/htw-v1.2.1
sudo bash deploy/install-files.sh --fresh-config
```

第一条只清空媒体目录内部，保留目录本身。安装脚本会替换本项目 JAR 和前端文件、安装 systemd 与 HTTP 初始站点，并重新生成 `/etc/htw/backend.env` 和一个随机 HTW_SECRET。`--fresh-config` 会覆盖旧项目配置，仅用于本次全新部署；脚本不会启动服务，也不会替你删除数据库。

新文件位置：

| 路径 | 用途 |
| --- | --- |
| /srv/htw/backend/app.jar | 新后端 |
| /srv/htw/frontend | 新前端 |
| /etc/htw/backend.env | 服务器配置，只需填写密码等实际值 |
| /etc/nginx/conf.d/htw.conf | 当前启用的站点入口，先 HTTP、后 HTTPS |
| /etc/nginx/snippets/htw-site.conf | 静态文件、API、上传与五子棋 WebSocket |
| /var/lib/htw/media | 新媒体目录 |
| /var/log/htw/backend.log | 后端日志 |

## 5. 填写服务器配置

**服务器终端：**

```bash
sudo nano /etc/htw/backend.env
```

找到并填写两个空值：

```ini
DB_PASSWORD=第3步设置的数据库密码
SMTP_PASSWORD=阿里云发信地址单独设置的SMTP密码
```

这两个密码不同。`SMTP_PASSWORD` 不是阿里云账号登录密码。密码包含空格时要用英文双引号包住；为减少手动填写转义问题，可使用只含字母数字的长随机密码。

其余生产配置已预填，核对以下内容：

```ini
DB_USERNAME=htw
DB_URL=jdbc:mysql://127.0.0.1:3306/htw?useUnicode=true&characterEncoding=UTF-8&serverTimezone=UTC
MEDIA_ROOT=/var/lib/htw/media
FRONTEND_ORIGIN=https://heretheworld.cn
PUBLIC_API_BASE_URL=https://heretheworld.cn/api/v1
ALLOWED_ORIGINS=https://heretheworld.cn
SECURE_COOKIES=true
SMTP_HOST=smtpdm.aliyun.com
SMTP_PORT=465
SMTP_USERNAME=noreply@notify.heretheworld.cn
SMTP_AUTH=true
SMTP_SSL=true
SMTP_STARTTLS=false
MAIL_FROM=noreply@notify.heretheworld.cn
JOBS_ENABLED=true
FFMPEG=/usr/bin/ffmpeg
FFPROBE=/usr/bin/ffprobe
```

HTW_SECRET 已由安装脚本生成，保留这一行，不再重复生成。Nano 保存方法：`Ctrl+O`，按回车确认，再 `Ctrl+X` 退出。不要把这个 env 文件作为 shell 脚本执行。

## 6. 启动后端并启用 HTTP 初始站点

**服务器终端：**

```bash
sudo systemctl enable --now htw-backend
sudo systemctl status htw-backend --no-pager -l
curl -i http://127.0.0.1:8080/api/v1/system/capabilities
```

预期：服务为 `active (running)`，接口返回 HTTP 200 和 JSON。首次启动会自动建表。若失败，查看：

```bash
sudo journalctl -u htw-backend -n 100 --no-pager
```

后端正常后检查 Nginx：

```bash
sudo nginx -t
sudo systemctl reload nginx
curl -I -H 'Host: heretheworld.cn' http://127.0.0.1/
curl -i -H 'Host: heretheworld.cn' http://127.0.0.1/api/v1/system/capabilities
```

语法检查成功后再执行 reload。预期静态首页和公共接口都返回 200。如果提示重复的 `server_name`，执行 `sudo nginx -T` 查找另外包含 `heretheworld.cn` 的旧项目站点，只停用重复的旧站点文件，不清空整个 Nginx 目录。

用笔记本浏览器打开 `http://heretheworld.cn` 和 `http://www.heretheworld.cn`，应该能看到新页面。此时只验证公开页面与公共 GET 接口，注册、登录、私有媒体等功能等 HTTPS 启用后再测；生产 Cookie 已启用 Secure。

## 7. 申请 HTTPS 证书

两条域名必须都已解析正确，公网 TCP 80 已放行，HTTP 页面能从笔记本访问，再执行：

```bash
sudo certbot certonly --webroot -w /var/www/acme \
  --cert-name heretheworld.cn \
  -d heretheworld.cn -d www.heretheworld.cn
```

首次使用按提示填写接收续期提醒的真实邮箱并接受服务条款。成功后确认：

```bash
sudo ls -l /etc/letsencrypt/live/heretheworld.cn/fullchain.pem /etc/letsencrypt/live/heretheworld.cn/privkey.pem
```

预期两个文件均存在。若认证失败，先修复 DNS、80 端口或 ACME challenge 路径；不要跳过这一步直接启用 HTTPS 配置。

## 8. 切换正式 HTTPS 站点与自动续期

**服务器终端：**

```bash
cd /home/ubuntu/htw-v1.2.1
sudo install -o root -g root -m 644 deploy/nginx.conf /etc/nginx/conf.d/htw.conf
sudo nginx -t
sudo systemctl reload nginx
sudo systemctl enable --now certbot.timer
sudo certbot renew --dry-run
```

若 nginx -t 报错，不继续执行 reload，先按错误提示修正。正式配置兼容 Nginx 1.24，无需升级 Nginx。安装脚本已安装续期 deploy hook，真实续期成功后检查并重载 Nginx；dry-run 用于验证续期流程。

检查域名：

```bash
curl -I http://heretheworld.cn/
curl -I https://www.heretheworld.cn/
curl -I https://heretheworld.cn/
curl -i https://heretheworld.cn/api/v1/system/capabilities
```

预期前两个为 308 并跳转到 `https://heretheworld.cn/`，主域名首页与 API 为 200。保持公网 80 开放，用于跳转和以后续期。

## 9. 实际验收

浏览器访问 `https://heretheworld.cn`，首页及关于本站底部应显示 `京ICP备2026086523号` 和带公安备案图标的 `京公网安备11010802051635号`，分别打开工信部和公安备案查询页。号码与链接在 `frontend/src/site/identity.ts`，原始图标在 `frontend/public/beian-mps.png`。换用其他域名时使用对应主体的真实备案信息。

按顺序测试：

1. 注册自己的账号，收到验证码并验证；重发验证码遵循 60 秒冷却。
2. 登录、刷新网页、退出、重新登录。
3. 找回密码并从邮件链接进入重置页面，链接域名应为 `https://heretheworld.cn`。
4. 上传图片、视频或音频；草稿只有作者可读，发布后用未登录窗口读取。
5. 两个账号分别打开五子棋，测试邀请、落子、刷新重连、退出。
6. 手机打开首页、关于本站和三个小游戏，确认按钮、备案号和页面布局。

收不到邮件时同时检查阿里云发送记录和服务器 `journalctl`。等待发信域名验证通过、SMTP 密码设置生效；认证失败检查发信账号/专用密码，超时检查服务器出站网络。阿里云受理成功与最终进入收件箱是两个阶段，也检查垃圾邮件文件夹。

## 10. 设置首个管理员（需要时）

先完成自己的注册和邮箱验证。服务器执行 `sudo mysql htw`，查询：

```sql
SELECT id,username,email,email_verified,role,status FROM users;
```

核对你自己的用户 ID，再执行：

```sql
UPDATE users SET role='ADMIN'
WHERE id='复制你自己的实际用户ID' AND email_verified=TRUE AND status='ACTIVE' AND role='USER';
EXIT;
```

预期更新 1 行。重新登录后出现管理员星星和管理入口。

## 后续维护

项目由 systemd 运行，关闭笔记本或 OrcaTerm 不会停止网站。后续按 [正常升级步骤](upgrade.md) 备份并更新程序，保留数据库、媒体和密钥；备案信息发生变化时同步更新页面中的号码与链接。

以后在笔记本仓库根目录运行 `powershell -ExecutionPolicy Bypass -File scripts/build-release.ps1` 生成新包；脚本要求工作区已提交，默认执行后端 verify、前端测试和生产构建。发布产物只在本地生成，不提交密码、JAR 或 ZIP 到 GitHub。换一台服务器或自行改域名时，需同步调整 DNS、Nginx、后端环境配置和备案信息。

参考：[阿里云 SMTP 服务地址](https://help.aliyun.com/zh/direct-mail/smtp-endpoints)、[Certbot 官方说明](https://certbot.eff.org/instructions)、[Nginx HTTP/2](https://nginx.org/en/docs/http/ngx_http_v2_module.html)、[腾讯云备案号展示说明](https://cloud.tencent.cn/document/product/243/61412)。
