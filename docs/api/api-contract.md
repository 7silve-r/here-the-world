# Here the World：前后端共同接口约定

版本：`1.9.0`；整理日期：2026-12-11。此文档是前后端共同开发基线，包含 69 个 JSON 业务接口及 2 个媒体读取入口。媒体读取入口同时支持 GET 和 HEAD。具体实现进度以对应后端代码为准。

- [接口索引](./endpoint-index.md)：按模块列出方法、路径、身份、请求体、响应类型。
- [OpenAPI 3.1.1](./openapi.json)：字段、必填项、枚举、路径和状态码的机器可读契约。

结构字段以 OpenAPI 为准；本文补充跨字段校验、状态机、权限、分页和交互语义。发现冲突应先更新共同契约，再修改实现，不能由任一端自行增加另一套字段。

## 1. v1 范围和工程边界

平台支持图片、文字、视频、音频文件、音乐链接作品；一个作品占据一个空间槽位。访客可浏览公开作品和评论；已验证邮箱并登录的用户可发布、评论、点赞和收藏。

后端采用 Java / Spring Boot / MyBatis / MySQL，位于 `backend/`；前端采用 React / TypeScript / Vite，位于 `frontend/`。本文描述当前实现的接口与约束。共同契约变更需同步更新本目录的 OpenAPI、接口约定和接口索引。

`docs/api/openapi.json` 是共享契约源文件。前端据此生成接口类型并校验 Mock；后端打包使用 `backend/business/src/main/resources/openapi.json` 副本，两份 JSON 内容必须保持一致。可在 `frontend/` 执行 `npm run check:api` 检查生成类型是否同步。

当前已包含公开作品搜索、举报处理及站内通知；暂不包含关注、私信、推荐算法、无限层级评论、邮箱更换及用户注销。未实现的扩展不应自行加入当前接口依赖。账号设置包含资料、展示偏好和修改密码；邮箱在设置中只读。

新账号默认设置为 `theme=SYSTEM`、`motion=SYSTEM`、`autoPlayMedia=true`。motion=SYSTEM 跟随系统减少动态效果偏好，REDUCED 强制降低；autoPlayMedia=true 也不保证浏览器允许有声自动播放。

## 2. HTTP 和数据约定

| 项目 | 约定 |
| --- | --- |
| API 基础路径 | `/api/v1`，文档中的资源路径均在其下 |
| 开发环境 | 前端代理 `/api` 到本机后端；浏览器始终访问相对路径，避免跨站 Cookie 差异 |
| 请求与响应 | UTF-8；JSON 请求使用 `Content-Type: application/json` |
| ID | 不透明字符串，包括用户、作品、文件、评论、上传和会话 ID；不得转为 JS number |
| 时间 | RFC 3339 UTC，例如 `2026-10-21T03:00:00Z`；前端按本地时区展示 |
| 枚举 | 大写英文，如 `PUBLISHED`、`MUSIC_LINK` |
| JSON 字段 | camelCase；未知请求字段返回 422，不静默丢弃 |
| null | 响应中契约标为可空的字段显式返回 null；空集合返回 `[]` |
| PATCH | 缺席字段不变；显式 null 仅允许契约支持的字段，如 avatarAssetId |
| PUT 草稿 | 完整提交 WorkInput，不是部分更新 |
| 文本 | 作品 body 为 Markdown 原文，保留首尾空白与缩进；标题、评论等仍按普通文本处理并裁去首尾空白；拒绝必填字段纯空白，密码不裁剪；前端不执行正文 HTML |
| 字符长度 | 按 Unicode code point 计，前端可用 `Array.from(value).length`；后端使用相同规则 |
| 缓存 | 鉴权、私有资料及含 viewer 状态的响应使用 `Cache-Control: private, no-store` |
| 请求追踪 | 响应头 `X-Request-Id` 与 JSON requestId 一致 |

成功响应包括 DELETE，均保留 JSON，不使用 204：

```json
{
  "data": { "success": true },
  "requestId": "req_demo_01"
}
```

失败响应直接返回错误对象，不包裹 data；HTTP 状态必须与错误匹配：

```json
{
  "code": "VALIDATION_FAILED",
  "message": "作品标题不能为空",
  "requestId": "req_demo_02",
  "details": [
    { "field": "title", "reason": "REQUIRED", "message": "请输入作品标题" }
  ]
}
```

无字段错误时 details 返回 `[]`。前端依赖 code 和 details 做判断，不用中文 message 匹配业务分支。

## 3. 身份、Cookie 和邮箱流程

### 3.1 会话

access token 是 JWT，通过 `Authorization: Bearer <token>` 传输，前端只保存在内存。默认有效期 15 分钟，实际以响应 `expiresIn`（秒）为准。

refresh token 使用服务端可撤销的随机凭证，存入 `htw_refresh` Cookie：生产环境 `HttpOnly; Secure; SameSite=Lax; Path=/api/v1/auth`，不设置 Domain，最长有效期 30 天。每次刷新轮换，由后端维护会话记录和失效状态。本机开发允许通过明确的 development 配置关闭 Secure，生产必须开启；优先经 HTTPS 或同源反向代理部署。

前端不读取 refresh token、不尝试读取 Set-Cookie，也不把 JWT、密码、验证码和重置凭证写入 localStorage、持久化状态或日志。刷新页面后通过 refresh 恢复会话。

私有媒体使用 `htw_media` Cookie，属性为 HttpOnly、SameSite=Lax、Path=/api/v1/media/private/，生产环境启用 Secure。登录和刷新会话成功时设置该 Cookie，退出或成功修改密码时清除。Cookie 携带用途为 media-read 的签名凭证，绑定 userId、sessionId，其到期时间与现有会话剩余有效期一致。每次私有媒体 GET/HEAD 请求检查凭证、会话是否撤销或过期，以及资源所有权。业务 API 使用 Bearer 身份，媒体 Cookie 的识别范围限定在私有媒体读取入口。

公开 GET 可以不带 token；若客户端主动带了过期或无效 token，返回 401，不能静默当访客。没有 token 时公开响应 viewer 的三个布尔值均为 false。其他用户的公开资料不得含邮箱。

### 3.2 CSRF

