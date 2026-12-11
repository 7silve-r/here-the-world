# 后端技术设计

本文对应当前实现，详细字段与 HTTP 约定见 [接口文档](api/api-contract.md)。

## 模块与调用链

`app` 组合启动应用，`business` 包含 Controller、Service、DTO、数据库 Row 和 Mapper；`infrastructure` 提供密码学、JSON、事务、文件、媒体处理、邮件和任务队列；`common` 保存跨模块使用的通用类型。项目使用普通 MyBatis 注解 SQL，Row 使用私有字段与 Lombok getter/setter。

请求经过 `RequestIdFilter`、Spring Security 安全链和 `ApiSecurityFilter`，再进入 MVC Controller。Controller 用 `Requests` 校验 OpenAPI 中本项目需要的规则，转成 DTO 后调用 Service；Service 用 Mapper 和事务完成业务。`HttpReplies` 将 Reply 转为 HTTP 状态、响应体与 ETag。

成功 JSON 为 `{data, requestId}`，错误为 `ApiError`，没有 data 包裹。异常的 code 表示错误类型，message 用于总体提示，details 指向具体字段。`retryAfter` 可为空；需要建议等待时转成 Retry-After 响应头。MVC 异常由全局处理器返回 ResponseEntity；过滤器中的异常通过 `HttpErrors.write()` 直接写响应。

## Markdown 正文与摘要

`WorkService.create/save/editContent` 保存 `body` 原文，保留缩进、换行和尾随空白；文字发布的纯空白校验保持独立。接口字段及数据库结构不变，所有已有作品统一作为 Markdown 展示。

`business/work/MarkdownText` 使用 CommonMark 解析器及表格、删除线、任务列表扩展，提取可见文本并折叠空白，最后按 Unicode code point 截断。`Views.detail/card` 共用最大 280 字的作品摘要，`ReportViews` 的作品预览使用最大 200 字的相同摘要；评论摘要保持普通文本。后端不生成 HTML，也不抓取 Markdown 中的链接或图片。搜索仍对原文做字面包含匹配。

前端 `shared/Markdown` 统一用于正文详情、媒体作品说明和编辑预览，忽略 HTML、限制链接协议并以说明文字替代内嵌图片。支持 Mermaid 图表、数学公式、脚注和代码高亮，图表按需加载并隔离显示；未接入图片粘贴上传。评论及个人简介等其他字段不按 Markdown 渲染。

## 认证与密码学

| 数据 | 生成、保存与验证 |
| --- | --- |
| 密码 | Spring Security 的 PBKDF2 编码器生成带随机盐的编码串，数据库保存 passwordHash，通过 matches 验证 |
| 访问令牌 | 签名 JWT，包含用户、会话及过期信息，有效 900 秒；服务端还检查数据库会话是否有效 |
| 刷新令牌 | 32 随机字节经 Base64URL 编码为 43 字符；浏览器 HttpOnly Cookie 保存原值，sessions 保存 SHA-256 摘要 |
| 邮箱验证码 | 六位随机码，verification_codes 保存带用途和用户信息的 HMAC 摘要，邮件中发送原码 |
| 重置凭证 | 随机令牌，password_resets 保存摘要；邮件链接使用 `#token=` 携带原值，前端读取后清除地址栏片段，再通过 POST 提交 |
| 通用 ticket | payload 加毫秒 exp 后 Base64URL 编码，再按 purpose 进行 HMAC 签名；open 验证签名和期限并解析，不是加密 |
| 任务与幂等响应 | AES-GCM 加密保存原文，供邮件执行或响应重放；与不能恢复原文的摘要用途不同 |

登录会话的过期时间在创建时设为 30 天。刷新同时轮换刷新令牌、发放新访问令牌和媒体 Cookie，但不延长会话的绝对过期时间。访问令牌过期时前端可通过刷新恢复；会话过期、退出或改密/重置导致会话撤销后需要重新登录。

`Viewer` 表示当前请求的身份；访客没有访问 JWT。认证有效不等于拥有某个作品，所有者、可见性、已发布状态等由业务继续检查。

