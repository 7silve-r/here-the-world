# 测试与联调

所有命令从仓库根目录开始；进入 `frontend` 后的命令另行标明。默认测试使用独立 H2 内存库与 `target/` 下的临时文件，不使用开发数据库。

## 普通后端与媒体测试

```sh
mvn -f backend/pom.xml verify
```

外部媒体测试需要本机 FFmpeg/FFprobe，且需要显式启用：

```sh
mvn -f backend/pom.xml verify -Dhtw.media-tests=true -Dhtw.test.ffmpeg=/usr/bin/ffmpeg -Dhtw.test.ffprobe=/usr/bin/ffprobe
```

Windows 把两个路径替换为实际 `.exe` 的绝对路径。`MediaReadTest` 和 `ForwardedHeadersTest` 启动随机端口的本机 HTTP 服务，需要允许本机连接。测试报告位于 `backend/app/target/surefire-reports/`，日志为 `backend/app/target/backend-test.log`。

普通测试覆盖业务、事务回滚、文件补偿、任务租约、清理及 HTTP 行为；外部媒体用例未启用时不能据此宣称 FFmpeg 转码已验收。

## 真实 MySQL 跨实例

```sh
docker compose -f deploy/compose.test.yaml up -d --wait
```

测试 Compose 使用 MySQL 8.0.46、独立项目名、测试账号和临时数据库目录。MySQL 只暴露本机 13306，Mailpit 为本机 1025/8025；不会与开发 Compose 的数据卷共用数据。

PowerShell 示例：

```powershell
$env:TEST_DB_URL = 'jdbc:mysql://127.0.0.1:13306/htw_test_concurrency?allowPublicKeyRetrieval=true&useSSL=false&serverTimezone=UTC'
$env:TEST_DB_USERNAME = 'htw_test'
$env:TEST_DB_PASSWORD = 'htw_test_password'
mvn -f backend/pom.xml -Pmysql-tests test
```

`*ConcurrencyIT` 不参加默认测试；只有启用 Maven profile 才运行。测试会创建两套独立 Spring 应用上下文及 HTTP 服务，连接同一测试库，并用并行调用检查跨实例行为。

测试会清理指定库的业务表，因此启动前检查地址必须为本机 `htw_test_*` 库、账号必须为 `htw_test`；启动后还检查实际数据库和实际账号。不要把生产数据复制到这些测试库中。支持已有本机 MySQL，只要为测试创建同样隔离的库与专用账号。

覆盖注册竞争、验证计数、刷新轮换、重置单次消费、幂等与回滚、版本冲突、点赞收藏唯一性、上传完成/取消、ASSET/PUBLISH 接管，以及绑定与清理竞争。H2 和 MySQL 的结果分别记录。

## 契约检查

```sh
mvn -f backend/pom.xml -Dtest=ApiContractTest -Dsurefire.failIfNoSpecifiedTests=false test
cd frontend
npm ci
npm run check:api
npm run check:backend
```

`ApiContractTest` 比较共享与后端 OpenAPI，真实调用 Controller，导出 `backend/app/target/contract-responses.json`。Node 脚本用 Ajv 2020 验证响应，并要求契约中每个 JSON operationId 都有成功样本；错误响应按契约的具体状态或 `default` 校验。ETag 同时与响应版本核对。

媒体 GET/HEAD、206/416、304、Cookie 和二进制 PUT 由 `MediaReadTest`、`UploadTest` 验证，文件字节不套 JSON data 包裹。OpenAPI 修改后同时更新后端资源副本，再运行 `npm run generate:api`；生成类型不能作为契约源修改。

## 真实浏览器

### 页面交互回归（隔离测试夹具）

```powershell
cd frontend
npm.cmd run typecheck:ui
npm.cmd run test:ui
```