首次启动执行 `GET /auth/csrf`，带 `credentials: include`。后端设置 `htw_csrf_context` HttpOnly、SameSite=Lax、Path=/api/v1/auth 的上下文 Cookie，并在 data 返回短期 csrfToken 和 expiresAt；生产 Cookie 同样 Secure。

所有 `/auth/*` POST 均带 Cookie 和 `X-CSRF-Token`，包括注册、登录、刷新、退出、验证码及密码操作。令牌必须与 Cookie 上下文匹配，服务端同时校验浏览器 Origin；不能只检查请求头存在。CSRF 上下文独立于 access token，不因 refresh token 每次轮换而失效。具体安全存储方案由后端实现。

`change-password` 还必须携带 Bearer。其余使用 Bearer 的业务写接口不依赖 Cookie 身份。业务 API 不接受 refresh token 作为 Authorization。

### 3.3 邮箱注册

```text
GET /auth/csrf
POST /auth/register { email, password, username, displayName }
  -> 202，待验证账号，后台任务发送验证码
POST /auth/verify-email { email, code }
  -> 200，邮箱验证成功
POST /auth/login { email, password }
  -> 200，access token + Me；响应设置 refresh Cookie
```

邮箱按 trim 后小写值匹配和唯一约束。username 为 3–24 位小写字母、数字或下划线；v1 不可修改；昵称 displayName 可修改。密码为 10–128 个 code point。

验证码 6 位数字、默认 10 分钟有效，重发间隔至少 60 秒，并按账号及来源限制尝试次数；重发后旧验证码作废。验证只激活账号，不自动登录。已验证同邮箱的 verify 请求可幂等成功；错误、过期和尝试次数超限分别返回明确 code。

register 对已注册邮箱返回 409 EMAIL_TAKEN，提示“邮箱已注册，请登录、继续验证或找回密码”。用户名冲突时返回 409 USERNAME_TAKEN。前端在注册页展示错误并提供继续验证入口，成功受理新账号注册后进入邮箱验证页。验证码冷却时间按邮箱保存到当前标签页，跳转、刷新和返回验证页后继续按截止时间计算。

resend-verification 和 forgot-password 对已存在或不存在的邮箱返回相同 202 形状，避免邮箱枚举。202 只表示请求被接受，不表示邮件已经投递。SMTP 不可用且请求无法可靠排队时返回 503。

forgot-password 仅为已验证账号创建重置凭证和邮件任务；未验证账号应先通过 resend-verification 和 verify-email 完成验证。前端找回密码页始终提供验证入口，不根据 202 响应猜测账号是否存在或是否已验证。

### 3.4 刷新、退出与重置密码

遇到 401 ACCESS_TOKEN_EXPIRED 时，前端对所有并发请求复用一次 refresh，再各自最多重试一次；刷新失败则清理内存会话并进入登录流程。刷新不得递归触发刷新。不同标签页也要用浏览器锁或消息协调刷新，避免轮换竞争。

退出撤销当前会话并清除 refresh Cookie；没有 refresh Cookie 时 logout 仍成功，但 CSRF 上下文必须有效。后端以 JWT 中的会话标识验证会话是否仍可用，使退出、改密和重置后的旧 access token 也失效。

忘记密码：forgot-password 发送单次限时重置凭证，默认 30 分钟。邮件链接采用前端 `/reset-password#token=...`；前端提取后立即从地址栏移除 fragment，POST reset-password 提交 token 与 newPassword。成功后撤销所有会话并回到登录，不直接签发新 token。

修改密码提交 currentPassword 与 newPassword，成功后同样撤销所有会话并清除 Cookie。CSRF_INVALID 可重新获取一次 CSRF；明确拒绝的请求可以再发一次，网络超时的非幂等请求不能盲目重放。

## 4. 核心资源字段

完整字段和必填项见 OpenAPI；以下说明资源关系。

| 资源 | 核心字段 | 说明 |
| --- | --- | --- |
| PublicUser | id、username、displayName、bio、avatarUrl、publishedWorkCount、createdAt、role | 公开用户信息 |
| Me | PublicUser 全部字段、email、emailVerified | 仅自己可见，成功会话 emailVerified 恒为 true |
| WorkCard | id、kind、status、version、title、excerpt、author、cover、stats、viewer、createdAt、publishedAt | 首页和列表的轻量卡片，不直接携带视频/音频文件 |
| WorkDetail | WorkCard 全部字段、body、assets、coverAsset、musicLink、updatedAt、failureCode | 详情与作者草稿使用；assets 按 mediaAssetIds 提交顺序返回，封面单独在 coverAsset |
| WorkStats | likeCount、bookmarkCount、commentCount | 非负整数 |
| ViewerState | liked、bookmarked、isOwner | 当前访问者的状态；不要根据计数猜测 |
| Asset | id、purpose、mediaType、status、mimeType、sizeBytes、url、thumbnailUrl、尺寸/时长、failureCode | READY 前 url/thumbnailUrl 允许为 null；不可播放资源不伪造 URL |
| MusicLink | id、provider、sourceUrl、title、artist、coverUrl、metadataStatus、playback | 原始链接和可用播放模式 |
| Comment | id、workId、author、body、canDelete、createdAt | 平层评论，无 parentId |

`cover` 是适合卡片显示的轻量图像信息，含 url、width、height、blurHash；允许无封面。作品 `excerpt` 由后端解析 Markdown 后生成纯文本，移除格式标记和链接目标、折叠空白，最大 280 个 code point；`body` 返回原文。布局跨度、世界坐标、当前矩阵块、hover 状态均由前端决定，API 不保存这些瞬时视觉信息。

## 5. 作品草稿和发布

### 5.1 输入与类型规则

创建草稿和完整保存草稿都使用：

```json
{
  "kind": "IMAGE",
  "title": "城市的另一面",
  "body": "雨停后的街道。",
  "mediaAssetIds": ["asset_photo_01", "asset_photo_02"],
  "coverAssetId": null,
  "musicLinkId": null
}
```

