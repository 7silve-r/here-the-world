# Here the World

一个以二维作品墙为入口的创作分享项目，支持文字、图片、视频、音频和音乐分享链接，以及账号验证、个人资料、点赞、收藏和评论。

前端使用 React、TypeScript 和 Vite；后端使用 Java 17、Spring Boot 4、Spring Security、MyBatis 和 MySQL。媒体文件存储在服务器磁盘，数据库保存元信息和存储 key；FFmpeg/FFprobe 负责音视频探测、转码和视频缩略图。

## 目录

| 目录 | 职责 |
| --- | --- |
| `frontend/` | 页面、作品墙、API 客户端、开发 Mock、单元测试和浏览器联调 |
| `backend/common/` | API 异常、响应描述、访问者和通用工具 |
| `backend/infrastructure/` | JSON、密码学、事务资源锁、文件存储、邮件和数据库任务队列 |
| `backend/business/` | Controller、Service、DTO、Row、MyBatis Mapper 和请求校验 |
| `backend/app/` | 启动、安全链、异常处理、调度、配置、Flyway 迁移及集成测试 |
| `docs/api/` | 共享 OpenAPI、接口约定和端点索引 |
| `deploy/` | 隔离测试服务、本地开发服务、Nginx 和 systemd 示例 |

## 本地运行

需要 JDK 17 或更高版本、Maven、Node.js 22.12 或更高版本、MySQL 8，以及可执行的 FFmpeg/FFprobe。后端也提供 Maven Wrapper。

1. 准备数据库 `htw` 和仅访问该库的账号 `htw`。可使用本机 MySQL，或复制 `deploy/.env.example` 为 `deploy/.env`，填写两个不同的数据库密码后启动开发服务：

   ```sh
   docker compose --env-file deploy/.env -f deploy/compose.dev.yaml up -d
   ```

   Compose 只启动 MySQL 和开发邮件收件箱，后端、前端分别启动。本地邮件页面为 `http://127.0.0.1:8025`；该收件箱用于开发，不向真实邮箱投递。

2. 在 PowerShell 的后端启动终端中配置环境并启动：

   ```powershell
   $env:DB_USERNAME = 'htw'
   $env:DB_PASSWORD = '<数据库密码>'
   $env:HTW_SECRET = node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   $env:SECURE_COOKIES = 'false'
   # 如 FFmpeg 不在 PATH 中，分别设置 FFMPEG、FFPROBE 为可执行文件的绝对路径。
   mvn -f backend/pom.xml package -DskipTests
   java -jar backend/app/target/app-0.0.1-SNAPSHOT.jar
   ```

   默认连接本机 `3306/htw`，邮件连接本机 `1025`，后端监听 `127.0.0.1:8080`。非默认数据库地址通过 `DB_URL` 指定。Flyway 在启动时建表/执行迁移，`HTW_SECRET` 必须至少包含 32 个 UTF-8 字节，且重启时应继续使用相同的值。

3. 另开终端，复制 `frontend/.env.example` 为 `frontend/.env.local`，然后：

   ```sh
   cd frontend
   npm ci
   npm run dev
   ```

   访问 `http://localhost:5173`，Vite 把 `/api` 转发到后端。上传和媒体地址默认使用 `http://localhost:5173/api/v1`，与网页保持同源。注册后在本地邮件页面读取验证码，再验证和登录。如果改用其他主机或端口，需要同步 `FRONTEND_ORIGIN`、`ALLOWED_ORIGINS` 和 `PUBLIC_API_BASE_URL`；部署时将后者设为 `https://你的域名/api/v1`。已有外置 `application-local.yaml` 也应检查该地址，外置配置会覆盖项目默认值。

Linux/macOS 使用 `export NAME=value` 设置相同环境变量。密码和服务端密钥只配置在后端环境中，不放入前端的 `VITE_*` 变量。

## 构建与验证

```sh
mvn -f backend/pom.xml verify
cd frontend
npm ci
npm test
npm run check:backend
npm run build:real
```

`check:backend` 使用后端 `ApiContractTest` 导出的响应，因此要先运行后端测试。部署使用 `build:real`；普通 `build` 会遵循当前前端模式，未配置时为 Mock。

[测试指南](docs/testing.md) 分别说明 H2 回归、真实 MySQL 跨实例验证、契约检查、真实浏览器和外部媒体测试。

## 接口与实现

- [接口约定](docs/api/api-contract.md)：请求、响应、状态码、Cookie 和媒体协议。
- [OpenAPI](docs/api/openapi.json)：接口与字段约束的共享来源；后端资源副本必须同步。
- [端点索引](docs/api/endpoint-index.md)：按功能查找接口。
- [后端技术设计](docs/backend-design.md)：认证、票据、事务、幂等、后台任务、媒体和清理。
- [服务器部署与备份](docs/deploy/setup.md)：HTTPS、环境变量、持久目录、启动、升级及恢复。

v1 的音乐链接只提供规范化链接和外部打开，元信息可以是 PARTIAL，后端不抓取第三方网页或提供站内音乐播放。作品墙支持无限拖动，但每个作品流快照最多抽取 2000 个作品、有效期 30 分钟；数据耗尽后允许显示空槽位，不循环伪装成新作品。

## 当前验证记录

2026-11-29：后端 1452 项普通测试及打包通过，独立 MySQL 8.0.46 上 16 项跨实例测试通过；前端 51 项单元测试、7 个真实浏览器完整流程通过。37 个 JSON 操作的契约检查通过，联合校验了 40 份后端样本和 236 份浏览器响应。真实浏览器验证包含六分钟视频和 Range 请求。

部署示例经过 Compose 配置解析、Nginx 语法检查和本地 HTTPS 冒烟验证。测试中的本地服务不是已部署的公开站点；正式上线仍需配置自己的服务器、域名、证书和 SMTP。