这组测试在独立端口 15174 启动前端，每个用例使用独立浏览器上下文，不连接开发数据库、不发送真实邮件。`vite.ui.config.ts` 在 Vite 处理页面之前注入 `tests/mocks/main.ts`，由测试入口替换 API 和二进制上传传输；普通启动和生产构建都不会加载这些夹具。

默认使用本机 Chrome；首次运行可执行 `npx playwright install chrome`，或通过 `PLAYWRIGHT_CHANNEL` 选择已安装的浏览器通道。覆盖直接发布、失败重试、删除冲突、验证码倒计时、返回位置及媒体尺寸。模拟接口不证明后端业务或 Cookie 正确，完整流程仍由下面的真实接口联调验证。

### 作品墙与极简界面

`FeedTest` 通过真实 Mapper 和事务验证发布时间倒序、同时间 ID 排序、跨页不重复、截止时间边界、超过 2000 件仍可读取、删除跳过、会话过期和快照写入回滚。`tests/feed.test.ts` 验证固定原点的径向顺序、拖动方向独立、唯一映射、删除留空、刷新取消旧请求和位置持久化；`geometry.test.ts` 验证拼接间距与展开后的几何边界。

`tests/browser/wall.ui.ts` 检查最新作品居中、每件只展示一次、图片无主题滤镜、四向浏览、点击展开与详情返回、窗口缩放保持中心，以及新作品在主动刷新后进入。`community-pages.ui.ts`、`site.ui.ts` 和小游戏用例验证图标导航、登录退出、通知举报、备案链接及桌面/手机布局。备案用例同时检查 ICP、公安查询链接、图标成功解码、点击未被遮挡和手机宽度；小游戏页不额外添加备案区。页面使用白色背景、灰色分隔与红色强调，作品内容的原始颜色保留。

README 和小游戏说明中的截图来自这一隔离演示环境，不使用线上账号或真实用户内容；演示作品使用的素材保留来源说明。

### 真实接口联调

需要真实后端、普通前端、MySQL 和 Mailpit。`compose.test.yaml` 同时初始化 `htw_test_e2e`，与并发测试库分开。

在后端终端设置：

```powershell
$env:DB_URL = 'jdbc:mysql://127.0.0.1:13306/htw_test_e2e?allowPublicKeyRetrieval=true&useSSL=false&serverTimezone=UTC'
$env:DB_USERNAME = 'htw_test'
$env:DB_PASSWORD = 'htw_test_password'
$env:HTW_SECRET = 'local-e2e-only-secret-at-least-32-bytes'
$env:SECURE_COOKIES = 'false'
$env:PORT = '18080'
$env:FRONTEND_ORIGIN = 'http://127.0.0.1:15173'
$env:ALLOWED_ORIGINS = 'http://127.0.0.1:15173'
$env:PUBLIC_API_BASE_URL = 'http://127.0.0.1:15173/api/v1'
$env:MEDIA_ROOT = './runtime/e2e-media'
$env:TASK_POLL_MS = '100'
# SMTP 默认 127.0.0.1:1025；FFmpeg/FFprobe 必须在 PATH，或显式设置 FFMPEG/FFPROBE。
mvn -f backend/pom.xml package -DskipTests
New-Item -ItemType Directory -Path runtime -Force
Copy-Item backend/app/target/app.jar runtime/e2e-app.jar
java -jar runtime/e2e-app.jar
```

复制后再运行，避免 Windows 上运行中的 JAR 占用 Maven 的打包文件。

在前端终端设置：

```powershell
$env:API_PROXY_TARGET = 'http://127.0.0.1:18080'
cd frontend
npm run dev -- --host 127.0.0.1 --port 15173 --strictPort
```

另一个测试终端：

```powershell
$env:E2E_REAL_API = 'true'
$env:E2E_BASE_URL = 'http://127.0.0.1:15173'
$env:E2E_MAILPIT_URL = 'http://127.0.0.1:8025'
$env:PLAYWRIGHT_CHANNEL = 'chrome'
# FFMPEG 指向生成测试视频所用的可执行文件；默认查 PATH 中的 ffmpeg。
cd frontend
npm run typecheck:e2e
npx playwright install --with-deps chrome
npm run test:e2e
npm run check:e2e-contract
```