| kind | 发布所需媒体 | body | 封面 |
| --- | --- | --- | --- |
| TEXT | mediaAssetIds 必须为空，musicLinkId 为 null | 去首尾空白后至少 1 字 | 可选 WORK_COVER 图片；否则文字卡 |
| IMAGE | 1–9 个 WORK_MEDIA / IMAGE | 可为空 | 自定义 WORK_COVER，或第一张图片 |
| VIDEO | 恰好 1 个 WORK_MEDIA / VIDEO | 可为空 | 自定义 WORK_COVER，或服务端生成视频缩略图 |
| AUDIO | 恰好 1 个 WORK_MEDIA / AUDIO | 可为空 | 自定义 WORK_COVER，或主题占位图 |
| MUSIC_LINK | mediaAssetIds 为空，musicLinkId 必填 | 可为空 | 自定义 WORK_COVER，或已解析音乐封面；都没有则占位 |

所有类型 title 必填，最多 120 字，body 最多 20000 字。非 MUSIC_LINK 的 musicLinkId 必须为 null。封面和头像必须是图片。kind 创建后不可改变。

所有作品的 `body` 统一作为 Markdown 原文保存和返回，既有作品也采用相同展示方式，不新增正文格式字段或数据库迁移。支持常用 CommonMark 语法、表格、双波浪线删除线、任务列表、脚注、代码高亮、KaTeX 公式与 Mermaid 图表。格式符号计入长度；保存和编辑不裁去正文空白，发布文字作品时仍拒绝纯空白正文。搜索继续对存储原文做字面包含匹配。

前端编辑预览与详情共用渲染组件，忽略原始 HTML，不执行脚本；链接允许 HTTP、HTTPS、mailto、站内根路径和锚点，外部链接新窗口打开并设置 noopener/noreferrer，脚注在当前页跳转。不加载正文内嵌图片，不接入截图粘贴上传，图片语法仅保留说明文字；原有资产上传及权限流程继续使用。指定语言的代码块提供高亮，未知语言仍显示原文。评论、个人简介、举报原因等字段保持普通文本。

Mermaid 使用 mermaid 或 flowchart 围栏，内容均采用 Mermaid 语法；按需加载并串行渲染，限制 20000 字符和 300 条边，不接收图表配置指令、HTML 或外部图片。SVG 经清洗后在禁止脚本和网络请求的 sandbox iframe 中显示，错误时回退源码。数学公式采用 KaTeX，trust=false 并限制展开次数；以依赖覆盖统一使用已修补的 KaTeX，避免渲染插件带入旧版本。

作品详情、作品卡片和举报目标中的作品摘要由相同的后端解析逻辑生成，先去除格式再按 Unicode code point 截断。举报目标中的评论摘要仍按普通文本截断。前端隔离 Mock 遵循相同原文与摘要约定。

草稿允许缺少主媒体或暂未完成处理，但媒体引用必须属于本人、purpose 和类型正确，不能引用他人的私有 Asset 或 MusicLink。发布时执行完整数量和内容校验。作品不支持同时混入图片、视频、音频多种主媒体。

### 5.2 状态机

```text
POST /works -> DRAFT
DRAFT --publish，全资源 READY--> PUBLISHED
DRAFT --publish，有资源待处理--> PROCESSING
PROCESSING --后台全部完成--> PUBLISHED
PROCESSING --后台处理失败--> FAILED
FAILED --PUT 保存修正--> DRAFT
PUBLISHED --PUT content 修订标题/正文--> PUBLISHED
作者 DELETE -> 物理删除作品及评论、点赞、收藏、媒体关联，退出公开列表
```

原 PUT /works/{workId} 仍只保存 DRAFT/FAILED 草稿，PROCESSING/PUBLISHED 调用返回 WORK_NOT_EDITABLE。已发布内容使用独立 PUT /works/{workId}/content。无效或已经 FAILED 的资源不能直接进入发布处理，返回 ASSET_NOT_READY 或具体校验错误；修正或更换资源后重试。

publish 的 200 表示已经 PUBLISHED；202 表示已经进入 PROCESSING，前端轮询详情到 PUBLISHED/FAILED。只有 PUBLISHED 出现在公开作品流、个人公开作品、点赞收藏和评论接口中。作者可读所有未删除状态；其他人访问非公开内容统一 404。

作品的 failureCode 为 MEDIA_PROCESSING_FAILED 时表示关联媒体处理失败；为 PUBLISH_FAILED 时表示发布任务因异常耗尽重试。失败收尾遇到暂时数据库故障时，恢复后继续收尾；旧发布任务不能覆盖新一轮发布或已经成功发布的结果。前端沿用现有 FAILED 展示与重新保存流程。

### 5.3 版本控制

GET 详情及创建、保存、发布响应包含 `version`，并返回 `ETag: "v3"` 形式的头。保存、发布和删除要求 `If-Match: "v3"`；缺失返回 428 PRECONDITION_REQUIRED，过期返回 412 VERSION_CONFLICT。后端更新、删除均包含旧版本条件，后台状态变化也增加版本。删除成功只返回 Ack，不返回资源 ETag。

前端可直接使用当前 version 构造 If-Match。412 时重新拉取并提示冲突，不直接覆盖。重复 publish 在版本匹配且状态已是 PROCESSING/PUBLISHED 时返回当前状态，不重复安排任务。作品删除先校验作者与版本，在同一事务删除关联数据及主体，不保留 tombstone；重复删除或删除不存在的作品返回 404 WORK_NOT_FOUND。已释放的媒体仅在没有其他引用时由维护任务回收，不能随作品直接删除共享文件。

作品 WorkCard/WorkDetail 的 `featured` 为必填布尔值，旧作品默认 false。普通作品输入不接受该字段。

`PUT /admin/works/{workId}/featured` 接收 `{featured:boolean,reason:string}`，要求当前 ADMIN、已发布作品与 If-Match。返回 WorkDetail 和新 ETag；状态改变增加版本并记录 WORK_FEATURED/WORK_UNFEATURED，同状态请求不增加版本或重复记录。首页 `featured=true` 的快照仅收录精华；翻页跳过已取消精华的记录，新设置的精华刷新后纳入。游标不可跨筛选复用。

已发布内容更新：

