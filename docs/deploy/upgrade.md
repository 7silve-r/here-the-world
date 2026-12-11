# 已上线网站的正常升级

适用于已经部署到 `https://heretheworld.cn` 的项目。保留账号、作品、媒体、管理员角色、SMTP 密码、HTW_SECRET、Nginx 配置及 HTTPS 证书。v1.2.1 包含已发布作品的标题和正文编辑，并修复 JPEG 缩略图写入时解除文件预占的并发问题。相对 v1.1.0 无需新增数据库迁移，V1–V10 保持不变；从更早版本升级时 Flyway 仍会补齐尚未执行的迁移。原有账号、作品和媒体保持不变。

原来的 `deploy/install-files.sh` 用于首次安装，会写入 HTTP 初始站点。这次使用 `deploy/upgrade.sh`，不要执行全新部署说明中的删库、清空媒体或 `--fresh-config`。

## 1. 上传发布包

在笔记本上找到 `htw-v1.2.1.zip`。打开腾讯云 OrcaTerm 的文件管理器，进入服务器 `/home/ubuntu`，上传这个 ZIP。不是上传整个源码目录，也不需要在服务器安装 Node 或 Maven。

## 2. 在服务器解压并校验

以下命令在服务器终端执行。每个版本解压到新的独立目录，避免与早先版本混用。下面使用本次 v1.2.1 发布包：

```bash
cd /home/ubuntu
mkdir htw-v1.2.1
unzip htw-v1.2.1.zip -d htw-v1.2.1
cd /home/ubuntu/htw-v1.2.1
sha256sum --check SHA256SUMS
```

每一项都应显示 `OK`。出现校验错误时先重新上传，暂不更新服务器。

使用完整路径核对版本，避免在 `/home/ubuntu` 下误查文件：

```bash
cat /home/ubuntu/htw-v1.2.1/release.json
```

应用 `version` 应为 `1.2.1`，`tag` 为 `v1.2.1`，`apiVersion` 独立保持 `1.9.0`。对应发布内容见包内 `CHANGELOG.md`。

## 3. 备份并更新

先确保当前网站可正常访问、磁盘空间足够容纳数据库、媒体及旧程序的备份：

```bash
df -h / /var/backups
sudo systemctl is-active mysql nginx htw-backend
sudo nginx -t
```

三个服务应为 `active`，Nginx 配置检查应成功。随后执行：

```bash
sudo bash /home/ubuntu/htw-v1.2.1/deploy/upgrade.sh
```

脚本先校验发布包，然后短暂停止后端，将旧 JAR、前端、数据库、媒体和现有环境文件备份到 `/var/backups/htw/upgrade-日期时间-随机后缀/`。备份包含密码，仅 root 可访问。备份成功后才替换应用文件并启动后端，随后等待能力接口就绪。

它使用 `sudo` 下的 MySQL 本机 root socket 登录进行备份，适配此前的 Ubuntu MySQL 安装。如果遇到 `Access denied`，脚本会在替换程序之前停止升级并重新启动旧后端；先处理备份登录问题，不跳过备份，也不用重新修改应用账号密码。

更新只替换 `/srv/htw/backend/app.jar` 和 `/srv/htw/frontend/` 的应用文件。已打开网页可能仍使用旧版本的哈希资源，因此 `/assets/` 中旧文件暂时保留。后端配置、媒体目录、Nginx 配置、域名解析和证书都不重建，不需要重新申请证书或重新开通邮件。

看到 `Upgrade complete` 表示本机后端能力接口检查成功，仍需继续检查公开网站。脚本输出的备份路径请保留；后续应将备份复制到服务器之外。

## 4. 检查公开网站

```bash
sudo systemctl status htw-backend --no-pager -l
curl --fail --show-error --max-time 15 https://heretheworld.cn/api/v1/system/capabilities
curl -I --max-time 15 https://heretheworld.cn/
curl -I --max-time 15 https://www.heretheworld.cn/
```

预期能力接口返回 JSON，首页返回 200，www 地址返回 308 并跳转到主域名。启动日志可用：

```bash
sudo journalctl -u htw-backend -n 100 --no-pager
```

浏览器打开 `https://heretheworld.cn`，电脑用 `Ctrl + F5` 刷新，手机也重新加载已打开的页面。首页与关于本站底部应同时显示 ICP 备案号、公安备案原始图标及 `京公网安备11010802051635号`，两个链接分别可点击，手机端不横向溢出。再检查已发布内容编辑、冲突提示、精华和发布时间保持，以及 Markdown 编辑/预览、保存、发布详情与纯文本摘要，以及登录、图片/音视频和小游戏。生产发布包使用真实接口，独立预览页的演示账号和模拟接口不包含在生产代码里。

## 5. 出错时

先保存错误输出和脚本给出的备份路径。如果备份或文件复制阶段失败，脚本会尝试恢复旧程序并重新启动；如果新后端启动后的就绪检查失败，先查看日志，保留备份，不自动覆盖数据库。不要运行清空数据库、重新创建配置或首次安装命令来处理升级错误。

本次没有新增数据库迁移。需要回退程序时先核对迁移兼容性，保留现有字段及迁移记录。数据库、媒体或密钥的恢复需要确认具体原因，不能只凭页面报错就回退数据。