已有 Chrome 可跳过安装。测试明确限制本机地址；不启用 Mock 或拦截伪造接口响应。实际通过页面注册和验证码邮件登录，检查 Cookie 刷新、资料/头像/偏好、改密与邮件重置、退出、五种作品的草稿和发布、互动与删除、私有资源和匿名限制、六分钟视频和分段读取。

`check:e2e-contract` 合并本轮浏览器导出的响应与后端契约样本，因此应先生成后端样本。测试产物在 `frontend/test-results/` 和 `frontend/playwright-report/`。使用测试账号；响应与 trace 可能含测试凭证，不应当作公开演示数据发布。

重复大量注册可能触发真实限流。完整新一轮验收可先关闭测试服务并重新启动测试 Compose，得到新的临时库；该操作会丢弃测试数据，不对开发 Compose 执行。

```sh
docker compose -f deploy/compose.test.yaml down
docker compose -f deploy/compose.test.yaml up -d --wait
```

## 前端快速验证

```sh
cd frontend
npm test
npm run typecheck:e2e
npm run build
```

单元测试按需使用模拟响应，页面交互测试使用隔离夹具，端到端测试使用真实服务，三种结果分别记录。测试夹具集中在 `frontend/tests/mocks/`，媒体样本位于 `frontend/tests/fixtures/`；不再提供整站演示模式及演示数据升级。普通 `dev` 和 `build` 默认连接真实接口，`VITE_API_MODE` 已不再使用；`build:real` 是 `build` 的兼容别名。

## 持续集成

`.github/workflows/frontend.yml` 运行前端快速验证；`backend.yml` 运行普通回归、真实媒体、独立 MySQL 跨实例测试、契约和真实浏览器流程。Actions 已按官方发布固定到提交摘要，权限仅为读取仓库；测试账号属于每轮创建的临时数据库，不使用生产密钥。

自动检查在推送 `main` 或创建/更新目标为 `main` 的合并请求时运行；单独保存功能分支不会重复运行整套检查。需要单独验证分支时，可在 Actions 页面选择对应工作流的 Run workflow 手动运行。同一分支或合并请求的新版本会取消仍在进行的旧版本检查；最终以最新版本结果为准。

工作流配置也属于分支内容。后续从最新 main 创建的分支会使用上述规则；保留旧配置的历史分支若继续开发，应先同步 main，再推送变更。

Mockito 的测试 Java agent 已在 app 的 Surefire 配置中使用受 Spring Boot 管理的版本，无需在命令中填写本机 Maven 缓存的绝对路径。GitHub 上每次提交的验证结果以对应 Actions 运行为准；测试报告属于运行产物，不作为固定通过记录维护在 README 中。

## 管理功能验证

`AdminAccessTest` 覆盖角色实时核验、普通注册不能提权、管理员照常创作互动；`AdminUserTest` 覆盖查询分页、封禁与解封、撤销访问/刷新/媒体会话、管理员保护、原因校验及审计失败回滚。`AdminContentTest` 覆盖公开内容查询、作者入口与管理入口权限区分、If-Match、关联物理删除、私有草稿隔离及删除事务回滚。`AdminAuditTest` 覆盖记录权限、过滤、同时间分页和删除后记录保留。

`AdminMigrationTest` 从 V1 数据库升级至 V9，检查旧用户/会话和 V1 checksum 保持不变。`ApiContractTest` 调用契约中的 JSON 接口并导出真实响应，包含管理页面依赖的列表和变更结果。前端的 `tests/admin.test.ts` 与 `tests/browser/admin.ui.ts` 使用隔离夹具验证管理入口、身份徽标、确认弹窗、封禁解封、删除、记录筛选、移动布局和原因文本转义。