- `PUT /works/{workId}/content` 接收 WorkContentInput：`{title:string,body:string}`，两项必填，拒绝媒体、类型、状态和精华等额外字段。标题按 Unicode code point 限制 1–120 字且去除首尾空白，正文上限 20000 字并保留 Markdown 原文；文字正文不可为空白，其他类型的说明可为空。
- 仅作者可修改 PUBLISHED 作品；非作者（包括管理员）统一 404 WORK_NOT_FOUND，DRAFT/FAILED/PROCESSING 返回 409 WORK_NOT_EDITABLE。
- 要求 If-Match；缺失 428、格式错误 400、旧版本 412。作品锁和事务内核对版本；SQL 只更新 title/body/version/updated_at，同时约束旧版本及 PUBLISHED 状态。返回 WorkDetail 和新 ETag。
- publishedAt、createdAt、featured、媒体引用与顺序、封面、音乐链接及互动关系保留，不再次入发布任务队列。前端冲突时保留输入，主动选择最新版本后再保存；保存更新详情、作品墙、列表和搜索缓存。

## 6. 作品流和其他分页

### 6.1 分页结构

```json
{
  "data": {
    "items": [],
    "nextCursor": "opaque_server_cursor",
    "hasMore": true,
    "feedSession": {
      "id": "feed_demo_01",
      "expiresAt": "2026-10-21T03:30:00Z"
    }
  },
  "requestId": "req_demo_03"
}
```

只有 FeedPage 带 feedSession；WorkPage 和 CommentPage 只有 items、nextCursor、hasMore。首次请求不传 cursor；limit 默认 24，范围 1–50。不再提供 page/offset 参数。

hasMore=false 时 nextCursor 必须为 null；true 时必须为非空游标。游标为空的首请求与末页 null 不可混用。每页可能因内容删除而不足 limit；前端按 hasMore 判断，不以 items.length 判断。即使返回空 items，只要 hasMore=true，下一个游标也必须前进。

### 6.2 按时间排序的快照

`GET /feed?limit=24&featured=false` 创建“本次已发布作品截止时间”快照，30 分钟有效；作品按 publishedAt 降序、id 降序保存位置，不进行随机抽样，也不设置 2000 件的抽样上限。后续游标关联会话、位置和过滤条件，并由后端防篡改。前端从固定画面原点由内向外安排作品，每个作品 ID 只有一个位置；加载结束后留白，不循环复制。

同一会话顺序稳定，跨页不重复；新发布作品等用户主动刷新后进入。删除或不可见作品跳过；正文和互动计数可更新，不保证整段快照的数据完全冻结。

v1 只有公开内容，游标不绑定登录身份；登录前后可继续同一浏览会话，viewer 按每次请求身份计算。游标绑定路径、过滤条件及分页位置，不可移用于别的列表。过期返回 410 FEED_SESSION_EXPIRED；前端保留已显示墙面并提示刷新，不在用户拖动中突然重排。

### 6.3 二维空间与一维作品序列

后端只提供有稳定时间顺序的作品序列，不接收 x/y/block 参数。前端根据发布时间排名，为作品分配到固定原点距离由近到远的槽位；拖动方向和槽位发现顺序不影响映射。缺内容时加载下一页，不能因裁剪变化重新分配已显示作品。

进入方向尚无内容时请求更多作品。数据耗尽后留白并显示已全部展示，仍可拖动空间或回到中心；不再填入装饰槽位，也不循环复制已有作品。视口尺寸变化时保持同一个空间中心，进入详情后返回保留相机位置。

个人公开作品按 publishedAt、id 降序；我的作品按 createdAt、id 降序；收藏按收藏时间、关系 ID 降序；评论按 createdAt、id 升序。相同过滤条件下使用稳定游标；改变 status 等条件必须重开分页。

## 7. 文件上传和媒体处理

### 7.1 统一上传协议

```text
POST /uploads { purpose, fileName, contentType, sizeBytes }
  + Idempotency-Key
  -> uploadId、assetId、uploadUrl、method=PUT、headers、expiresAt、maxBytes

PUT uploadUrl
  -> 按 headers 原样发送二进制 File，浏览器上传进度
  -> 不带业务 Authorization，不发业务 Cookie，不用 FormData

POST /uploads/{uploadId}/complete { sizeBytes }
  -> 202 + Asset

GET /assets/{assetId}
  -> 轮询至 READY / FAILED
```

uploadUrl 由后端动态返回，可以是对象存储签名地址，也可以是本地存储适配器的签名二进制接收地址；它是上传协议的一部分，不另加前端猜测的上传路径。前端以返回的 headers 和 method 为准。该 URL 是短期上传凭证，默认 15 分钟有效，不应写日志或持久化。

传输成功后必须调用 complete；后端校验实际对象存在、大小、真实类型及上传归属，再将媒体处理可靠入队。前端传来的 sizeBytes 只是声明，不能当作可信存储检查。重复 complete 返回当前 Asset，不重复转码。

Asset 状态：CREATED → UPLOADED → PROCESSING → READY / FAILED；有些图片可较快直接 READY。未完成上传可以 cancel；完成后 cancel 返回 409 UPLOAD_ALREADY_COMPLETED。过期与长期未绑定作品的孤立资源由后台清理，前端不需要资产删除接口。已绑定资源不能被清理任务误删。

维护任务分批处理：过期的未完成上传记为 EXPIRED；创建超过 24 小时且没有有效上传、头像或任何状态作品引用的非 PROCESSING 资产可回收文件。文件全部删除成功后才清空存储 key 并登记 cleanedAt；失败保留定位信息并重试。终态上传按 finishedAt、已回收资产按 cleanedAt 计算保留期，默认均为 7 天；先删除上传记录，再删除无引用的资产记录。验证码与重置凭证过期后保留 1 天、会话过期后保留 7 天，已被清除的凭证按不存在处理。

GET Asset 对未公开资源只允许拥有者。公开作品的 READY 媒体及已设置的公开头像可以被访客读取。失败时返回 failureCode，除 CREATED 外可记录实际 sizeBytes/MIME。

媒体 URL 由后端返回，允许同域相对 URI。公开媒体使用 `/api/v1/media/public/assets/{assetId}/{variant}`，私有媒体使用 `/api/v1/media/private/assets/{assetId}/{variant}`，variant 为 file 或 thumbnail。相同资源在公开性和文件版本保持稳定时使用相同 URL。私有资源由资源所有者通过有效媒体 Cookie 或 Bearer 身份读取。公开读取检查当前公开引用。两种入口支持 HEAD 和 Range 分段读取。上传继续使用有时限的上传票据。

公开媒体响应使用 `Cache-Control: public, max-age=60, must-revalidate`，私有媒体使用 `private, no-store`。作品删除后，后端收到旧公开地址的请求会重新检查公开引用，浏览器已经取得的公开响应可在剩余 60 秒新鲜期内复用。业务 JSON 响应继续按其隐私规则设置缓存。

