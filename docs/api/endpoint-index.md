# v1 接口索引

版本：`1.2.0`。基础路径 `/api/v1`。以下描述当前实现的接口。字段定义以 [OpenAPI](./openapi.json) 为准，业务语义见 [接口约定](./api-contract.md)。

69 个 JSON 业务接口的成功响应统一包裹 `{ data, requestId }`，下表返回类型指 `data`。2 个媒体读取入口直接返回文件或响应头。可匿名业务接口支持 Bearer，以返回当前用户互动状态。

## System

| 方法 | 路径 | 用途 | 身份 | 请求体 | 返回 | 额外要求 |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/system/capabilities` | 读取发布与上传限制 | 公开 | — | Capabilities (200) | — |

## Auth

| 方法 | 路径 | 用途 | 身份 | 请求体 | 返回 | 额外要求 |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/auth/csrf` | 初始化 CSRF 上下文 | 公开 | — | Csrf (200) | — |
| POST | `/auth/register` | 邮箱注册并发送验证邮件 | CSRF Cookie | RegisterInput | MessageAccepted (202) | CSRF；邮箱或用户名冲突返回 409 |
| POST | `/auth/verify-email` | 校验邮箱验证码 | CSRF Cookie | VerifyEmailInput | Ack (200) | CSRF |
| POST | `/auth/resend-verification` | 重发邮箱验证邮件 | CSRF Cookie | EmailInput | MessageAccepted (202) | CSRF |
| POST | `/auth/login` | 登录并建立会话 | CSRF Cookie | LoginInput | AuthSession (200) | CSRF |
| POST | `/auth/refresh` | 轮换刷新凭证并签发 access token | 刷新 Cookie | — | AuthSession (200) | CSRF |
| POST | `/auth/logout` | 撤销当前会话并清除刷新及媒体 Cookie | CSRF Cookie | — | Ack (200) | CSRF |
| POST | `/auth/forgot-password` | 发送密码重置邮件 | CSRF Cookie | EmailInput | MessageAccepted (202) | CSRF |
| POST | `/auth/reset-password` | 用邮件凭证重置密码 | CSRF Cookie | ResetPasswordInput | Ack (200) | CSRF |
| POST | `/auth/change-password` | 校验当前密码后修改密码 | Bearer | ChangePasswordInput | Ack (200) | CSRF |

## Profile

| 方法 | 路径 | 用途 | 身份 | 请求体 | 返回 | 额外要求 |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/me` | 读取当前账号私有资料 | Bearer | — | Me (200) | — |
| PATCH | `/me` | 修改昵称简介与头像 | Bearer | ProfilePatch | Me (200) | — |
| GET | `/me/settings` | 读取个人设置 | Bearer | — | Settings (200) | — |
| PATCH | `/me/settings` | 修改个人设置 | Bearer | SettingsPatch | Settings (200) | — |
| GET | `/users/{userId}` | 读取公开个人主页资料 | 可匿名 | — | PublicUser (200) | — |
| GET | `/users/{userId}/works` | 读取用户已发布作品 | 可匿名 | — | WorkPage (200) | — |
| GET | `/me/works` | 读取我的作品及发布状态 | Bearer | — | WorkPage (200) | — |
| GET | `/me/bookmarks` | 读取我的收藏 | Bearer | — | WorkPage (200) | — |

## Feed

| 方法 | 路径 | 用途 | 身份 | 请求体 | 返回 | 额外要求 |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/feed` | 按发布时间倒序读取会话内稳定的作品流 | 可匿名 | — | FeedPage (200) | featured、cursor、limit |

## Works

| 方法 | 路径 | 用途 | 身份 | 请求体 | 返回 | 额外要求 |
| --- | --- | --- | --- | --- | --- | --- |
| POST | `/works` | 创建作品草稿 | Bearer | WorkInput | WorkDetail (201) | Idempotency-Key |
| GET | `/works/{workId}` | 读取作品详情或作者自己的草稿 | 可匿名 | — | WorkDetail (200) | — |
| PUT | `/works/{workId}` | 完整保存草稿可编辑字段 | Bearer | WorkInput | WorkDetail (200) | If-Match |
| PUT | `/works/{workId}/content` | 作者修改已发布作品标题和正文 | Bearer | WorkContentInput | WorkDetail (200) | If-Match；保留发布状态、时间和关系 |
| POST | `/works/{workId}/publish` | 校验并提交发布 | Bearer | — | WorkDetail (200/202) | If-Match |
| DELETE | `/works/{workId}` | 作者删除自己的作品 | Bearer | — | Ack (200) | If-Match |