账号创建与邮箱验证是两个状态。未验证账号再次注册会收到 EMAIL_TAKEN，应继续邮箱验证；找回密码只为已验证账号排队发送重置邮件，统一受理响应不代表实际投递。前端提供继续验证入口，并按邮箱保存验证码冷却截止时间，刷新和页面跳转不重置倒计时。

POST `/auth/*` 必须来自允许的 Origin，并携带与 HttpOnly `htw_csrf_context` Cookie 绑定的 CSRF 请求头。GET `/auth/csrf` 返回前端可读取的 CSRF token。Spring Security 使用无状态会话策略，身份由自定义过滤器写入当前请求线程的 SecurityContext，最后清理。

`htw_refresh` Cookie 的路径为 `/api/v1/auth`，`htw_media` 为 `/api/v1/media/private/`。媒体 Cookie 是与登录会话期限一致的签名票据，私有文件 GET/HEAD 使用它获得身份；Bearer 凭证优先。退出、改密和重置撤销数据库会话后，尚未过期的票据也不能继续读取私有资源。

HTW_SECRET 同时影响签名、带密钥摘要和加密。它必须稳定保存；更换会使已有凭证失效，并影响现存任务和幂等响应的解密。需要轮换时先规划这些短期记录的处理，不在每次启动时重新生成。

## 事务与资源锁

`TransactionHelper` 使用 READ_COMMITTED 的 TransactionTemplate。默认传播方式加入当前线程已有事务，没有事务时创建；正常返回提交，运行时异常回滚。验证码校验把错误对象返回到事务外再抛出，使错误次数能够提交。

资源锁通过 `resource_locks` 的唯一主键和 INSERT/ON DUPLICATE KEY UPDATE 获取数据库写锁。另一个实例获取同一记录时由数据库等待；提交或回滚后释放。Held 只记录当前事务已经申请的资源及顺序，不负责跨线程互斥。

| 资源顺序 | 使用位置 |
| --- | --- |
| 00 | 来源/账号限流 |
| 01 | 幂等请求 |
| 05 | 邮箱、用户名 |
| 10 | 用户及其认证状态 |
| 20 | 作品 |
| 30 | 资产 |
| 40 | 上传申请 |

动态追加锁必须按字符串升序获取，已获取的锁跳过；不能持有 30 后再申请 20。写入和引用绑定都在相同资源锁内重新读取状态。不要以 JVM 的 synchronized 替代数据库的跨实例协调。

作品 version 对应 `ETag: "vN"`。编辑、发布、删除携带 If-Match；缺失 428、格式错误 400、旧版本 412。Mapper 更新同时带旧版本条件，进一步约束写入。

## 幂等与限流

前端为一次逻辑操作生成随机 UUID Idempotency-Key，网络重试复用；新的操作生成新键。后端结合用户、方法、路径和键计算请求 ID，并对规范化请求体计算摘要。Map 键递归排序，数组元素的业务顺序保持不变。

相同键和相同内容完成后重放缓存响应；内容不同返回 IDEMPOTENCY_CONFLICT；仍在处理返回 REQUEST_IN_PROGRESS 和建议等待时间。认领租约为两分钟，但不是强制终止业务的计时器；执行期间事务资源锁仍决定其他请求何时能接管。owner token 防止旧执行者完成或删除新认领。

业务写入和幂等完成记录在同一事务中；失败回滚后，按 owner 有条件放弃认领。响应缓存过期时间为 24 小时。限流按 scope 和 identity 确定共享数据库窗口，来源维度和账号维度相互补充。

## 后台任务

`background_tasks` 是持久任务队列，类型有 MAIL、ASSET、PUBLISH。请求事务中写入任务，之后调度器调用 tick，一次认领一个任务；每个应用实例注册自己的处理器，使用同一数据库竞争任务。

认领通过条件 UPDATE 完成，产生独立 leaseToken，租约十分钟。ThreadLocal Execution 关联当前线程的任务 ID 和租约 token；结果事务通过 ownsExecution 和 SELECT FOR UPDATE 核对当前所有者。任务 ID 是长期身份，token 是本轮执行资格。

`Pending` 表示依赖未就绪，延后两秒且不增加异常次数。其他异常退避重试，累计八次后只执行 failed 收尾。attempts>=8 的 PENDING/RUNNING 记录持久化表达待收尾阶段，进程重启后不会重新执行业务处理器。