媒体 Cookie 在现有会话到期前支持持续读取。私有媒体读取失败时，前端可以复用已有刷新会话流程更新 Cookie，重新获取资源状态后重试一次，并保存播放进度、暂停状态与播放设置。稳定地址重试时允许复用同一 URL。HttpOnly Cookie 的实际携带和撤销通过真实后端联调验证，Mock 模拟业务状态与响应。

### 7.2 初始限制

以下为 v1 初始值，后端可通过 capabilities 调整；前端表单读 capabilities，服务端独立执行限制。

| purpose / 类型 | MIME | 单文件上限 |
| --- | --- | --- |
| WORK_MEDIA / IMAGE | image/jpeg、image/png、image/webp、image/gif | 20 MiB |
| WORK_MEDIA / VIDEO | video/mp4、video/webm | 500 MiB |
| WORK_MEDIA / AUDIO | audio/mpeg、audio/mp4、audio/wav、audio/x-wav、audio/ogg、audio/flac | 100 MiB |
| WORK_COVER / IMAGE | image/jpeg、image/png、image/webp | 10 MiB |
| AVATAR / IMAGE | image/jpeg、image/png、image/webp | 5 MiB |

1 MiB = 1048576 bytes。前端检查文件扩展名与浏览器 MIME 仅用于提示，后端按真实内容判定；浏览器无法直接播放的已接受视频/音频需后端转成可播放资源，转码失败明确 FAILED。v1 使用单文件直传，不承诺断点续传和分片。

轮询建议 1s 起步、逐渐退避到 5s；页面隐藏暂停，卸载取消。连续等待两分钟后显示“仍在处理”并允许稍后返回，不将超时自动当作失败。

## 8. 音乐分享链接

POST /music-links/resolve 的 input 可为 HTTPS 地址或带一条 HTTPS 地址的分享文案。后端提取、规范化链接，返回 MusicLink ID，发布作品时传 musicLinkId。

解析只执行本地地址校验与存储，不访问分享页、跟随短链跳转或抓取音频。完整 URL 优先保留；分享文案支持常见引号、紧邻 URL 的成对括号及句末标点。HTTP 等非 HTTPS 地址、带 userinfo 的地址和包含多条链接的文案返回 400 MUSIC_LINK_INVALID。域名按 IDN 转为 ASCII 并小写，移除域名末尾的根标签点及默认 443 端口，规范化路径的点段；查询参数和片段保留，Unicode 内容编码为 ASCII URI。input 和规范化后的 sourceUrl 均不得超过 4096 字符，输入超限按共享校验返回 422，规范化后超限返回 400 MUSIC_LINK_INVALID。

MusicLink.provider 初始枚举为 NETEASE、QQ、KUGOU、SPOTIFY、APPLE_MUSIC、OTHER。provider 只表示来源，不保证元数据解析或嵌入能力。支持的实际嵌入来源由 capabilities.musicEmbedProviders 返回，默认可为空。

playback.mode=EXTERNAL 时 embedUrl=null，前端展示原平台打开按钮；EMBED 时只加载后端返回且允许的官方嵌入 URL。不能将任意音乐分享页地址填入 audio.src，不承诺解析原始音频文件。元数据不可获取时返回 PARTIAL 和可空字段，作品仍可发布。

后端仅对允许的官方地址拉取元数据，校验跳转与最终目标；未知 HTTPS 地址按 EXTERNAL 处理，不进行任意网页抓取。前端不执行分享文案中的 HTML 或脚本。解析结果属于当前用户，其他用户不能拿未发布的 musicLinkId 直接创建作品。

## 9. 社交互动与并发语义

| 操作 | 方法 | 重复请求 |
| --- | --- | --- |
| 点赞 | PUT /works/{id}/like | 保证已点赞，不重复增加计数 |
| 取消点赞 | DELETE /works/{id}/like | 保证未点赞，不重复减少计数 |
| 收藏 | PUT /works/{id}/bookmark | 保证已收藏 |
| 取消收藏 | DELETE /works/{id}/bookmark | 保证未收藏 |

响应 InteractionState 返回该用户 liked、bookmarked 以及两个最新计数。后端对 `(userId, workId)` 唯一约束，关系与计数在同一事务内变更，不能“先查再插”作为唯一防重措施。

前端允许乐观更新，但同一作品同一动作应串行化或合并到最后意图，防止先点赞后取消的响应乱序覆盖；失败要回滚。列表与详情共享同一作品缓存，成功后同步状态。响应计数是该次操作时的快照，后续其他用户操作导致变化属于正常情况。

一级评论和回复各最多 2000 个 Unicode code point，固定两层展示。创建评论或回复使用 Idempotency-Key；只有评论作者或作品作者可删除，后端校验权限并给前端 canDelete。评论采用物理删除，不保留正文或软删除行；重复删除返回 404 COMMENT_NOT_FOUND，计数从剩余关系计算。作品不可见时相关互动统一 404 或 WORK_NOT_PUBLISHED（作者操作未发布作品时）。

## 10. 幂等、限流与错误码

创建草稿、申请上传、创建评论及回复要求 `Idempotency-Key: <UUID>`。同一用户、方法、资源路径、key 的记录保留 24 小时；同请求体重试返回原业务结果，不重复创建；请求体不同返回 IDEMPOTENCY_CONFLICT。处理中返回 409 REQUEST_IN_PROGRESS，带 Retry-After。校验失败不消耗幂等 key；其他失败是否重试按具体 code。

创建上传返回的旧凭证若已过期，需要新 key 申请新上传，不用旧 key 期待获得另一套凭证。修改后重新提交是一项新意图，使用新 key。后端超时前是否成功未知时保留原 key 重试。