测试中的管理员通过夹具显式设置 role，不开放生产提权接口。测试凭据仅用于临时数据库；不连接开发者或服务器上的实际数据。

## 二级评论验证

`CommentReplyTest` 覆盖固定两层、匿名读取、创建权限、正文约束、独立游标、重复请求、共享限流、回复目标删除后的引用清空、整组删除和审计失败回滚。`CommentReplyMigrationTest` 从 V3 的平层评论升级到当前 V5，确认正文、旧迁移 checksum 和一级评论身份保持不变。

`CommentRepliesConcurrencyIT` 在两个独立后端实例和真实 MySQL 上竞争创建回复/删除一级评论，并验证自引用外键的置空、作品整组删除。随既有 `-Pmysql-tests` 流程运行，使用独立 htw_test_* 数据库。

前端 `tests/comment-replies.test.ts` 校验模拟接口的层级、幂等、分页及管理删除；`tests/browser/comment-replies.ui.ts` 覆盖桌面/手机两层展示、回复分页、收起展开、删除确认和引用清空。`e2e/comment-replies.e2e.ts` 使用真实注册、真实数据库和普通前端，验证回复后刷新与删除结果。测试中准备评论夹具前先等待登录恢复完成，避免页面启动阶段的身份竞争。

## 访问活跃度与网站标识

`SiteActivityTest` 使用真实 Mapper 验证 Cookie 属性、匿名读取、签名失效换新、日期加盐摘要、重复/并发去重、30 天零值补齐、北京时间零点边界及来源限制。固定 Clock 制造跨日，不等待真实午夜；`SiteActivityConcurrencyIT` 用两个后端实例共享同一 MySQL 数据库，检查同一 Cookie 只登记一条、不同浏览器独立计数。

前端 `tests/site-visits.test.ts` 覆盖并发共享请求、跨日重新上报、失败不阻塞且允许重试；client.test.ts 检查统计只携带访客 Cookie、不发送登录 Bearer。模拟接口随契约补齐两项统计操作；`tests/browser/site.ui.ts` 覆盖桌面/手机布局、刷新不重复计数、失败重试、源码入口、路由标签标题以及 SVG/PNG 图标加载和实际尺寸。

`tests/site-activity-refresh.test.ts` 使用真实查询缓存和可控的首个读取响应，复现“登记前发起的读取在登记后返回旧计数”；登记成功后先取消旧读取再刷新，测试确认旧响应不会覆盖新的统计。

`e2e/site.e2e.ts` 在真实后端验证 HttpOnly Cookie、刷新去重和 30 天展示，保存桌面/手机截图供布局检查。统计用独立测试数据，不写开发者的真实每日访问记录。PNG 兼容图标可由 `npm run generate:icons` 从 SVG 重新导出；生成工具不是普通构建的前置步骤。

## 搜索、举报与通知验收

SearchTest 校验公开可见性、字面包含匹配和过滤游标；ReportTest 校验本人权限、重复提交、删除/驳回/结案及审计失败回滚；NotificationTest 校验定向收件、匿名收藏、十分钟合并、已读权限及通知失败时来源业务回滚。原有迁移测试同时验证旧数据和旧版本校验和保留。

ReportConcurrencyIT 在两套后端上下文竞争提交和审核；NotificationConcurrencyIT 验证重复点赞只生成一次通知，以及全部已读与新评论并发后的结果。浏览器隔离夹具覆盖搜索筛选、举报处理、通知已读与手机布局；business.e2e.ts 通过真实账号、数据库和邮件串联搜索、举报及跨账号评论回复通知。

## Markdown 验收

`MarkdownTextTest` 验证标题、列表、表格、任务项、代码与链接的纯文本摘要、HTML 忽略及 Unicode 截断；`MarkdownWorkTest` 通过真实 Mapper 和事务验证创建、编辑、发布及匿名读取保留原文和缩进，卡片与详情摘要一致。原有草稿和编辑测试同步采用正文不裁剪的约定。