业务失败状态与任务 FAILED 在同一事务提交；收尾失败则三十秒后再试，连重排都失败时保留 RUNNING，租约过期后恢复。PUBLISH 收尾只修改仍在 PROCESSING 且 publishTaskId 相符的作品；ASSET 收尾把仍在 PROCESSING 的资产标为 FAILED，推动等待的作品失败。旧执行者不能覆盖新结果。

媒体输出 key 包含本轮执行标识；旧执行者只清理自己的产物。邮件发送属于外部副作用，租约与数据库事务不保证绝对只发送一次；发送前检查验证码/重置凭证仍然相关，可跳过过时邮件。

## 媒体流程

```text
POST /uploads → 登记资产与上传申请，发放 15 分钟上传票据
PUT uploadUrl → 原始二进制流落盘，上传/资产变为 UPLOADED
POST complete → 核对真实文件内容、大小与声明，资产进入 PROCESSING，ASSET 入队
ASSET → 探测/转码/缩略图，结果成功则 READY，失败则 FAILED
POST publish → 全部 READY 则发布；存在已确认的 PROCESSING 资产则返回 202 并入队 PUBLISH
PUBLISH → 等待所有引用 READY 后发布；媒体失败则作品 FAILED
```

UPLOADED 还没有确认处理，不能作为“等待中的发布资源”。真实类型由图片解码或 ffprobe 判断；ffmpeg 使用参数数组启动，限制协议、运行时间、输出和资源，不拼接用户 shell 命令。

图片保留原图并生成 JPEG 缩略图；视频生成可播放 MP4 和截帧缩略图；音频生成可播放音频，不自动生成音频波形封面。五种作品都可以额外上传 WORK_COVER 图片，封面单独关联。

storageKey、playbackKey、thumbnailKey 是相对存储根目录的定位键，不是外部 URL。FileStorage 限制目录逃逸和符号链接，上传先写临时文件再原子移动。数据库回滚不能撤销文件写入/删除，补偿和幂等重试负责处理文件系统失败。

公开媒体由已设置头像或 PUBLISHED 作品引用确定；草稿只对作者可读。公开与私有 URL 都是稳定入口，每次实际请求检查当前权限和 READY 状态。公开响应可在浏览器缓存 60 秒并要求到期重验证；私有响应 no-store。媒体返回 Resource，由 MVC 支持 HEAD、Last-Modified 条件请求和 Range，不使用 JSON 成功包裹。

## 作品流快照与二维布局

`QueryService.createSession` 在事务中保存截止时间和 30 分钟有效期，`FeedMapper.snapshot` 通过一条 `INSERT ... SELECT` 将截止时间内的公开作品 ID 写入 `feed_items`。位置使用 `ROW_NUMBER() OVER (ORDER BY published_at DESC,id DESC)-1`，与发布时间、ID 的倒序一致；作品流覆盖所有符合条件的作品，不设置固定抽样上限。

后续页的签名游标绑定快照 ID 和上次位置。读取时跳过已删除或不再公开的作品，继续扫描以补齐页面；新发布的作品在主动刷新后进入新快照，过期返回 `410 FEED_SESSION_EXPIRED`。

后端只返回作品序列，二维位置由前端决定。`wall/geometry.ts` 为作品序号分配距固定原点由近到远的槽位，`feed/provider.ts` 保存每个 workId 的唯一位置；拖动方向和视口裁剪不改变顺序。删除留下空位，加载结束后留白；从详情返回时保留浏览位置，改变窗口尺寸时保持同一个视野中心。本地缓存使用 `htw.wall.v2`，旧版循环墙映射不复用。

## 清理与日志

维护在启动一分钟后执行，每轮结束一小时后再执行，受 jobs-enabled 控制。每个阶段独立捕获异常；候选分批查询，在锁内复查并条件删除，不开启一个包住所有阶段的大事务。

- 会话过期后保留七天，验证码/重置凭证过期后保留一天；快照到期后先删子表再删父表。
- 超时未完成上传记 EXPIRED。超过一天且没有有效上传、头像或任何状态作品引用的非 PROCESSING 资产，才回收三个文件。
- 文件全部删除成功后才清空 key 并写 cleanedAt；部分失败保留定位信息，下一轮继续。终态上传与已回收资产按 finishedAt/cleanedAt 再保留七天，先删上传再删资产。
- 过期限流和幂等记录使用原业务锁键清理；未到期缓存和有效执行认领保留。任务只清理超出保留期的 DONE/FAILED，不删除待收尾记录。
- 作品和评论直接删除，不实现恢复或软删除保留。