| HTTP | code 示例 | 前端处理 |
| --- | --- | --- |
| 400 | BAD_REQUEST、INVALID_CURSOR、MUSIC_LINK_INVALID | 参数或游标有问题，给出具体提示 |
| 401 | AUTH_REQUIRED、ACCESS_TOKEN_EXPIRED、TOKEN_INVALID、SESSION_REVOKED、REFRESH_INVALID、INVALID_CREDENTIALS | 只有 ACCESS_TOKEN_EXPIRED 自动刷新；无效/撤销会话清理登录态；登录凭证错误就地提示 |
| 403 | EMAIL_NOT_VERIFIED、ACCOUNT_BANNED、FORBIDDEN、CSRF_INVALID | 引导验证、无权限或重新获取 CSRF |
| 404 | WORK_NOT_FOUND、USER_NOT_FOUND、ASSET_NOT_FOUND、COMMENT_NOT_FOUND、UPLOAD_NOT_FOUND | 显示不可用，不泄露私有内容存在性 |
| 409 | EMAIL_TAKEN、USERNAME_TAKEN、ADMIN_PROTECTED、IDEMPOTENCY_CONFLICT、REQUEST_IN_PROGRESS、WORK_NOT_EDITABLE、WORK_NOT_PUBLISHED、WORK_KIND_IMMUTABLE、UPLOAD_ALREADY_COMPLETED | 展示冲突；REQUEST_IN_PROGRESS 可按 Retry-After 重试 |
| 410 | FEED_SESSION_EXPIRED、UPLOAD_EXPIRED、VERIFICATION_CODE_EXPIRED、RESET_TOKEN_EXPIRED | 提示刷新作品流、重新上传或重发凭证 |
| 412 | VERSION_CONFLICT | 拉取新版本，提示用户处理 |
| 413 | FILE_TOO_LARGE | 提示大小限制 |
| 415 | UNSUPPORTED_MEDIA_TYPE | 提示格式限制 |
| 422 | VALIDATION_FAILED、ASSET_NOT_READY、ASSET_TYPE_MISMATCH、ASSET_OWNERSHIP_INVALID、VERIFICATION_CODE_INVALID、RESET_TOKEN_INVALID | 就地表单提示或等待/更换资产 |
| 428 | PRECONDITION_REQUIRED | 客户端缺 If-Match，应修复调用 |
| 429 | RATE_LIMITED、VERIFICATION_ATTEMPTS_EXCEEDED | 读取 Retry-After 秒数并倒计时 |
| 500 | INTERNAL_ERROR | 通用错误，保留 requestId 供排查 |
| 503 | SERVICE_UNAVAILABLE、MAIL_SERVICE_UNAVAILABLE | 可重试提示，尊重 Retry-After |

上述 code 是公共集合，不是穷举每个接口的唯一状态。details.reason 采用 REQUIRED、TOO_LONG、INVALID_FORMAT、NOT_ALLOWED、OUT_OF_RANGE 等稳定英文值。浏览器与网络层错误由 API 客户端转成独立 NETWORK_ERROR，不伪造成服务端 code。

## 11. 前后端联调顺序与验收

1. capabilities、统一响应、异常和 CSRF。
2. 注册、验证、登录、续期、资料、设置。
3. WorkCard、作品流分页、作品详情，以及首页槽位映射。
4. 上传票据、二进制传输、complete、资产轮询、草稿、发布。
5. 点赞收藏、评论、个人作品和收藏列表。
6. 过期、重试、权限、并发点击、版本冲突、上传失败及跨页去重。

前端 Mock 与真实后端必须使用同一路径、方法、输入、枚举、状态和响应封装。Mock 至少模拟一次验证未完成、401 刷新、媒体 PROCESSING→READY、作品 PROCESSING→PUBLISHED、412 冲突、429、末页和作品流会话过期。不能只返回永远成功的静态数组。

后端发布前必须用事务、唯一约束、条件更新和可靠任务派发保证协议语义；邮件/媒体任务允许重试，但结果不得重复生效。后台发布任务需要检查作品未删除及版本/发布任务身份，防止删除后又被异步任务重新发布。推荐算法、对象存储品牌和队列实现可替换，但不应改变上述 HTTP 契约。

## 12. 协议依据