## Interactions

| 方法 | 路径 | 用途 | 身份 | 请求体 | 返回 | 额外要求 |
| --- | --- | --- | --- | --- | --- | --- |
| PUT | `/works/{workId}/like` | 确保当前用户已点赞 | Bearer | — | InteractionState (200) | — |
| DELETE | `/works/{workId}/like` | 确保当前用户未点赞 | Bearer | — | InteractionState (200) | — |
| PUT | `/works/{workId}/bookmark` | 确保当前用户已收藏 | Bearer | — | InteractionState (200) | — |
| DELETE | `/works/{workId}/bookmark` | 确保当前用户未收藏 | Bearer | — | InteractionState (200) | — |

## Comments

| 方法 | 路径 | 用途 | 身份 | 请求体 | 返回 | 额外要求 |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/works/{workId}/comments` | 按时间正序读取一级评论 | 可匿名 | — | CommentPage (200) | — |
| POST | `/works/{workId}/comments` | 发布评论 | Bearer | CommentInput | Comment (201) | Idempotency-Key |
| DELETE | `/comments/{commentId}` | 评论作者或作品作者删除评论/回复 | Bearer | — | Ack (200) | 一级评论连同其回复删除 |
| GET | `/comments/{commentId}/replies` | 读取一级评论下的回复 | 可匿名 | — | CommentPage (200) | 独立游标；commentId 必须是一级评论 |
| POST | `/comments/{commentId}/replies` | 回复一级或二级评论 | Bearer | CommentInput | Comment (201) | Idempotency-Key；始终归入一级评论 |

## Media

| 方法 | 路径 | 用途 | 身份 | 请求体 | 返回 | 额外要求 |
| --- | --- | --- | --- | --- | --- | --- |
| POST | `/uploads` | 申请单文件直传地址 | Bearer | UploadInput | UploadTicket (201) | Idempotency-Key |
| POST | `/uploads/{uploadId}/complete` | 服务端校验对象并开始媒体处理 | Bearer | UploadCompleteInput | Asset (202) | — |
| DELETE | `/uploads/{uploadId}` | 取消尚未完成的上传 | Bearer | — | Ack (200) | — |
| GET | `/assets/{assetId}` | 读取媒体处理状态与可用资源 | 可匿名 | — | Asset (200) | — |
| POST | `/music-links/resolve` | 解析音乐分享链接并返回可用展示方式 | Bearer | MusicLinkInput | MusicLink (200) | — |
| GET / HEAD | `/media/public/assets/{assetId}/{variant}` | 读取当前公开资源 | 公开 | — | 文件或响应头 (200/206/304) | variant 为 file 或 thumbnail；支持 Range |
| GET / HEAD | `/media/private/assets/{assetId}/{variant}` | 读取本人私有资源 | 媒体 Cookie 或 Bearer | — | 文件或响应头 (200/206/304) | 检查会话与所有权；支持 Range；private, no-store |

所有路径参数均为不透明字符串。分页接口使用 `cursor`、`limit`（默认 24，上限 50）。头像、封面及文件通过通用上传接口处理，不另设 multipart 业务接口。

## Admin

所有管理接口要求当前 ADMIN 角色和有效 Bearer 会话。

| 方法 | 路径 | 用途 | 请求体 | 返回 | 额外要求 |
| --- | --- | --- | --- | --- | --- |
| GET | `/admin/me` | 读取管理员身份 | — | Me (200) | 每次重新核验角色 |
| GET | `/admin/users` | 查询用户 | — | AdminUserPage (200) | q、status、role、cursor、limit |
| PATCH | `/admin/users/{userId}/status` | 封禁或解封 | AdminUserStatusInput | AdminUser (200) | 必填 reason；不能封禁 ADMIN |
| GET | `/admin/works` | 查询公开作品 | — | WorkPage (200) | q、ownerId、cursor、limit |
| POST | `/admin/works/{workId}/delete` | 管理删除公开作品 | AdminReasonInput | Ack (200) | reason、If-Match |
| GET | `/admin/comments` | 查询公开评论 | — | AdminCommentPage (200) | q、workId、userId、cursor、limit |
| POST | `/admin/comments/{commentId}/delete` | 管理删除公开评论 | AdminReasonInput | Ack (200) | 必填 reason |
| PUT | `/admin/works/{workId}/featured` | 设置或取消精华 | WorkFeaturedInput | WorkDetail (200) | ADMIN、If-Match、操作原因 |
| GET | `/admin/audit-logs` | 查询管理操作记录 | — | AdminAuditPage (200) | action、targetType、actorId、targetId、cursor、limit |

## Reports

| 方法 | 路径 | 用途 | 请求体 | 返回 | 额外要求 |
| --- | --- | --- | --- | --- | --- |
| POST | `/reports` | 举报公开内容 | ReportInput | Report (201) | Bearer、Idempotency-Key；限流；同目标单条待处理 |
| GET | `/me/reports` | 本人举报历史 | — | ReportPage (200) | status、targetType、cursor、limit |
| GET | `/me/reports/{reportId}` | 本人举报进度 | — | Report (200) | 其他用户统一 404 |
| GET | `/admin/reports` | 管理举报列表 | — | ReportPage (200) | ADMIN；同分页过滤参数 |
| PATCH | `/admin/reports/{reportId}` | 审核处理 | ReportReviewInput | Report (200) | ADMIN；删除作品要求 If-Match；仅 PENDING |

## Notifications

所有通知接口仅操作当前登录用户的数据；不可用目标保留通知但禁用跳转。

| 方法 | 路径 | 用途 | 请求体 | 返回 | 额外要求 |
| --- | --- | --- | --- | --- | --- |
| GET | `/notifications` | 本人通知列表 | — | NotificationPage (200) | status=ALL/UNREAD、cursor、limit |
| GET | `/notifications/unread-count` | 未读数 | — | NotificationCount (200) | 只统计当前收件人 |
| PUT | `/notifications/{notificationId}/read` | 单条已读 | — | Ack (200) | 他人或不存在的通知统一 404；重复调用保留首次时间 |
| PUT | `/notifications/read-all` | 全部已读 | — | Ack (200) | 仅更新执行时当前用户的未读记录 |

## Public search

| 方法 | 路径 | 用途 | 请求体 | 返回 | 额外要求 |
| --- | --- | --- | --- | --- | --- |
| GET | `/works` | 搜索公开作品 | — | WorkPage (200) | q、kind、cursor、limit；仅 PUBLISHED；最新优先 |

## Site activity

| 方法 | 路径 | 用途 | 请求体 | 返回 | 额外要求 |
| --- | --- | --- | --- | --- | --- |
| POST | `/system/visits` | 登记今日浏览器访客 | — | VisitAccepted (200) | 允许的 Origin；credentials: include；访客 Cookie；120 次/来源/分钟 |
| GET | `/system/activity` | 读取最近 30 天访问活跃度 | — | SiteActivity (200) | 公开聚合；北京时间；无访问日期补 0 |

## Online Gomoku

以下路径均要求 Bearer 登录；返回类型指 data。

| 方法 | 路径 | 用途 | 请求体 | 返回 |
| --- | --- | --- | --- | --- |
| GET | /games/gomoku/rooms/current | 当前未结束且未过期棋局 | — | GomokuCurrent |
| POST | /games/gomoku/quick | 快速加入公开房间 | — | GomokuRoom |
| POST | /games/gomoku/rooms | 创建邀请房间 | — | GomokuRoom |
| POST | /games/gomoku/join | 使用邀请房间码加入 | GomokuJoinInput | GomokuRoom |
| GET | /games/gomoku/rooms/{roomId} | 读取成员棋局快照 | — | GomokuRoom |
| POST | /games/gomoku/rooms/{roomId}/moves | 带版本和 UUID 落子 | GomokuMoveInput | GomokuRoom |
| POST | /games/gomoku/rooms/{roomId}/leave | 取消等待或认输 | — | GomokuRoom |
| POST | /games/gomoku/rooms/{roomId}/connection | 签发实时连接票据 | — | GomokuConnection |

WebSocket 升级入口 /games/gomoku/socket 不返回业务 JSON，鉴权、子协议与事件见接口约定。
