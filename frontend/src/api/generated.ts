// Generated from docs/api/openapi.json (1.9.0). DO NOT EDIT.
export type Error = { "code": string; "message": string; "requestId": string; "details": Array<{ "field": string | null; "reason": string; "message": string }> };
export type Ack = { "success": true };
export type MessageAccepted = { "accepted": true; "resendAfterSeconds": number };
export type Csrf = { "csrfToken": string; "expiresAt": string };
export type Cover = { "url": string; "width": number | null; "height": number | null; "blurHash": string | null };
export type PublicUser = { "id": string; "username": string; "displayName": string; "bio": string; "avatarUrl": string | null; "publishedWorkCount": number; "createdAt": string; "role": UserRole };
export type Me = { "id": string; "username": string; "displayName": string; "bio": string; "avatarUrl": string | null; "publishedWorkCount": number; "createdAt": string; "email": string; "emailVerified": true; "role": UserRole };
export type AuthSession = { "accessToken": string; "tokenType": "Bearer"; "expiresIn": number; "user": Me };
export type RegisterInput = { "email": string; "password": string; "username": string; "displayName": string };
export type EmailInput = { "email": string };
export type VerifyEmailInput = { "email": string; "code": string };
export type LoginInput = { "email": string; "password": string };
export type ResetPasswordInput = { "token": string; "newPassword": string };
export type ChangePasswordInput = { "currentPassword": string; "newPassword": string };
export type ProfilePatch = { "displayName"?: string; "bio"?: string; "avatarAssetId"?: string | null };
export type Settings = { "theme": "SYSTEM" | "LIGHT" | "DARK"; "motion": "SYSTEM" | "REDUCED"; "autoPlayMedia": boolean };
export type SettingsPatch = { "theme"?: "SYSTEM" | "LIGHT" | "DARK"; "motion"?: "SYSTEM" | "REDUCED"; "autoPlayMedia"?: boolean };
export type Asset = { "id": string; "purpose": "WORK_MEDIA" | "WORK_COVER" | "AVATAR"; "mediaType": "IMAGE" | "VIDEO" | "AUDIO"; "status": "CREATED" | "UPLOADED" | "PROCESSING" | "READY" | "FAILED"; "mimeType": string; "sizeBytes": number; "url": string | null; "thumbnailUrl": string | null; "width": number | null; "height": number | null; "durationMs": number | null; "failureCode": string | null; "createdAt": string };
export type UploadInput = { "purpose": "WORK_MEDIA" | "WORK_COVER" | "AVATAR"; "fileName": string; "contentType": string; "sizeBytes": number };
export type UploadTicket = { "uploadId": string; "assetId": string; "uploadUrl": string; "method": "PUT"; "headers": { [key: string]: string }; "expiresAt": string; "maxBytes": number };
export type UploadCompleteInput = { "sizeBytes": number };
export type MusicLinkInput = { "input": string };
export type MusicLink = { "id": string; "provider": "NETEASE" | "QQ" | "KUGOU" | "SPOTIFY" | "APPLE_MUSIC" | "OTHER"; "sourceUrl": string; "title": string | null; "artist": string | null; "coverUrl": string | null; "metadataStatus": "READY" | "PARTIAL"; "playback": { "mode": "EXTERNAL" | "EMBED"; "embedUrl": string | null } };
export type WorkInput = { "kind": "TEXT" | "IMAGE" | "VIDEO" | "AUDIO" | "MUSIC_LINK"; "title": string; "body": string; "mediaAssetIds": Array<string>; "coverAssetId": string | null; "musicLinkId": string | null };
export type WorkStats = { "likeCount": number; "bookmarkCount": number; "commentCount": number };
export type ViewerState = { "liked": boolean; "bookmarked": boolean; "isOwner": boolean };
export type WorkCard = { "id": string; "kind": "TEXT" | "IMAGE" | "VIDEO" | "AUDIO" | "MUSIC_LINK"; "status": "DRAFT" | "PROCESSING" | "PUBLISHED" | "FAILED"; "version": number; "title": string; "excerpt": string; "author": PublicUser; "cover": Cover | null; "stats": WorkStats; "viewer": ViewerState; "createdAt": string; "publishedAt": string | null; "featured": boolean };
export type WorkDetail = { "id": string; "kind": "TEXT" | "IMAGE" | "VIDEO" | "AUDIO" | "MUSIC_LINK"; "status": "DRAFT" | "PROCESSING" | "PUBLISHED" | "FAILED"; "version": number; "title": string; "excerpt": string; "author": PublicUser; "cover": Cover | null; "stats": WorkStats; "viewer": ViewerState; "createdAt": string; "publishedAt": string | null; "body": string; "assets": Array<Asset>; "coverAsset": Asset | null; "musicLink": MusicLink | null; "updatedAt": string; "failureCode": string | null; "featured": boolean };
export type InteractionState = { "workId": string; "liked": boolean; "bookmarked": boolean; "likeCount": number; "bookmarkCount": number };
export type CommentInput = { "body": string };
export type Comment = { "id": string; "workId": string; "author": PublicUser; "body": string; "canDelete": boolean; "createdAt": string; "rootId": string | null; "replyToId": string | null; "replyTo": PublicUser | null; "replyCount": number };
export type WorkPage = { "items": Array<WorkCard>; "nextCursor": string | null; "hasMore": boolean };
export type CommentPage = { "items": Array<Comment>; "nextCursor": string | null; "hasMore": boolean };
export type FeedPage = { "items": Array<WorkCard>; "nextCursor": string | null; "hasMore": boolean; "feedSession": { "id": string; "expiresAt": string } };
export type UploadRule = { "purpose": "WORK_MEDIA" | "WORK_COVER" | "AVATAR"; "mediaType": "IMAGE" | "VIDEO" | "AUDIO"; "allowedMimeTypes": Array<string>; "maxBytes": number };
export type Capabilities = { "uploadRules": Array<UploadRule>; "maxImagesPerWork": number; "maxTitleLength": number; "maxBodyLength": number; "maxCommentLength": number; "verificationCodeTtlSeconds": number; "resendAfterSeconds": number; "musicEmbedProviders": Array<string> };
export type UserRole = "USER" | "ADMIN";
export type AccountStatus = "ACTIVE" | "BANNED";
export type AdminUser = { "id": string; "username": string; "displayName": string; "email": string; "emailVerified": boolean; "role": UserRole; "status": AccountStatus; "createdAt": string };
export type AdminUserStatusInput = { "status": AccountStatus; "reason": string };
export type AdminUserPage = { "items": Array<AdminUser>; "nextCursor": string | null; "hasMore": boolean };
export type AdminReasonInput = { "reason": string };
export type AdminComment = { "id": string; "workId": string; "author": PublicUser; "body": string; "createdAt": string; "rootId": string | null; "replyCount": number };
export type AdminCommentPage = { "items": Array<AdminComment>; "nextCursor": string | null; "hasMore": boolean };
export type AdminAuditAction = "USER_BANNED" | "USER_UNBANNED" | "WORK_DELETED" | "COMMENT_DELETED" | "REPORT_RESOLVED" | "REPORT_DISMISSED" | "WORK_FEATURED" | "WORK_UNFEATURED";
export type AdminAuditTarget = "USER" | "WORK" | "COMMENT" | "REPORT";
export type AdminAuditEntry = { "id": string; "actorId": string; "actorName": string; "action": AdminAuditAction; "targetType": AdminAuditTarget; "targetId": string; "reason": string; "requestId": string; "createdAt": string };
export type AdminAuditPage = { "items": Array<AdminAuditEntry>; "nextCursor": string | null; "hasMore": boolean };
export type VisitAccepted = { "date": string };
export type SiteActivity = { "timezone": "Asia/Shanghai"; "today": string; "todayVisitors": number; "days": Array<{ "date": string; "visitors": number }> };
export type ReportStatus = "PENDING" | "RESOLVED" | "DISMISSED";
export type ReportTargetType = "WORK" | "COMMENT";
export type ReportDecision = "DELETE" | "DISMISS" | "CLOSE";
export type ReportInput = { "targetType": ReportTargetType; "targetId": string; "reason": string };
export type ReportReviewInput = { "decision": ReportDecision; "reason": string };
export type ReportTarget = { "workId": string; "title": string; "excerpt": string; "version": number; "rootComment": boolean; "replyCount": number };
export type Report = { "id": string; "targetType": ReportTargetType; "targetId": string; "workId": string; "reason": string; "status": ReportStatus; "decision": ReportDecision | null; "resolution": string | null; "createdAt": string; "handledAt": string | null; "reporter": PublicUser; "target": ReportTarget | null };
export type ReportPage = { "items": Array<Report>; "nextCursor": string | null; "hasMore": boolean };
export type NotificationType = "LIKE" | "BOOKMARK" | "COMMENT" | "REPLY" | "REPORT_RESOLVED" | "REPORT_DISMISSED";
export type Notification = { "id": string; "type": NotificationType; "actor": PublicUser | null; "workId": string | null; "commentId": string | null; "reportId": string | null; "workTitle": string | null; "targetAvailable": boolean; "createdAt": string; "readAt": string | null };
export type NotificationPage = { "items": Array<Notification>; "nextCursor": string | null; "hasMore": boolean };
export type NotificationCount = { "count": number };
export type GomokuPlayer = { "id": string; "username": string; "displayName": string; "role": UserRole };
export type GomokuCell = { "row": number; "column": number };
export type GomokuMove = { "number": number; "row": number; "column": number; "stone": "BLACK" | "WHITE" };
export type GomokuRoom = { "id": string; "visibility": "PUBLIC" | "INVITE"; "inviteCode": string | null; "status": "WAITING" | "PLAYING" | "FINISHED" | "CANCELLED"; "black": GomokuPlayer; "white": GomokuPlayer | null; "yourStone": "BLACK" | "WHITE"; "turn": "BLACK" | "WHITE" | null; "winnerId": string | null; "endReason": "FIVE" | "DRAW" | "RESIGNED" | "CANCELLED" | "WAIT_EXPIRED" | "ABANDONED" | null; "version": number; "deadlineAt": string; "moves": Array<GomokuMove>; "winningLine": Array<GomokuCell> };
export type GomokuCurrent = { "room": GomokuRoom | null };
export type GomokuJoinInput = { "code": string };
export type GomokuMoveInput = { "row": number; "column": number; "version": number; "requestId": string };
export type GomokuConnection = { "ticket": string; "expiresIn": number };
export type WorkFeaturedInput = { "featured": boolean; "reason": string };
export type WorkContentInput = { "title": string; "body": string };
export interface Operations {
getCapabilities: { method: "GET"; path: "/system/capabilities"; input: undefined; output: Capabilities };
getCsrf: { method: "GET"; path: "/auth/csrf"; input: undefined; output: Csrf };
register: { method: "POST"; path: "/auth/register"; input: RegisterInput; output: MessageAccepted };
verifyEmail: { method: "POST"; path: "/auth/verify-email"; input: VerifyEmailInput; output: Ack };
resendVerification: { method: "POST"; path: "/auth/resend-verification"; input: EmailInput; output: MessageAccepted };
login: { method: "POST"; path: "/auth/login"; input: LoginInput; output: AuthSession };
refreshSession: { method: "POST"; path: "/auth/refresh"; input: undefined; output: AuthSession };
logout: { method: "POST"; path: "/auth/logout"; input: undefined; output: Ack };
forgotPassword: { method: "POST"; path: "/auth/forgot-password"; input: EmailInput; output: MessageAccepted };
resetPassword: { method: "POST"; path: "/auth/reset-password"; input: ResetPasswordInput; output: Ack };
changePassword: { method: "POST"; path: "/auth/change-password"; input: ChangePasswordInput; output: Ack };
getMe: { method: "GET"; path: "/me"; input: undefined; output: Me };
updateMe: { method: "PATCH"; path: "/me"; input: ProfilePatch; output: Me };
getSettings: { method: "GET"; path: "/me/settings"; input: undefined; output: Settings };
updateSettings: { method: "PATCH"; path: "/me/settings"; input: SettingsPatch; output: Settings };
getUser: { method: "GET"; path: "/users/{userId}"; input: undefined; output: PublicUser };
listUserWorks: { method: "GET"; path: "/users/{userId}/works"; input: undefined; output: WorkPage };
listMyWorks: { method: "GET"; path: "/me/works"; input: undefined; output: WorkPage };
listMyBookmarks: { method: "GET"; path: "/me/bookmarks"; input: undefined; output: WorkPage };
getFeed: { method: "GET"; path: "/feed"; input: undefined; output: FeedPage };
createWork: { method: "POST"; path: "/works"; input: WorkInput; output: WorkDetail };
searchWorks: { method: "GET"; path: "/works"; input: undefined; output: WorkPage };
getWork: { method: "GET"; path: "/works/{workId}"; input: undefined; output: WorkDetail };
updateWork: { method: "PUT"; path: "/works/{workId}"; input: WorkInput; output: WorkDetail };
deleteWork: { method: "DELETE"; path: "/works/{workId}"; input: undefined; output: Ack };
publishWork: { method: "POST"; path: "/works/{workId}/publish"; input: undefined; output: WorkDetail };
likeWork: { method: "PUT"; path: "/works/{workId}/like"; input: undefined; output: InteractionState };
unlikeWork: { method: "DELETE"; path: "/works/{workId}/like"; input: undefined; output: InteractionState };
bookmarkWork: { method: "PUT"; path: "/works/{workId}/bookmark"; input: undefined; output: InteractionState };
unbookmarkWork: { method: "DELETE"; path: "/works/{workId}/bookmark"; input: undefined; output: InteractionState };
listComments: { method: "GET"; path: "/works/{workId}/comments"; input: undefined; output: CommentPage };
createComment: { method: "POST"; path: "/works/{workId}/comments"; input: CommentInput; output: Comment };
deleteComment: { method: "DELETE"; path: "/comments/{commentId}"; input: undefined; output: Ack };
createUpload: { method: "POST"; path: "/uploads"; input: UploadInput; output: UploadTicket };
completeUpload: { method: "POST"; path: "/uploads/{uploadId}/complete"; input: UploadCompleteInput; output: Asset };
cancelUpload: { method: "DELETE"; path: "/uploads/{uploadId}"; input: undefined; output: Ack };
getAsset: { method: "GET"; path: "/assets/{assetId}"; input: undefined; output: Asset };
resolveMusicLink: { method: "POST"; path: "/music-links/resolve"; input: MusicLinkInput; output: MusicLink };
getAdminMe: { method: "GET"; path: "/admin/me"; input: undefined; output: Me };
listAdminUsers: { method: "GET"; path: "/admin/users"; input: undefined; output: AdminUserPage };
setAdminUserStatus: { method: "PATCH"; path: "/admin/users/{userId}/status"; input: AdminUserStatusInput; output: AdminUser };
listAdminWorks: { method: "GET"; path: "/admin/works"; input: undefined; output: WorkPage };
listAdminComments: { method: "GET"; path: "/admin/comments"; input: undefined; output: AdminCommentPage };
deleteAdminWork: { method: "POST"; path: "/admin/works/{workId}/delete"; input: AdminReasonInput; output: Ack };
deleteAdminComment: { method: "POST"; path: "/admin/comments/{commentId}/delete"; input: AdminReasonInput; output: Ack };
listAdminAuditLogs: { method: "GET"; path: "/admin/audit-logs"; input: undefined; output: AdminAuditPage };
listCommentReplies: { method: "GET"; path: "/comments/{commentId}/replies"; input: undefined; output: CommentPage };
createCommentReply: { method: "POST"; path: "/comments/{commentId}/replies"; input: CommentInput; output: Comment };
recordVisit: { method: "POST"; path: "/system/visits"; input: undefined; output: VisitAccepted };
getSiteActivity: { method: "GET"; path: "/system/activity"; input: undefined; output: SiteActivity };
createReport: { method: "POST"; path: "/reports"; input: ReportInput; output: Report };
listMyReports: { method: "GET"; path: "/me/reports"; input: undefined; output: ReportPage };
getMyReport: { method: "GET"; path: "/me/reports/{reportId}"; input: undefined; output: Report };
listAdminReports: { method: "GET"; path: "/admin/reports"; input: undefined; output: ReportPage };
reviewReport: { method: "PATCH"; path: "/admin/reports/{reportId}"; input: ReportReviewInput; output: Report };
listNotifications: { method: "GET"; path: "/notifications"; input: undefined; output: NotificationPage };
getUnreadCount: { method: "GET"; path: "/notifications/unread-count"; input: undefined; output: NotificationCount };
readNotification: { method: "PUT"; path: "/notifications/{notificationId}/read"; input: undefined; output: Ack };
readAllNotifications: { method: "PUT"; path: "/notifications/read-all"; input: undefined; output: Ack };
getCurrentGomoku: { method: "GET"; path: "/games/gomoku/rooms/current"; input: undefined; output: GomokuCurrent };
quickGomoku: { method: "POST"; path: "/games/gomoku/quick"; input: undefined; output: GomokuRoom };
createGomokuRoom: { method: "POST"; path: "/games/gomoku/rooms"; input: undefined; output: GomokuRoom };
joinGomokuRoom: { method: "POST"; path: "/games/gomoku/join"; input: GomokuJoinInput; output: GomokuRoom };
getGomokuRoom: { method: "GET"; path: "/games/gomoku/rooms/{roomId}"; input: undefined; output: GomokuRoom };
placeGomokuMove: { method: "POST"; path: "/games/gomoku/rooms/{roomId}/moves"; input: GomokuMoveInput; output: GomokuRoom };
leaveGomokuRoom: { method: "POST"; path: "/games/gomoku/rooms/{roomId}/leave"; input: undefined; output: GomokuRoom };
connectGomokuRoom: { method: "POST"; path: "/games/gomoku/rooms/{roomId}/connection"; input: undefined; output: GomokuConnection };
setAdminWorkFeatured: { method: "PUT"; path: "/admin/works/{workId}/featured"; input: WorkFeaturedInput; output: WorkDetail };
updateWorkContent: { method: "PUT"; path: "/works/{workId}/content"; input: WorkContentInput; output: WorkDetail };
}
export const endpoints = {
  "getCapabilities": {
    "path": "/system/capabilities",
    "method": "GET"
  },
  "getCsrf": {
    "path": "/auth/csrf",
    "method": "GET"
  },
  "register": {
    "path": "/auth/register",
    "method": "POST"
  },
  "verifyEmail": {
    "path": "/auth/verify-email",
    "method": "POST"
  },
  "resendVerification": {
    "path": "/auth/resend-verification",
    "method": "POST"
  },
  "login": {
    "path": "/auth/login",
    "method": "POST"
  },
  "refreshSession": {
    "path": "/auth/refresh",
    "method": "POST"
  },
  "logout": {
    "path": "/auth/logout",
    "method": "POST"
  },
  "forgotPassword": {
    "path": "/auth/forgot-password",
    "method": "POST"
  },
  "resetPassword": {
    "path": "/auth/reset-password",
    "method": "POST"
  },
  "changePassword": {
    "path": "/auth/change-password",
    "method": "POST"
  },
  "getMe": {
    "path": "/me",
    "method": "GET"
  },
  "updateMe": {
    "path": "/me",
    "method": "PATCH"
  },
  "getSettings": {
    "path": "/me/settings",
    "method": "GET"
  },
  "updateSettings": {
    "path": "/me/settings",
    "method": "PATCH"
  },
  "getUser": {
    "path": "/users/{userId}",
    "method": "GET"
  },
  "listUserWorks": {
    "path": "/users/{userId}/works",
    "method": "GET"
  },
  "listMyWorks": {
    "path": "/me/works",
    "method": "GET"
  },
  "listMyBookmarks": {
    "path": "/me/bookmarks",
    "method": "GET"
  },
  "getFeed": {
    "path": "/feed",
    "method": "GET"
  },
  "createWork": {
    "path": "/works",
    "method": "POST"
  },
  "searchWorks": {
    "path": "/works",
    "method": "GET"
  },
  "getWork": {
    "path": "/works/{workId}",
    "method": "GET"
  },
  "updateWork": {
    "path": "/works/{workId}",
    "method": "PUT"
  },
  "deleteWork": {
    "path": "/works/{workId}",
    "method": "DELETE"
  },
  "publishWork": {
    "path": "/works/{workId}/publish",
    "method": "POST"
  },
  "likeWork": {
    "path": "/works/{workId}/like",
    "method": "PUT"
  },
  "unlikeWork": {
    "path": "/works/{workId}/like",
    "method": "DELETE"
  },
  "bookmarkWork": {
    "path": "/works/{workId}/bookmark",
    "method": "PUT"
  },
  "unbookmarkWork": {
    "path": "/works/{workId}/bookmark",
    "method": "DELETE"
  },
  "listComments": {
    "path": "/works/{workId}/comments",
    "method": "GET"
  },
  "createComment": {
    "path": "/works/{workId}/comments",
    "method": "POST"
  },
  "deleteComment": {
    "path": "/comments/{commentId}",
    "method": "DELETE"
  },
  "createUpload": {
    "path": "/uploads",
    "method": "POST"
  },
  "completeUpload": {
    "path": "/uploads/{uploadId}/complete",
    "method": "POST"
  },
  "cancelUpload": {
    "path": "/uploads/{uploadId}",
    "method": "DELETE"
  },
  "getAsset": {
    "path": "/assets/{assetId}",
    "method": "GET"
  },
  "resolveMusicLink": {
    "path": "/music-links/resolve",
    "method": "POST"
  },
  "getAdminMe": {
    "path": "/admin/me",
    "method": "GET"
  },
  "listAdminUsers": {
    "path": "/admin/users",
    "method": "GET"
  },
  "setAdminUserStatus": {
    "path": "/admin/users/{userId}/status",
    "method": "PATCH"
  },
  "listAdminWorks": {
    "path": "/admin/works",
    "method": "GET"
  },
  "listAdminComments": {
    "path": "/admin/comments",
    "method": "GET"
  },
  "deleteAdminWork": {
    "path": "/admin/works/{workId}/delete",
    "method": "POST"
  },
  "deleteAdminComment": {
    "path": "/admin/comments/{commentId}/delete",
    "method": "POST"
  },
  "listAdminAuditLogs": {
    "path": "/admin/audit-logs",
    "method": "GET"
  },
  "listCommentReplies": {
    "path": "/comments/{commentId}/replies",
    "method": "GET"
  },
  "createCommentReply": {
    "path": "/comments/{commentId}/replies",
    "method": "POST"
  },
  "recordVisit": {
    "path": "/system/visits",
    "method": "POST"
  },
  "getSiteActivity": {
    "path": "/system/activity",
    "method": "GET"
  },
  "createReport": {
    "path": "/reports",
    "method": "POST"
  },
  "listMyReports": {
    "path": "/me/reports",
    "method": "GET"
  },
  "getMyReport": {
    "path": "/me/reports/{reportId}",
    "method": "GET"
  },
  "listAdminReports": {
    "path": "/admin/reports",
    "method": "GET"
  },
  "reviewReport": {
    "path": "/admin/reports/{reportId}",
    "method": "PATCH"
  },
  "listNotifications": {
    "path": "/notifications",
    "method": "GET"
  },
  "getUnreadCount": {
    "path": "/notifications/unread-count",
    "method": "GET"
  },
  "readNotification": {
    "path": "/notifications/{notificationId}/read",
    "method": "PUT"
  },
  "readAllNotifications": {
    "path": "/notifications/read-all",
    "method": "PUT"
  },
  "getCurrentGomoku": {
    "path": "/games/gomoku/rooms/current",
    "method": "GET"
  },
  "quickGomoku": {
    "path": "/games/gomoku/quick",
    "method": "POST"
  },
  "createGomokuRoom": {
    "path": "/games/gomoku/rooms",
    "method": "POST"
  },
  "joinGomokuRoom": {
    "path": "/games/gomoku/join",
    "method": "POST"
  },
  "getGomokuRoom": {
    "path": "/games/gomoku/rooms/{roomId}",
    "method": "GET"
  },
  "placeGomokuMove": {
    "path": "/games/gomoku/rooms/{roomId}/moves",
    "method": "POST"
  },
  "leaveGomokuRoom": {
    "path": "/games/gomoku/rooms/{roomId}/leave",
    "method": "POST"
  },
  "connectGomokuRoom": {
    "path": "/games/gomoku/rooms/{roomId}/connection",
    "method": "POST"
  },
  "setAdminWorkFeatured": {
    "path": "/admin/works/{workId}/featured",
    "method": "PUT"
  },
  "updateWorkContent": {
    "path": "/works/{workId}/content",
    "method": "PUT"
  }
} as const;