本项目的具体字段和生命周期是产品设计决定，不是标准自动规定。机器描述使用 [OpenAPI 3.1.1](https://spec.openapis.org/oas/v3.1.1.html)；JWT 格式参考 [RFC 7519](https://www.rfc-editor.org/rfc/rfc7519.html)；浏览器 Cookie 属性参考 [MDN Set-Cookie](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)。

## 13. 管理员与内容管理

- 普通注册固定创建 `role=USER`、`status=ACTIVE`。`PublicUser` 和 `Me` 返回 `role=USER|ADMIN`；公开资料不返回邮箱、封禁状态或密码。前端根据真实角色在昵称右侧显示红色星星徽标，悬停提示“管理员专属”；身份徽标仅用于展示，权限由后端检查。
- `/admin/**` 要求有效 Bearer 会话和数据库中的当前 ADMIN 角色。每次请求重新读取账号状态和角色；JWT 不携带管理员授权。管理员仍可使用全部普通账号接口，普通作品/评论接口的作者权限不因角色而扩大。
- `GET /admin/users` 支持 q（用户名、昵称、邮箱包含匹配或精确 ID）、role、status；仅管理员能读取管理列表中的邮箱。用户、作品、评论及记录列表都使用默认 24、最大 50 的游标分页，游标绑定路由及全部过滤条件。
- `PATCH /admin/users/{userId}/status` 接收 `{status,reason}`，status 为 ACTIVE/BANNED。reason 去除首尾空白后必须为 1–500 个 Unicode code point。封禁 ADMIN 一律返回 409 ADMIN_PROTECTED，防止封禁自己或最后一个管理员。重复设置相同状态不新增操作记录。
- 封禁撤销所有会话、消费重置凭证、移除验证码；已有 Bearer、刷新凭证和私有媒体 Cookie 随会话撤销失效。密码正确的封禁账号登录返回 403 ACCOUNT_BANNED。解封不恢复旧会话，需要重新登录；忘记密码/重发接口仍返回统一受理结果，避免泄露状态。
- `GET /admin/works` 仅查询 PUBLISHED 作品，支持 q（标题包含匹配或 ID）、ownerId。`GET /admin/comments` 仅查询公开作品下评论，支持 q（正文包含匹配或 ID）、workId、userId。管理员列表不读取作者的私有草稿。
- 管理删除使用 `POST /admin/works/{workId}/delete` 和 `POST /admin/comments/{commentId}/delete`，请求体为 `{reason}`。采用 POST 是为了可靠携带原因；作品删除还必须携带当前 `If-Match`。版本缺失 428、格式错误 400、旧版本 412；前端先刷新再由管理员重新确认。
- 作品物理删除同时清理点赞、收藏、评论和媒体关联；不保留正文或恢复入口。文件由已有未引用资产清理机制回收。私有作品或其评论不能通过管理接口删除，返回 404。普通删除入口仍只允许原有的作者权限。
- 每次实际封禁、解封、管理删除，都在同一事务写入 `admin_audit_logs`；记录写入失败时业务修改回滚。记录包含操作者 ID、动作、目标类型及 ID、原因、requestId 和时间，不保存完整被删内容或秘密数据。目标 ID 无外键，删除后记录仍保留。
- `GET /admin/audit-logs` 支持 action、targetType、actorId、targetId。action 为 USER_BANNED/USER_UNBANNED/WORK_DELETED/COMMENT_DELETED/REPORT_RESOLVED/REPORT_DISMISSED/WORK_FEATURED/WORK_UNFEATURED，targetType 为 USER/WORK/COMMENT/REPORT。actorName 是操作者当前昵称，actorId 为稳定标识。没有通过接口编辑或删除记录的能力；本阶段不自动清理这些记录。
- 分级权限、角色管理页面和自动审核不在当前范围内。

## 14. 二级评论与回复

- `GET /works/{workId}/comments` 只返回一级评论，按 createdAt、id 升序分页；既有评论迁移后继续作为一级评论。`POST /works/{workId}/comments` 的输入仍为 `{body}`，不允许客户端自行指定 rootId/workId/userId。
- `GET /comments/{commentId}/replies` 接受一级评论 ID，独立按时间升序分页；传二级评论 ID 返回 400 BAD_REQUEST。默认 limit=24、最大 50，前端按需展开并每页读取 12 条。游标绑定该一级评论的路径，不能挪到另一评论下使用。
- `POST /comments/{commentId}/replies` 接受一级或二级评论 ID，输入复用 CommentInput（只有 body），返回 201 Comment；必须携带 Idempotency-Key。rootId 由后端根据目标推导，回复二级评论仍归入同一个一级评论，不形成第三层。
- Comment 新增 rootId、replyToId、replyTo、replyCount。一级评论 rootId/replyToId/replyTo 为 null，replyCount 是其下实际回复总数；二级回复 rootId 指向一级评论，replyToId 指向实际目标，replyTo 是目标作者的当前 PublicUser，replyCount 为 0。目标已删除时 replyToId/replyTo 都为 null，前端显示“回复的评论已删除”。
- 作品的 commentCount 包含一级评论和全部回复，来自 comments 真实行数。一级列表项数只包含一级评论，不等同于作品评论总数。
- 原 DELETE /comments/{commentId} 同时支持两层。评论作者或作品作者可删除该条；一级评论作者没有单独删除其他作者回复的权限，但删除自己的一级评论会一并删除整组回复。二级回复被单独删除后，其他回复正文保留，对被删目标的引用置空；不保留软删除占位行、原文或恢复入口。
- 前端删除一级评论始终要求确认，提示会删除其下全部回复，避免依赖可能过期的 replyCount。管理员的公开评论列表包含两层，并显示层级和回复数量；管理删除共用相同清理逻辑，一次整组删除记录一条 COMMENT_DELETED 操作记录。
- 创建回复、删除评论和删除作品都使用所属作品的 20:work 资源锁，锁内重新读取目标，避免对已删除的评论继续写入。只有公开作品允许读取评论和互动，私有作品仍按原可见性规则返回 404 或 WORK_NOT_PUBLISHED。
- 评论与回复共享 comment-source、comment-account 限流窗口，不能通过更换评论/回复接口绕过额度。幂等重试规则与创建一级评论一致。

## 15. 网站访问活跃度

- `POST /system/visits` 无请求体、无登录要求，浏览器使用 credentials: include，必须来自 ALLOWED_ORIGINS。签名 HttpOnly Cookie `htw_visitor` 有效期 30 天，Path=/api/v1/system/visits，SameSite=Lax，Secure 沿用 SECURE_COOKIES。过期或被修改的 Cookie 自动换新，不影响账号会话。
- 返回 VisitAccepted 的 date，日期以 Asia/Shanghai 为准。daily_visits 的日期、访客摘要联合主键让刷新、重试及跨实例并发只登记一次；摘要包含日期和服务端密钥，不保存原始标识、IP、账号关联或访问路径。
- `GET /system/activity` 公开返回 timezone、today、todayVisitors、days；days 恰好 30 项，包含今天并按日期升序，零访问日期补 0，不暴露访客标识。
- 每个来源最多 120 次登记/分钟。统计独立浏览器的近似每日访问人数，不是 PV 或登录用户 DAU；不同设备、清除 Cookie 或同时首次打开多个无 Cookie 页面可能重复计数，也不声称过滤所有机器人。
- 前端首次可见时上报，成功后当天不重复请求；重新聚焦或跨日时检查是否需要登记。网络失败时后续重试，不阻止浏览、登录或创作。关于本站展示近 30 天活跃度及源码链接。

## 16. 公开作品搜索

- `GET /works` 公开查询 PUBLISHED 作品，q 去除首尾空白后最多 100 个 Unicode code point，空 q 列出全部公开作品。kind 可选 TEXT/IMAGE/VIDEO/AUDIO/MUSIC_LINK。
- 标题和正文采用不区分大小写的字面包含匹配，SQL 使用绑定参数和 LOCATE，不把 `%`、`_` 当作通配符；第一版没有相关性排序、分词或全文索引。
- 按 publishedAt、id 降序，默认 24、最多 50 条，游标绑定 q、kind。切换条件重新开始分页；响应复用 WorkPage/WorkCard，互动状态按当前访客组装，草稿和失败/处理中的作品不公开。
- `/search` 保留地址栏条件，导航提供搜索入口；索引 V6 优化公开作品的类型与时间排序，包含匹配仍可能扫描候选行，不承诺全文索引性能。

## 17. 举报与处理

- `POST /reports` 接收 targetType=WORK/COMMENT、targetId、reason，要求登录和 UUID Idempotency-Key。原因 strip 后为 1–500 个 code point；只允许举报当前公开目标。来源 30 次/小时、账号 10 次/小时；重试也消耗限流额度。
- 同一举报人/类型/目标仅允许一条 PENDING，重复逻辑提交返回 409 REPORT_ALREADY_PENDING；相同幂等键重放初始响应。处理后释放 pendingKey，可再次提交，不能修改既有举报。
- `GET /me/reports`、`GET /me/reports/{reportId}` 仅本人可读；其他用户访问返回 404。管理员通过 `GET /admin/reports` 查询全部，支持 status、targetType、cursor、limit；游标绑定身份和筛选。
- `PATCH /admin/reports/{reportId}` 接收 decision、reason，仅处理 PENDING。DELETE 删除当前公开目标并 RESOLVED，作品删除要求 If-Match；DISMISS 设为 DISMISSED；CLOSE 仅用于已经删除或不可用的目标。重复处理返回 409 REPORT_ALREADY_HANDLED。
- 删除、举报状态和审计在同一事务提交。DELETE 同时产生内容删除记录及 REPORT_RESOLVED；驳回产生 REPORT_DISMISSED；CLOSE 只产生 REPORT_RESOLVED。处理原因会展示给举报人，目标类型 REPORT 可用于审计筛选。
- 报告只存目标标识与举报原因，列表中的 target 为按当前公开状态组装的预览；内容删除后 target=null，不建立目标外键，也不归档被删正文。一级评论删除会清理整组回复，管理员确认时明确提示。

## 18. 站内通知

- 类型为 LIKE、BOOKMARK、COMMENT、REPLY、REPORT_RESOLVED、REPORT_DISMISSED。点赞／收藏／一级评论通知作品作者；回复只通知实际被回复的评论作者，不另外通知作品作者。自己对自己的互动不发通知；举报处理结果发给举报人。
- 通知与来源业务在同一数据库事务提交，写通知失败时来源操作回滚；幂等重放不会再生成通知。重复 PUT 已存在的点赞／收藏不产生事件，取消操作不删除历史通知。相同操作者／作品／类型在十分钟内取消后再次添加不提醒；超过十分钟后实际重新添加会更新原通知时间并设为未读，不另外累积一条历史。
- `GET /notifications` 仅返回当前收件人的通知，status=ALL（默认）或 UNREAD，支持 cursor、limit。默认 24、最多 50，按 createdAt/id 降序，游标绑定收件人和筛选。`GET /notifications/unread-count` 返回 `{count}`，普通页面可见时每三十秒查询并在重新聚焦时刷新。
- Notification 的 actor 为当前公开用户资料；BOOKMARK 必须为 null，响应不携带收藏者 ID 或姓名。举报结果也以 actor=null 的系统通知展示。workId、commentId、reportId 用于定位业务，workTitle 只在目标当前公开且可用时返回。
- `targetAvailable` 依据当前公开作品、评论或本人举报重新判断；删除目标后仍可显示历史事件，但标题清空、跳转禁用。不存正文快照，不恢复已删除内容。
- `PUT /notifications/{notificationId}/read` 只允许收件人，其他人统一 404 NOTIFICATION_NOT_FOUND；重复调用不改变首次 readAt。`PUT /notifications/read-all` 只更新当前收件人，之后新到的通知继续未读；与新事件并发时以数据库实际执行先后为准。两者均返回 Ack，不要求额外的幂等键。

## 线上双人五子棋

入口为 /games、/games/gomoku 和 /games/gomoku/:roomId。参与对局要求登录；每个用户同一时间最多一局尚未到期的 WAITING/PLAYING 棋局。PUBLIC 房间供快速加入，按创建顺序匹配等待者；INVITE 房间只通过 16 位房间码加入，不进入公开匹配。邀请码不区分大小写，接口接收前后空白。创建/快速加入重试会返回本人的当前棋局。加入不同房间前必须先结束当前棋局；第三人不能读取棋局，统一返回 404。

棋盘为 15×15，创建者执黑先行，加入者执白。服务端检查成员、PLAYING 状态、截止时间、版本、回合和空位，横/竖/两条斜线连续五子或以上获胜，无禁手；225 格填满且无五连为和棋。请求体 row/column 是从 0 开始的位置，version 是完整快照的版本，requestId 为这次落子的 UUID。同一 UUID、用户和位置重复提交只返回当前快照；复用编号提交不同位置返回 GOMOKU_MOVE_CONFLICT。旧版本返回 GOMOKU_VERSION_CONFLICT；前端同步快照后再落子，不乐观插入棋子。

WAITING 最长 15 分钟；开始及每次落子后将无操作截止时间延长至 30 分钟。到期为 CANCELLED/WAIT_EXPIRED 或 CANCELLED/ABANDONED，后者不判任何一方获胜。等待时退出取消房间，对局时主动退出判对方获胜（FINISHED/RESIGNED）。关闭页面不会自动认输，可在保留时间内恢复。结束记录保留 7 天后清理，落子记录随房间级联删除；每 30 秒分批检查，GET 读取也会确认到期状态。

实时通道 GET /api/v1/games/gomoku/socket 使用原生 WebSocket。先以 Bearer 调用 POST /games/gomoku/rooms/{roomId}/connection，得到 60 秒有效的连接票据，再将子协议设为 ["htw-gomoku", ticket]。票据绑定用户、登录会话和房间，不放 URL，不写日志；握手校验允许的 Origin、有效会话、封禁状态及房间成员身份。服务端只协商 htw-gomoku 子协议。连接成功发送 {type:"READY"}；事务提交后发送 {type:"ROOM_CHANGED",version}，客户端读取完整 HTTP 快照。客户端每 20 秒发送字符串 ping，服务端校验当前会话并返回 {type:"PONG"}，90 秒无心跳关闭；单用户最多 4 个连接，全实例最多 2000 个。登录过期或封禁后不再推送。

房间创建、加入、取消和连接票据共用各自的用户限流：房间操作 30 次/分钟、票据 30 次/分钟、落子 120 次/分钟。所有 HTTP 业务接口返回常规 data/requestId 包裹；WebSocket 升级不是 JSON 业务接口，握手失败使用 HTTP 状态，已连接后的失效使用关闭码。当前单实例部署实时广播在进程内完成；客户端额外每 5 秒读取一次快照、重新连接后立即读取，恢复错过的通知。多实例中的数据库棋局仍一致，跨节点实时体验需要后续共享事件分发，不能把进程内广播当作分布式消息总线。
