<div align="center">

# Here the World

**世界在此 · 自由浏览与分享文字、影像和声音。**

[![Frontend](https://github.com/7silve-r/here-the-world/actions/workflows/frontend.yml/badge.svg)](https://github.com/7silve-r/here-the-world/actions/workflows/frontend.yml)
[![Backend](https://github.com/7silve-r/here-the-world/actions/workflows/backend.yml/badge.svg)](https://github.com/7silve-r/here-the-world/actions/workflows/backend.yml)

React 19 · TypeScript · Vite · Java 17 · Spring Boot 4 · MyBatis · MySQL

**当前发布：v1.2.0** · [更新记录](CHANGELOG.md)

[快速开始](#快速开始) · [项目结构](#项目结构) · [接口约定](docs/api/api-contract.md) · [正常升级](docs/deploy/upgrade.md) · [部署指南](docs/deploy/setup.md)

</div>

项目采用白色主调、红色强调的极简界面，保留二维拼接作品墙、拖动浏览与点击展开。图片和视频保留原始颜色，导航、表单、通知、管理和小游戏页面使用统一样式。

已上线网站更新见 [正常升级步骤](docs/deploy/upgrade.md)；首次配置服务器见 [部署指南](docs/deploy/setup.md)。部署模板配置 `heretheworld.cn`、阿里云杭州 SMTP 465 加密和 Nginx 1.24，真实密码在服务器填写。首页和关于本站展示 `京ICP备2026086523号`、带原始图标的 `京公网安备11010802051635号`，分别链接到对应的官方查询入口。

![白红极简界面的二维作品墙](docs/images/work-wall.jpg)

<p align="center"><sub>项目界面预览；画面使用隔离测试中的示例内容，不包含真实用户数据。</sub></p>

<details>
<summary>查看登录页与小游戏入口</summary>

![登录页](docs/images/login.jpg)

![小游戏入口](docs/images/games.jpg)

</details>

## 可以做什么

| 功能           | 说明                                                                                           |
| -------------- | ---------------------------------------------------------------------------------------------- |
| 二维作品墙     | 较新作品居中、较早作品向外排列，每件只展示一次；支持拖动、展开、位置恢复和精华筛选                       |
| 多种创作       | 发布文字、图片、视频、音频及音乐分享链接                                                       |
| 草稿与发布     | 保存草稿、处理媒体、修订已发布作品标题和正文、检查版本冲突、删除作品                                                     |
| Markdown 正文  | 正文与作品说明支持 Markdown、编辑预览、Mermaid 图表、数学公式、脚注和代码高亮，作品墙使用纯文本摘要                     |
| 互动与个人主页 | 点赞、收藏、二级评论回复，浏览作者作品和自己的收藏                                             |
| 账号管理       | 邮箱验证、登录会话、密码找回、个人资料与播放偏好                                               |
| 媒体访问       | 图片预览、音视频转码、私有资源校验及分段播放                                                   |
| 站点管理       | 管理员身份标识、用户查询与封禁、公开内容删除、精华指定及操作记录                                         |
| 关于本站       | 最近 30 天每日访客、今日访客数及 GitHub 源码入口                                               |
| 作品搜索       | 按标题、正文关键词及作品类型检索公开作品，支持游标分页                                         |
| 举报处理       | 举报公开作品或评论、查看本人进度、管理员核查与处理审计                                         |
| 在线五子棋     | 公开房间快速匹配、邀请链接与房间码、实时落子、重连恢复及认输退出                               |
| 单机小游戏     | 贪吃蛇与俄罗斯方块，支持键盘与手机操作、自动暂停和浏览器最高分；见 [小游戏说明](docs/games.md) |
| 站内通知       | 点赞、匿名收藏、评论回复及举报结果提醒，支持未读筛选和已读管理                                 |

公开作品按发布时间、作品 ID 倒序形成 30 分钟的稳定快照，从中心向外排列；浏览中保持位置，主动刷新后纳入新作品。加载结束后留白并提示已全部展示。

音乐分享链接当前采用外部打开，不提供站内音乐播放。

精华由管理员在“公开作品管理”中设置或取消，填写原因并校验作品版本。首页“精华作品”按钮筛选已发布的精华；切换时重建快照，新近发布的精华仍在中心。

作者可从已发布作品详情点击“编辑作品”，修改标题、正文或作品说明。保存后立即更新公开内容，原发布时间、媒体、精华与互动数据保留；作品墙排序保持不变。版本冲突时保留本地输入，读取服务器最新版本后再编辑保存。

### Markdown 写作

发布页的正文和作品说明可直接输入 Markdown，点击“预览”查看排版，切回“编辑”继续修改。支持标题、加粗、斜体、删除线、列表、引用、链接、表格、任务列表及代码块。保存草稿和再次编辑保留原始格式，正文上限仍为 20000 个 Unicode code point，格式符号也计入长度。

```markdown
## 今天的记录

这里有一段 **重点文字**。

- 第一件事
- 第二件事

> 一段引用
```

现有作品统一按 Markdown 展示；评论仍是普通文本。正文不执行 HTML，不支持内嵌图片或粘贴图片上传，图片语法仅显示说明文字；媒体继续通过原有上传入口添加。代码块保留缩进并支持横向滚动，填写代码块语言名后提供语法高亮。作品墙、列表及举报中的作品摘要均显示去除格式后的纯文本。详细约定见 [接口文档](docs/api/api-contract.md#51-输入与类型规则)。

流程图使用 Mermaid 代码块（也接受 `flowchart` 代码块语言别名，内容仍为 Mermaid 语法）：

```mermaid
flowchart TD
  A[阅读] --> B[记笔记]
  B --> C[分享]
```

也支持 Mermaid 时序图、类图、状态图等。行内公式写作 `$E=mc^2$`，独立公式用单独两行 `$$` 包围；脚注写作 `文字[^note]`，另起段落定义 `[^note]: 注释`。编辑框下方提供示例。

图表在进入可见区域后按需加载；语法错误保留源码与提示。图表配置指令、原始 HTML 和外部图片不开放，图表在无脚本权限的隔离框架内显示。

## 快速开始

以下示例使用 Windows PowerShell，从仓库根目录开始。Linux/macOS 使用 `./backend/mvnw`、`npm` 和相应的环境变量设置方式。

### 1. 准备环境

| 工具             | 要求                                                 |
| ---------------- | ---------------------------------------------------- |
| Java             | JDK 17 或更高版本，构建使用仓库中的 Maven Wrapper    |
| Node.js          | 22.12 或更高版本                                     |
| MySQL            | 8.x，准备数据库 `htw` 和对应应用账号                 |
| FFmpeg / FFprobe | 两个程序均可执行，用于媒体探测与转码                 |
| 邮件服务         | 本地可使用 Mailpit；对外发送验证码需要真实 SMTP 服务 |

<details>
<summary>使用 Docker 准备本地 MySQL 和邮件收件箱（可选）</summary>

复制 `deploy/.env.example` 为 `deploy/.env`，填写两个不同的数据库密码，再执行：

```powershell
docker compose --env-file deploy/.env -f deploy/compose.dev.yaml up -d
```

这个配置只启动 MySQL 和 Mailpit，前后端仍分别启动。本地邮件页面为 <http://127.0.0.1:8025>，SMTP 地址为 `127.0.0.1:1025`；Mailpit 不向真实邮箱投递。

</details>

### 2. 启动后端

在后端终端设置配置并构建：

```powershell
$env:DB_USERNAME = 'htw'
$env:DB_PASSWORD = '<数据库密码>'
$env:HTW_SECRET = '<首次生成并固定保存的随机密钥>'
$env:SECURE_COOKIES = 'false'

.\backend\mvnw.cmd -f backend/pom.xml package -DskipTests
java -jar backend/app/target/app.jar
```

- 默认数据库地址为本机 `3306/htw`，其他地址通过 `DB_URL` 设置。Flyway 在启动时创建表或执行后续迁移。
- `HTW_SECRET` 至少包含 32 个 UTF-8 字节。可执行 `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` 生成一次，保存后在后续启动中继续使用。
- FFmpeg 不在 PATH 时，设置 `FFMPEG`、`FFPROBE` 为实际可执行文件的绝对路径。
- 使用已有外置配置时，给启动命令追加 `--spring.config.additional-location=file:./backend/application-local.yaml`。真实密码和密钥只保存在本地或服务器配置中。

### 3. 启动前端

另开终端，首次配置时复制 `frontend/.env.example` 为 `frontend/.env.local`，然后执行：

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

访问 <http://localhost:5173>。前端默认连接真实后端，Vite 把 `/api` 转发到 `127.0.0.1:8080`；可通过 `API_PROXY_TARGET` 调整目标。

使用 Mailpit 时，注册后在本地收件箱读取验证码，再验证、登录。上传和媒体地址默认使用 `http://localhost:5173/api/v1`，与网页同源；更换主机或端口时，同步检查 `FRONTEND_ORIGIN`、`ALLOWED_ORIGINS` 和 `PUBLIC_API_BASE_URL`。

管理员仍使用普通账号登录，可照常创作和互动；昵称右侧显示红色星星，悬停提示“管理员专属”，导航中增加 `/admin` 管理入口。普通注册始终创建普通用户；首个管理员由站点维护者按 [部署指南](docs/deploy/setup.md#设置首个管理员) 授予，不提供公开提权接口。

主导航提供“关于本站”；`/about` 集中展示项目源码入口、今日访客及最近 30 天访问活跃度。统计按北京时间、同一浏览器每天一次去重，数据从升级上线后开始积累，不是严格自然人数或登录日活。

首页右上角以实色按钮提供登录／注册或退出入口。站内通知、我的举报和关于本站均使用线条图标配文字的主导航入口；通知入口显示未读数，`/notifications` 可查看互动及举报结果。收藏通知隐藏收藏者身份；自己对自己内容的互动不通知，十分钟内反复点赞或收藏会合并。页面可见时每三十秒更新，重新聚焦也会刷新。

浏览器标签页按页面显示“作品墙 / 登录 / 关于本站 · 世界在此”等标题，映射和源码地址集中在 `frontend/src/site/identity.ts`。网站图标以 `frontend/public/favicon.svg` 为绘制源文件，使用白底红色星星，与白红极简界面保持一致；32px PNG 和 180px Apple 图标一并提供。修改 SVG 后可在已安装 Chrome 的开发环境运行 `npm.cmd run generate:icons` 更新 PNG，普通构建无需启动浏览器。HTML 初始标题位于 `frontend/index.html`。

## 构建与验证

```powershell
# 仓库根目录：后端回归与打包
.\backend\mvnw.cmd -f backend/pom.xml verify

# 前端目录：单元测试、共享契约和生产构建
cd frontend
npm.cmd ci
npm.cmd test
npm.cmd run check:backend
npm.cmd run build
```

`check:backend` 读取后端测试导出的契约样本，需要先完成后端测试。前端构建结果位于 `frontend/dist`；`build:real` 保留为 `build` 的兼容别名，两者都连接真实接口。

页面交互回归通过 `npm.cmd run test:ui` 运行，使用独立测试入口和测试夹具；完整账号、上传和邮件流程另有真实后端联调。具体环境与命令见 [测试指南](docs/testing.md)。测试源码、配置模板随仓库保留，运行报告和构建产物不提交。

### 生成服务器发布包

在已提交且干净的工作区，从仓库根目录执行：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/build-release.ps1
```

脚本执行后端验证、前端测试及生产构建，将发布包保存在 `.reference/releases/v1.2.0/htw-v1.2.0.zip`；目录及文件名随应用版本变化。包内 `release.json` 记录应用版本、独立的接口契约版本、Git 标签（未创建时为 null）、源码提交号和构建时间，`CHANGELOG.md` 记录发布内容。脚本检查前后端及锁文件版本一致，已存在的同版本标签必须指向当前提交，避免同一个正式版本对应不同代码。

正式发布时统一更新前端 package.json/package-lock.json、后端父模块及各子模块 POM，并补充更新记录；提交合并后创建对应的 `v主版本.次版本.补丁号` Git 标签，再生成发布包并推送分支与标签。普通提交不递增发布版本。修复递增补丁号，兼容功能递增次版本号，不兼容变更递增主版本号；OpenAPI 契约版本独立维护，API 路径当前仍为 `/api/v1`。后端构建产物固定为 `backend/app/target/app.jar`，升级版本时无需改动启动命令或 CI 的 JAR 路径。

包内的 `DEPLOY.md` 用于已有网站升级，`FIRST-INSTALL.md` 用于明确允许清空旧演示数据的全新部署。正常升级使用 `deploy/upgrade.sh`，先备份数据与旧程序，再更新前后端，保留环境配置、媒体和 HTTPS。具体操作见 [升级说明](docs/deploy/upgrade.md)。

## 项目结构

```text
here-the-world/
├── frontend/
│   ├── src/                 页面、作品墙、API 客户端及样式
│   ├── tests/               单元测试、页面回归及隔离夹具
│   └── e2e/                 真实后端浏览器联调
├── backend/
│   ├── common/              异常、响应、访问者与通用工具
│   ├── infrastructure/      文件、媒体、事务、邮件与任务队列
│   ├── business/            接口、业务、DTO、Mapper 与请求校验
│   └── app/                 启动、安全配置、迁移与集成测试
├── deploy/                  Nginx、systemd、环境变量及开发/测试服务
└── docs/                    接口、技术设计、测试和部署说明
```

后端采用 Maven 多模块结构。MySQL 保存业务数据和媒体元信息，媒体字节保存在服务器磁盘；后台任务使用数据库队列，当前单机部署无需额外购买对象存储或消息队列。

## 文档导航

| 文档                                                                          | 适合什么时候阅读                      |
| ----------------------------------------------------------------------------- | ------------------------------------- |
| [接口约定](docs/api/api-contract.md) · [端点索引](docs/api/endpoint-index.md) | 查看请求、响应、错误码及媒体协议      |
| [OpenAPI](docs/api/openapi.json)                                              | 修改接口字段、校验规则或生成前端类型  |
| [后端设计](docs/backend-design.md)                                            | 理解会话、票据、并发、幂等及任务处理  |
| [测试指南](docs/testing.md)                                                   | 运行页面回归、真实 MySQL 和端到端验证 |
| [正常升级](docs/deploy/upgrade.md)                                            | 给已有网站更新前后端并保留数据与配置  |
| [部署与恢复](docs/deploy/setup.md)                                            | 配置服务器、HTTPS、SMTP、升级及备份   |

部署采用 **Nginx + Java 服务 + MySQL + 持久媒体目录**。服务器上的数据库、媒体文件和密钥需要独立备份；这些运行数据不由 GitHub 仓库保存。

测试演示作品使用的插画来源见 [素材说明](frontend/public/media/orange-juice/SOURCES.txt)。