日志默认 INFO，滚动文件单个 10MB、历史七天、总量上限 200MB。正常清理记录数量和耗时，空批次 DEBUG；文件删除失败 WARN，数据库/未处理异常 ERROR。应用主动日志不输出密码、票据、令牌和邮件正文；Nginx 示例只记录路径，不记录查询参数。日志、数据库与媒体备份需要一并规划容量。

## 管理员、封禁与操作记录

管理员是 users 中 role=ADMIN 的普通账号，不使用独立登录体系。V2 增加 role，V3 增加 ACTIVE/BANNED 状态、用户列表索引及操作记录表；V1 保持原样，已部署数据库可以顺序升级。注册与资料更新的 SQL 不接收 role/status，默认创建 USER/ACTIVE，首个管理员由维护者手动授予。

ApiSecurityFilter 在解析凭证后通过 AuthService.checkSession 验证会话并读取当前用户，把数据库角色映射到安全链的 ROLE_ADMIN。SecurityConfig 限制 /api/v1/admin/**，AdminAccess 在服务入口以及写事务锁内复核角色。前端隐藏入口只是展示，服务端才决定权限；角色变动不必等待 JWT 到期。

AdminUserService.status 先按排序获取 10:user 的操作者和目标锁，再复核权限与账号状态。封禁撤销会话、重置凭证及验证码；不能封禁任何管理员。解封不恢复旧会话。同状态调用不产生虚假的审计记录。

AdminContentService 仅管理公开资源。删除按 10:user（操作者）→20:work 获取锁，等待完成后重新读取数据。WorkVersions 与 WorkDeletion 由作者删除和管理删除共用：版本条件、关联清理及主体删除在同一事务完成。文件仍通过原有引用检查与清理任务回收，私有草稿不暴露给管理列表。

AdminAudit.record 强制要求已有事务，插入 admin_audit_logs；afterCommit 才写 INFO 元数据日志，避免回滚后误报成功。数据库记录保留操作原因，应用日志只记录操作者/动作/目标/requestId，不写原因、邮箱、密码或令牌。目标无外键，已删除资源的记录仍可查询；操作者保留用户外键。AdminAuditService 使用独立 DTO 与绑定过滤条件的游标，不暴露整行用户数据或被删正文。

本阶段记录没有自动过期策略，也不是防篡改账本；有数据库写权限的维护者仍能修改。普通接口不提供记录修改/删除能力。封禁不自动删除用户的既有公开作品，是否删除由管理员逐项确认并记录原因。

## 二级评论

V4__comment_replies.sql 给 comments 增加可空 root_id/reply_to_id 和分页索引。旧记录两列为 null，继续作为一级评论。root_id 外键级联删除，reply_to_id 外键 ON DELETE SET NULL；业务层校验 root 必须是同一作品的一级评论，因此 API 最多产生两层，不将数据库外键误认为层级校验。

InteractionService.createReply 先查目标定位作品锁，锁内重读目标和一级评论并校验公开状态。回复目标可以是二级评论，但新行 root_id 仍指向其一级评论。一级列表过滤 root_id IS NULL，回复列表按 root_id 分页，两者沿用 Pages 的升序 createdAt/id 游标。Views.comment 根据当前目标组装 replyTo；总评论数继续统计真实关系行，replyCount 单独统计根评论下回复。

CommentDeletion 由作者入口和 AdminContentService 共用，要求已有事务并由调用方持有作品锁。删除一级评论先清理其回复，再删主体；删除二级评论时数据库清空其他回复的 reply_to_id。作品整组删除同样受外键和事务保护。管理删除与审计记录同事务，审计失败时整组删除与引用置空都会回滚。根评论删除后不保留回复正文。

前端将评论功能独立到 works/Comments.tsx。CommentThread 只渲染一层回复列表，不递归组件；展开时才请求，先取 12 条，继续读取时使用独立游标。发送成功后刷新一级列表、当前作品和已展开回复；幂等意图包含回复目标，避免切换目标时复用上一条提交意图。一级删除始终确认，管理删除也说明会处理全部回复。

## 举报流程

V7 的 reports 保存举报人、目标标识、所属作品、原因、处理状态和结果。pending_key 为举报人/类型/目标摘要，待处理时非空且唯一；处理事务将其清空，利用唯一约束允许保留多条终态历史，同时约束最多一条待处理。目标没有外键，物理删除后仍可查看处理记录；预览始终读取当前公开内容。

ReportService 在作品锁内复查目标并插入，Controller 沿用请求幂等与来源/账号限流。本人查询限制 reporter_id；管理员列表通过 AdminAccess 核验身份。AdminReportService 按 10:user→20:work 获取锁，在锁内重新核验管理员、举报状态及目标，复用 AdminContentService 删除，并以 status=PENDING 的条件 UPDATE 完成处理。删除、状态、pendingKey 释放及全部审计共用事务，审计失败全部回滚。

DELETE、DISMISS、CLOSE 分别表达删除并处理、驳回、目标不可用时结案；并发重复处理返回冲突，过期作品版本仍返回 412。前端不会静默重试删除，而是刷新后要求管理员重新确认。举报原因与处理说明作为文本渲染，前台只能查看自己的记录。

## 站内通知

V8 新增 notifications，保存收件人、操作者、事件类型、业务引用、事件摘要、时间和已读时间。只有用户引用有外键，作品／评论／举报引用允许在内容删除后继续存在；通知不存原文或标题快照。列表按当前公开内容重新判断可用性。

NotificationService 只能在已有事务内生成事件。InteractionService 在点赞／收藏首次插入、评论／回复插入后调用，AdminReportService 在处理举报后调用；事务失败时通知与来源数据一起回滚。所有生产者沿用所属作品锁，事件摘要唯一约束再限制重复写入，不需要增加 JVM 锁或消息队列。

事件键按类型、收件人、操作者、业务 ID 生成。LIKE／BOOKMARK 十分钟内重复不重置已读状态；超过间隔后真正取消再添加会刷新原记录。评论及回复按新评论 ID 去重，举报按举报 ID 去重。收藏操作者只在数据库用于去重，DTO 强制清空 actor，不能依靠前端隐藏。

已读单条按收件人条件 UPDATE 并使用 COALESCE 保留首次时间；全部已读为单条收件人范围 UPDATE。前端请求缓存按账号隔离，账号切换清空缓存；通知列表和导航中的未读数在页面可见时三十秒轮询、聚焦刷新，已读操作主动刷新列表与数量。

### 业务分支与提交顺序

三个分支分别完成一个可运行业务，后端逻辑按下列范围分次提交，再独立提交测试、前端与文档，最后以 merge commit 合并。生产逻辑保留维护者作者，测试和前端带 Codex 共同作者。

| 分支 | 后端各次提交的范围 | 合并信息 |
| --- | --- | --- |
| feature/work-search | ① 公开查询与索引；② 搜索筛选和游标；③ Controller 与契约 | `<merge>: 合并作品搜索与类型筛选` |
| feature/content-reports | ① 举报表与载体；② 提交及本人查询；③ 审核事务和审计；④ HTTP 接口与契约 | `<merge>: 合并内容举报与管理处理` |
| feature/site-notifications | ① 通知表与载体；② 定向生成、去重及已读；③ 互动和举报事件接入；④ HTTP 接口与契约 | `<merge>: 合并站内通知与已读管理` |

阅读时先看 Mapper 与迁移，再看对应 Service、Controller，最后结合测试理解权限、回滚和并发边界。搜索以现有 SQL 包含查询实现；举报与通知复用事务、作品锁和数据库唯一约束，本阶段不引入额外服务。

## 每日访客

V5 新增 daily_visits，联合主键为 visit_date、visitor_hash。SiteActivityService 验证 purpose=site-visitor 的签名 Cookie 后，按北京时间获取日期，将日期与随机浏览器标识一起做 HMAC 摘要；数据库只保留摘要。原始访客标识、IP、页面路径和账号关系不入表，统计 Cookie 也不具备登录权限。

登记只执行一次 INSERT ... ON DUPLICATE KEY UPDATE，重复浏览器当天不新增记录，唯一约束直接处理跨线程、跨实例并发，不额外申请资源锁或创建后台任务。读取只查询最近 30 天的分组计数，在服务中填补零访问日期。时间源支持固定 Clock，测试覆盖北京时间零点边界。

前端上报与登录状态独立：携带访客 Cookie，不发送 Bearer；读取聚合也不需要登录。来源检查和每 IP 120 次/分钟的限流防止任意跨站页面直接登记，数据库中不保存原始 IP。Cookie 失效时换新身份，无法保证跨设备或清除 Cookie 后仍识别同一自然人。

VisitTracker 在可见页面首次登记，成功后当前页面当天不再上报，重获焦点及每分钟仅检查日期变化；失败不影响主业务。关于本站按需读取聚合数据，显示真实零值或错误状态，不以模拟数字填充正式页面。当前保留统计行，数据量增长后可增加按日期的保留策略；展示窗口固定 30 天。

## 线上五子棋

V9 仅新增 gomoku_rooms 和 gomoku_moves，不修改既有迁移。房间保存可见性、双方、状态、版本、落子数、结果与截止时间；落子表以 (room_id,number) 为主键，位置和 request_id 在房间内分别唯一，并通过外键级联清理。棋局不存客户端提交的胜负或轮次。

GomokuService.quick/invite/join 使用 08:gomoku:match 数据库资源锁，统一协调匹配与单账号活动棋局检查；读取候选后再按 15:gomoku:room:<id> 加房间锁并重新读取。落子、退出、读取快照和清理使用同一房间锁，不反向获取匹配锁。不同棋局可并行落子，同一棋局串行更新。GomokuRules 从顺序落子重建棋盘，只沿最后落子的四个方向检查连续棋子。

落子先检查房间成员，再处理相同 requestId 的重放，然后检查状态、版本、回合和空位；写落子和更新房间在一个事务中完成。GomokuService.Changed 通过 AFTER_COMMIT 事务事件触发 GomokuSockets 广播版本，避免其他浏览器提前读取尚未提交的局面。实时通道只发失效通知，完整快照仍走现有 HTTP、认证与响应规范。前端比较版本，拒绝晚到的旧快照覆盖较新棋盘。

GomokuSockets 校验短期签名票据及会话，限制 Origin、连接数、消息大小和心跳间隔；通知发送失败关闭对应连接，不影响已提交的棋局事务。GomokuMaintenance 每 30 秒按房间锁结束过期房间并删除超过 7 天的已结束记录，每轮最多 100 条。结束日志只记录房间 ID、原因与落子数，不记录邀请链接、票据或账号凭证。部署须使用带 WebSocket Upgrade 转发的 Nginx 配置。进程内广播适用于目前的单实例部署；共享 MySQL 可保证跨实例写一致性，跨节点实时广播另需事件分发机制。

### 精华作品

V10 增加 works.featured，默认 false，附带状态、精华、发布时间和 ID 的索引。普通作者输入不接收此字段。管理员在操作者锁和作品锁内重新核验权限与版本，更新和审计同事务提交。FeedMapper 根据 featured 条件创建按发布时间排序的快照，Pages 将条件写入签名游标；分页再次检查作品公开状态和精华标记。

### 已发布作品内容编辑

WorkService.editContent 在 20:work 作品锁及事务内校验作者、If-Match 和 PUBLISHED 状态。WorkContentInput 只包含标题和正文；WorkMapper.updateContent 的 SQL 明确只更新这两个字段、version 和 updated_at，并用旧版本与发布状态约束写入。该接口不绑定媒体、不重新发布、不改变 publishedAt、featured 或互动关系。更新 DTO 组装失败会回滚写入。前端使用独立 EditContent 页面，复用 MarkdownEditor 和 syncWork，保存同步缓存，版本冲突不自动覆盖输入。无需数据库迁移。

### 图片输出文件预占

MediaEngine.reserve 用 Files.createFile 独占创建产物。JPEG 编码使用已有文件的输出流，不使用会先删除目标的 ImageIO File 重载；打开时不创建新文件并禁止跟随符号链接，编码期间保持预占。失败仍由既有 created 列表清理当前执行的产物。