前端 `markdown.test.tsx` 验证格式渲染、危险链接及 HTML 过滤、代码转义、内嵌图片不加载和隔离 Mock 的摘要。`markdown.ui.ts` 串联编辑/预览切换、草稿刷新、发布详情和列表摘要，并检查媒体说明预览与手机端代码、表格布局。原有发布和卡片用例继续回归。测试使用隔离数据，不连接开发数据库。

## 单机小游戏验收

`snake.test.ts`、`tetris.test.ts` 以独立状态验证规则边界；不通过前端 Mock 替代游戏引擎。浏览器用例覆盖匿名入口、键盘输入、暂停/重开、失焦和规则展开暂停、手机按钮，以及本地最高分跨刷新恢复。游戏场地分别为 20×20 与 10×20 可见格，像素尺寸随屏幕适配。UI 测试仍采用隔离站点数据，单机游戏逻辑无需登录、WebSocket 或业务 API。

## 线上五子棋验收

GomokuRulesTest 覆盖四个方向、边缘、断点及超过五连；GomokuTest 通过真实 Mapper 与事务覆盖公开/邀请隔离、单账号活动棋局、满员与非成员拒绝、回合、版本、空位、UUID 重放、获胜、认输、到期清理及同时抢座/落子。GomokuSocketTest 使用随机本机端口和真实 JDK WebSocket 客户端，验证握手、事务提交后的更新通知、心跳、会话撤销、无效/过期票据与错误 Origin。GomokuConcurrencyIT 在专门的 MySQL 测试库中以两套后端实例竞争匹配、抢座和重复落子，沿用 mysql-tests profile，不连接开发数据库。

共享契约新增 8 个 JSON 操作，ApiContractTest 和有状态 Mock 契约测试均提供成功样本；生产入口仍只连接真实后端。gomoku.ui.ts 验证游戏入口、登录返回、房间码、刷新恢复、退出和 390px 布局；gomoku.e2e.ts 使用两个独立浏览器账号串联邀请、WebSocket 实时同步、离线恢复、五连胜负、公开匹配与认输，保存桌面和手机截图。

### v1.1.0 回归

FeaturedWorkTest 覆盖管理员设置/取消、角色撤回、版本冲突、作者越权输入、审计、筛选快照及跨条件游标；FeaturedMigrationTest 核对 V9 升级后旧正文、版本及历史校验和不变；FeedTest 继续验证稳定排序和扫描。Markdown 单元与浏览器测试覆盖 Mermaid 流程图/时序图、数学公式、脚注、高亮、错误恢复、配置与自定义样式拦截及手机滚动。精华浏览器用例验证管理设置、筛选与刷新恢复。

### v1.2.0 回归

PublishedWorkEditTest 覆盖作者权限（管理员不能代改）、三种不可编辑状态、If-Match、精华操作导致的冲突、Unicode 长度与 Markdown 原文、互动关系与所有媒体类型保持、失败事务回滚。published-edit.ui.ts 验证编辑入口、列表与作品墙同步、冲突保留、手机媒体说明和取消返回；published-edit.e2e.ts 以真实 MySQL 和两个页面复现版本冲突，核对后保存并验证匿名可读、发布时间及互动保持。ApiContractTest 与模拟契约测试覆盖新增接口。

### v1.2.1 媒体预占回归

MediaEngineTest.keepsReservedImageFileWhileWriting 在文件预占后建立硬链接见证，核对编码后仍是同一文件且 JPEG 可读。该测试在旧实现稳定失败，避免仅靠线程调度碰撞复现；concurrentSameId 和 existingOutput 继续校验同输出 ID 排他及已有文件保护。按 CI 的 htw.media-tests=true 配置运行真实 FFmpeg/FFprobe 回归。
