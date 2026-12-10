// Stateful fixtures shared by the unit and isolated browser tests. Never an app entry.
import type * as T from "../../src/api/generated";
import { operations, validateBody, validator } from "./contract";
import {
  absolute,
  adminUser,
  capabilities,
  defaultSettings,
  demoUser,
  iso,
  otherUser,
  seedWorks,
} from "./seed";
import { blobUrl, storeBlob } from "./blob-store";
import { gomokuMock, type MockGame } from "./gomoku";
import { markdownExcerpt } from "./markdown";

type Account = {
  status?: T.AccountStatus;
  user: T.PublicUser;
  email: string;
  verified: boolean;
  settings: T.Settings;
  resent: number;
  attempts: number;
  resendCount?: number;
  avatarAssetId?: string | null;
};
type Upload = {
  ticket: T.UploadTicket;
  input: T.UploadInput;
  owner: string;
  complete: boolean;
  cancelled: boolean;
  received: number;
  readyAt: number;
  fail: boolean;
};
type Database = {
  games?: MockGame[];
  notifications?: Array<
    Omit<T.Notification, "actor" | "workTitle" | "targetAvailable"> & {
      recipientId: string;
      actorId: string | null;
      eventKey: string;
    }
  >;
  reports?: Array<
    Omit<T.Report, "reporter" | "target"> & { reporterId: string }
  >;
  reportLimits?: Record<string, { hits: number; until: number }>;
  visits?: Record<string, string[]>;
  audits?: Array<{
    id: string;
    actorId: string;
    actorName: string;
    action: string;
    targetType: string;
    targetId: string;
    reason: string;
    requestId: string;
    createdAt: string;
  }>;
  accounts: Account[];
  works: T.WorkDetail[];
  assets: Record<string, T.Asset>;
  assetOwners: Record<string, string>;
  uploads: Record<string, Upload>;
  music: Record<string, { owner: string; value: T.MusicLink }>;
  comments: T.Comment[];
  likes: Record<string, string[]>;
  bookmarks: Record<string, string[]>;
  bookmarkOrder?: Record<string, string[]>;
  feeds: Record<string, { ids: string[]; expiresAt: string }>;
  cursors: Record<
    string,
    { path: string; filter: string; offset: number; session?: string }
  >;
  idempotency: Record<string, { body: string; status: number; data: unknown }>;
  workReady: Record<string, number>;
};
const storageKey = "htw.mock.business.v1";
const sessionKey = "htw.mock.session-user"; // Simulation marker only; never a credential.
const passwords = new Map<string, string>([
  ["admin@example.com", "HelloWorld2026"],
  ["world@example.com", "HelloWorld2026"],
  ["pending@example.com", "HelloWorld2026"],
  ["yu@example.com", "HelloWorld2026"],
]);
const tokens = new Map<
  string,
  { user: string; expires: number; generation: string }
>();
const authChannel =
  typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel("htw-auth-v1")
    : null;
authChannel?.addEventListener("message", (event) => {
  if (event.data.type === "session") {
    const s = event.data.session as T.AuthSession;
    tokens.set(s.accessToken, {
      user: s.user.id,
      expires: Date.now() + s.expiresIn * 1000,
      generation: localStorage.getItem(sessionKey) || "",
    });
  }
  if (event.data.type === "clear") tokens.clear();
});
let csrf = "";
let resetCredential:
  { token: string; email: string; expires: number } | undefined;
const ack: T.Ack = { success: true };
const accepted: T.MessageAccepted = { accepted: true, resendAfterSeconds: 60 };
function initial(): Database {
  return {
    accounts: [
      {
        user: adminUser,
        email: "admin@example.com",
        verified: true,
        settings: { ...defaultSettings },
        resent: 0,
        attempts: 0,
      },
      {
        user: demoUser,
        email: "world@example.com",
        verified: true,
        settings: { ...defaultSettings },
        resent: 0,
        attempts: 0,
      },
      {
        user: otherUser,
        email: "yu@example.com",
        verified: true,
        settings: { ...defaultSettings },
        resent: 0,
        attempts: 0,
      },
      {
        user: {
          ...demoUser,
          id: "user_pending",
          username: "pending_world",
          displayName: "新来的牌友",
        },
        email: "pending@example.com",
        verified: false,
        settings: { ...defaultSettings },
        resent: 0,
        attempts: 0,
      },
    ],
    works: seedWorks(),
    assets: {},
    assetOwners: {},
    uploads: {},
    music: {},
    comments: [],
    likes: {},
    bookmarks: {},
    feeds: {},
    cursors: {},
    idempotency: {},
    workReady: {},
  };
}
function read(): Database {
  try {
    const raw = localStorage.getItem(storageKey);
    const db: Database = raw ? JSON.parse(raw) : initial();
    const restoreTicket = (value: unknown) => {
      if (
        value &&
        typeof value === "object" &&
        "uploadId" in value &&
        "assetId" in value
      ) {
        const ticket = value as T.UploadTicket;
        ticket.uploadUrl = absolute(`/mock-storage/${ticket.uploadId}`);
      }
    };
    Object.values(db.uploads).forEach((u) => restoreTicket(u.ticket));
    Object.values(db.idempotency).forEach((record) =>
      restoreTicket(record.data),
    );
    return db;
  } catch {
    return initial();
  }
}
function save(db: Database) {
  localStorage.setItem(
    storageKey,
    JSON.stringify(db, (key, value) =>
      key === "uploadUrl" ? undefined : value,
    ),
  );
}
export type Scenario =
  | "rate-limit"
  | "feed-expired"
  | "version-conflict"
  | "asset-failed"
  | "token-expired"
  | "resource-404";
export function setMockScenario(scenario: Scenario) {
  sessionStorage.setItem("htw.mock.scenario", scenario);
}
function consume(scenario: Scenario) {
  if (sessionStorage.getItem("htw.mock.scenario") === scenario) {
    sessionStorage.removeItem("htw.mock.scenario");
    return true;
  }
  return false;
}
export const mockResetLink = () =>
  resetCredential ? `/reset-password#token=${resetCredential.token}` : null;
class Failure extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details: T.Error["details"] = [],
    public retry?: number,
  ) {
    super(message);
  }
}
function fail(
  status: number,
  code: string,
  message: string,
  field?: string,
): never {
  throw new Failure(
    status,
    code,
    message,
    field ? [{ field, reason: "NOT_ALLOWED", message }] : [],
  );
}
function publicUser(db: Database, id: string): T.PublicUser {
  const account = db.accounts.find((a) => a.user.id === id);
  const u = account?.user || (id === otherUser.id ? otherUser : demoUser);
  return {
    ...u,
    publishedWorkCount: db.works.filter(
      (w) => w.author.id === id && w.status === "PUBLISHED",
    ).length,
  };
}
function me(db: Database, account: Account): T.Me {
  return {
    ...publicUser(db, account.user.id),
    email: account.email,
    emailVerified: true,
  };
}
function session(db: Database, account: Account): T.AuthSession {
  const accessToken = crypto.randomUUID();
  const generation = localStorage.getItem(sessionKey) || "";
  tokens.set(accessToken, {
    user: account.user.id,
    expires: Date.now() + 900000,
    generation,
  });
  return {
    accessToken,
    tokenType: "Bearer",
    expiresIn: 900,
    user: me(db, account),
  };
}
function authenticate(
  db: Database,
  request: Request,
  required = false,
): Account | undefined {
  const header = request.headers.get("Authorization");
  if (!header) {
    if (required) fail(401, "AUTH_REQUIRED", "请先登录");
    return;
  }
  const token = tokens.get(header.replace(/^Bearer /, ""));
  if (!token) fail(401, "TOKEN_INVALID", "登录凭证无效");
  if (token.generation !== localStorage.getItem(sessionKey))
    fail(401, "SESSION_REVOKED", "会话已结束，请重新登录");
  if (token.expires < Date.now() || consume("token-expired"))
    fail(401, "ACCESS_TOKEN_EXPIRED", "登录凭证已过期");
  const account = db.accounts.find((a) => a.user.id === token.user);
  if (account?.status === "BANNED") fail(403, "ACCOUNT_BANNED", "账号已被封禁");
  return account;
}
function requiredAccount(db: Database, request: Request) {
  return authenticate(db, request, true)!;
}
function adminUserView(db: Database, account: Account): T.AdminUser {
  return {
    id: account.user.id,
    username: account.user.username,
    displayName: account.user.displayName,
    email: account.email,
    emailVerified: account.verified,
    role: account.user.role,
    status: account.status || "ACTIVE",
    createdAt: account.user.createdAt,
  };
}
function audit(
  db: Database,
  actor: Account,
  action: string,
  type: string,
  target: string,
  reason: string,
  requestId: string,
) {
  (db.audits ||= []).push({
    id: crypto.randomUUID(),
    actorId: actor.user.id,
    actorName: actor.user.displayName,
    action,
    targetType: type,
    targetId: target,
    reason: reason.trim(),
    requestId,
    createdAt: iso(),
  });
}
function removeWork(db: Database, id: string) {
  db.works = db.works.filter((work) => work.id !== id);
  db.comments = db.comments.filter((comment) => comment.workId !== id);
  delete db.likes[id];
  delete db.bookmarks[id];
  delete db.workReady[id];
  for (const ids of Object.values(db.bookmarkOrder ?? {})) {
    const index = ids.indexOf(id);
    if (index >= 0) ids.splice(index, 1);
  }
}
function notify(
  db: Database,
  recipientId: string,
  actorId: string | null,
  type: T.Notification["type"],
  workId: string | null,
  commentId: string | null,
  reportId: string | null,
) {
  if (recipientId === actorId) return;
  const rows = (db.notifications ||= []);
  const eventKey = JSON.stringify([
    type,
    recipientId,
    actorId,
    reportId || commentId || workId,
  ]);
  const old = rows.find((row) => row.eventKey === eventKey);
  if (old) {
    if (
      (type === "LIKE" || type === "BOOKMARK") &&
      Date.parse(old.createdAt) <= Date.now() - 600000
    ) {
      old.createdAt = iso();
      old.readAt = null;
    }
    return;
  }
  rows.push({
    id: `notice_${crypto.randomUUID()}`,
    recipientId,
    actorId,
    eventKey,
    type,
    workId,
    commentId,
    reportId,
    createdAt: iso(),
    readAt: null,
  });
}
function notificationView(
  db: Database,
  row: NonNullable<Database["notifications"]>[number],
): T.Notification {
  const { recipientId, actorId, eventKey: _, ...value } = row;
  const w = db.works.find(
    (w) => w.id === row.workId && w.status === "PUBLISHED",
  );
  const available = row.reportId
    ? !!db.reports?.some(
        (r) => r.id === row.reportId && r.reporterId === recipientId,
      )
    : !!w &&
      (!row.commentId ||
        db.comments.some(
          (c) => c.id === row.commentId && c.workId === row.workId,
        ));
  return {
    ...value,
    actor: actorId && row.type !== "BOOKMARK" ? publicUser(db, actorId) : null,
    targetAvailable: available,
    workTitle: available && w ? w.title : null,
  };
}
function reportView(
  db: Database,
  row: NonNullable<Database["reports"]>[number],
): T.Report {
  const { reporterId, ...value } = row;
  const w = db.works.find(
    (work) => work.id === row.workId && work.status === "PUBLISHED",
  );
  const c =
    row.targetType === "COMMENT"
      ? db.comments.find(
          (comment) =>
            comment.id === row.targetId && comment.workId === row.workId,
        )
      : undefined;
  const available = w && (row.targetType === "WORK" || c);
  return {
    ...value,
    reporter: publicUser(db, reporterId),
    target: available
      ? {
          workId: w.id,
          title: w.title,
          excerpt: c
            ? Array.from(c.body).slice(0, 200).join("")
            : markdownExcerpt(w.body, 200),
          version: w.version,
          rootComment: !!c && !c.rootId,
          replyCount:
            c && !c.rootId
              ? db.comments.filter((reply) => reply.rootId === c.id).length
              : 0,
        }
      : null,
  };
}
function commentView(
  db: Database,
  row: T.Comment,
  account?: Account,
): T.Comment {
  const target = db.comments.find((comment) => comment.id === row.replyToId);
  return {
    ...row,
    author: publicUser(db, row.author.id),
    rootId: row.rootId || null,
    replyToId: target?.id || null,
    replyTo: target ? publicUser(db, target.author.id) : null,
    replyCount: row.rootId
      ? 0
      : db.comments.filter((comment) => comment.rootId === row.id).length,
    canDelete:
      account?.user.id === row.author.id ||
      db.works.some(
        (work) => work.id === row.workId && work.author.id === account?.user.id,
      ),
  };
}
function removeComment(db: Database, target: T.Comment) {
  const removed = new Set(
    db.comments
      .filter((row) => row.id === target.id || row.rootId === target.id)
      .map((row) => row.id),
  );
  db.comments = db.comments
    .filter((row) => !removed.has(row.id))
    .map((row) =>
      row.replyToId && removed.has(row.replyToId)
        ? { ...row, replyToId: null, replyTo: null }
        : row,
    );
  const work = db.works.find((work) => work.id === target.workId);
  if (work)
    work.stats.commentCount = db.comments.filter(
      (row) => row.workId === work.id,
    ).length;
}
function work(db: Database, id: string, account?: Account) {
  const w = db.works.find((w) => w.id === id);
  if (!w || (w.status !== "PUBLISHED" && w.author.id !== account?.user.id))
    fail(404, "WORK_NOT_FOUND", "这件作品暂时无法访问");
  return w;
}
async function assetView(db: Database, a: T.Asset): Promise<T.Asset> {
  const u = Object.values(db.uploads).find((u) => u.ticket.assetId === a.id);
  if (u?.complete && a.status === "PROCESSING" && Date.now() > u.readyAt) {
    a.status = u.fail ? "FAILED" : "READY";
    a.failureCode = u.fail ? "MEDIA_PROCESSING_FAILED" : null;
  }
  if (u && a.status === "READY") {
    const url = await blobUrl(a.id);
    return { ...a, url, thumbnailUrl: a.mediaType === "IMAGE" ? url : null };
  }
  return a;
}
async function detail(
  db: Database,
  w: T.WorkDetail,
  account?: Account,
): Promise<T.WorkDetail> {
  const assets = await Promise.all(
    w.assets.map((a) => assetView(db, db.assets[a.id] || a)),
  );
  const coverAsset = w.coverAsset
    ? await assetView(db, db.assets[w.coverAsset.id] || w.coverAsset)
    : null;
  const resources = [...assets, ...(coverAsset ? [coverAsset] : [])];
  if (w.status === "PROCESSING" && Date.now() > (db.workReady[w.id] || 0)) {
    if (resources.some((a) => a.status === "FAILED")) {
      w.status = "FAILED";
      w.failureCode = "MEDIA_PROCESSING_FAILED";
      w.version++;
    } else if (resources.every((a) => a.status === "READY")) {
      w.status = "PUBLISHED";
      w.publishedAt = iso();
      w.version++;
    }
  }
  const coverUrl =
    coverAsset?.url ||
    (w.kind === "IMAGE" ? assets[0]?.url : null) ||
    w.cover?.url;
  return {
    ...w,
    assets,
    coverAsset,
    cover: coverUrl
      ? {
          url: coverUrl,
          width: coverAsset?.width || w.cover?.width || null,
          height: coverAsset?.height || w.cover?.height || null,
          blurHash: null,
        }
      : null,
    author: publicUser(db, w.author.id),
    viewer: {
      liked: !!account && !!db.likes[w.id]?.includes(account.user.id),
      bookmarked: !!account && !!db.bookmarks[w.id]?.includes(account.user.id),
      isOwner: w.author.id === account?.user.id,
    },
  };
}
function card(w: T.WorkDetail): T.WorkCard {
  const {
    body: _,
    assets: _a,
    coverAsset: _c,
    musicLink: _m,
    updatedAt: _u,
    failureCode: _f,
    ...c
  } = w;
  return c;
}
function version(request: Request, w: T.WorkDetail) {
  if (consume("version-conflict")) {
    w.version++;
  }
  const h = request.headers.get("If-Match");
  if (!h) fail(428, "PRECONDITION_REQUIRED", "缺少作品版本");
  if (h !== `"v${w.version}"`)
    fail(412, "VERSION_CONFLICT", "作品已在其他位置更新，请核对最新版本");
}
function owner(w: T.WorkDetail, account: Account) {
  if (w.author.id !== account.user.id)
    fail(403, "FORBIDDEN", "只有作者可以操作");
}
function applyInput(
  db: Database,
  w: T.WorkDetail,
  b: T.WorkInput,
  account: Account,
  publish = false,
) {
  if (w.kind !== b.kind)
    fail(409, "WORK_KIND_IMMUTABLE", "创建后不能更改作品类型");
  const assets = b.mediaAssetIds.map((id) => {
    const a = db.assets[id];
    if (!a || db.assetOwners[id] !== account.user.id)
      fail(422, "ASSET_OWNERSHIP_INVALID", "无法使用这个文件");
    if (a.purpose !== "WORK_MEDIA" || a.mediaType !== b.kind)
      fail(422, "ASSET_TYPE_MISMATCH", "主媒体类型不符");
    return a;
  });
  const cover = b.coverAssetId ? db.assets[b.coverAssetId] : null;
  if (
    b.coverAssetId &&
    (!cover ||
      cover.purpose !== "WORK_COVER" ||
      cover.mediaType !== "IMAGE" ||
      db.assetOwners[cover.id] !== account.user.id)
  )
    fail(422, "ASSET_TYPE_MISMATCH", "封面需为本人上传的封面图片");
  const music = b.musicLinkId ? db.music[b.musicLinkId] : null;
  if (b.musicLinkId && (!music || music.owner !== account.user.id))
    fail(422, "ASSET_OWNERSHIP_INVALID", "无法使用这个音乐链接");
  if ((b.kind === "TEXT" || b.kind === "MUSIC_LINK") && assets.length)
    fail(422, "VALIDATION_FAILED", "此类型不能关联主文件", "mediaAssetIds");
  if (b.kind !== "MUSIC_LINK" && b.musicLinkId)
    fail(422, "VALIDATION_FAILED", "此类型不能关联音乐链接", "musicLinkId");
  if (publish) {
    if (b.kind === "TEXT" && !b.body.trim())
      fail(422, "VALIDATION_FAILED", "请输入正文", "body");
    if (b.kind === "IMAGE" && (assets.length < 1 || assets.length > 9))
      fail(422, "VALIDATION_FAILED", "图片作品需 1–9 张图片", "mediaAssetIds");
    if (["VIDEO", "AUDIO"].includes(b.kind) && assets.length !== 1)
      fail(422, "VALIDATION_FAILED", "请选择一个主媒体文件", "mediaAssetIds");
    if (b.kind === "MUSIC_LINK" && !music)
      fail(422, "VALIDATION_FAILED", "请先解析音乐链接", "musicLinkId");
    if (
      [...assets, ...(cover ? [cover] : [])].some(
        (a) => a.status === "FAILED" || a.status === "CREATED",
      )
    )
      fail(422, "ASSET_NOT_READY", "文件尚未完成或处理失败");
  }
  if (!b.title.trim()) fail(422, "VALIDATION_FAILED", "请输入标题", "title");
  Object.assign(w, {
    title: b.title.trim(),
    body: b.body,
    excerpt: markdownExcerpt(b.body, 280),
    assets,
    coverAsset: cover,
    musicLink: music?.value || null,
    updatedAt: iso(),
  });
}
function workInput(w: T.WorkDetail): T.WorkInput {
  return {
    kind: w.kind,
    title: w.title,
    body: w.body,
    mediaAssetIds: w.assets.map((a) => a.id),
    coverAssetId: w.coverAsset?.id || null,
    musicLinkId: w.musicLink?.id || null,
  };
}
function paginate<T>(db: Database, url: URL, list: T[], sessionId?: string) {
  const path = url.pathname,
    filter = JSON.stringify(
      [...url.searchParams]
        .filter(([key]) => !["cursor", "limit"].includes(key))
        .sort(),
    ),
    cursor = url.searchParams.get("cursor"),
    limit = Number(url.searchParams.get("limit") || 24);
  if (!Number.isInteger(limit) || limit < 1 || limit > 50)
    fail(400, "BAD_REQUEST", "分页数量需为 1–50");
  let offset = 0;
  if (cursor) {
    const c = db.cursors[cursor];
    if (!c || c.path !== path || c.filter !== filter)
      fail(400, "INVALID_CURSOR", "分页游标无效");
    offset = c.offset;
  }
  const identity = (value: T) =>
    typeof value === "string" ? value : (value as { id: string }).id;
  const cursorState = cursor
    ? (db.cursors[cursor] as (typeof db.cursors)[string] & { ids?: string[] })
    : undefined;
  const ids = cursorState?.ids || list.map(identity),
    values = new Map(list.map((value) => [identity(value), value]));
  const items = ids
      .slice(offset, offset + limit)
      .flatMap((id) => (values.has(id) ? [values.get(id)!] : [])),
    hasMore = offset + limit < ids.length;
  let nextCursor: string | null = null;
  if (hasMore) {
    nextCursor = crypto.randomUUID();
    db.cursors[nextCursor] = {
      path,
      filter,
      offset: offset + limit,
      session: sessionId,
      ...{ ids },
    };
  }
  return { items, nextCursor, hasMore };
}
export async function mockStoragePut(
  ticket: T.UploadTicket,
  file: Blob,
  signal?: AbortSignal,
  progress?: (v: number) => void,
) {
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  const db = read(),
    u = db.uploads[ticket.uploadId];
  if (!u || u.cancelled) fail(404, "UPLOAD_NOT_FOUND", "上传已取消");
  if (Date.parse(ticket.expiresAt) < Date.now())
    fail(410, "UPLOAD_EXPIRED", "上传票据过期，请重试");
  progress?.(10);
  await storeBlob(ticket.assetId, file);
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  const fresh = read();
  fresh.uploads[ticket.uploadId].received = file.size;
  if (!fresh.uploads[ticket.uploadId].complete)
    fresh.assets[ticket.assetId].status = "UPLOADED";
  save(fresh);
  progress?.(100);
}

async function dispatchMock(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const request =
    input instanceof Request
      ? input
      : new Request(
          new URL(
            input.toString(),
            globalThis.location?.origin || "http://localhost:5173",
          ),
          init,
        );
  const requestId = `req_${crypto.randomUUID()}`,
    url = new URL(request.url),
    path = url.pathname.replace(/^\/api\/v1/, "");
  const db = read();
  let status = 200;
  for (const a of db.accounts)
    if (a.avatarAssetId) a.user.avatarUrl = await blobUrl(a.avatarAssetId);
  const headers = new Headers({
    "Content-Type": "application/json",
    "X-Request-Id": requestId,
    "Cache-Control": "private, no-store",
  });
  try {
    if (request.signal.aborted) throw new DOMException("Aborted", "AbortError");
    const endpoint = operations.find(
      (o) => o.method === request.method && o.regex.test(path),
    );
    if (!endpoint) fail(404, "NOT_FOUND", "未定义的接口");
    const op = endpoint.operation as any,
      match = path.match(endpoint.regex)!,
      params = Object.fromEntries(
        endpoint.parameters.map((name, i) => [
          name,
          decodeURIComponent(match[i + 1]),
        ]),
      );
    let b: any;
    if (op.requestBody) {
      try {
        b = await request.json();
      } catch {
        fail(400, "BAD_REQUEST", "JSON 请求体无效");
      }
    }
    if (op.requestBody) {
      const errors = validateBody(
        op.requestBody.content["application/json"].schema,
        b,
      );
      if (errors.length)
        throw new Failure(422, "VALIDATION_FAILED", "请检查输入内容", errors);
    }
    if (
      request.method === "POST" &&
      path.startsWith("/auth/") &&
      (!csrf ||
        request.headers.get("X-CSRF-Token") !== csrf ||
        request.credentials !== "include")
    )
      fail(403, "CSRF_INVALID", "安全上下文已过期");
    if (request.method !== "GET" && consume("rate-limit"))
      throw new Failure(429, "RATE_LIMITED", "操作频繁，请稍后再试", [], 5);
    const idempotent = [
      "createWork",
      "createUpload",
      "createComment",
      "createCommentReply",
      "createReport",
    ].includes(op.operationId);
    const account = authenticate(
      db,
      request,
      op.security?.length > 0 &&
        !op.security.some((s: any) => Object.keys(s).length === 0) &&
        op.security.some((s: any) => s.bearerAuth),
    );
    if (path.startsWith("/admin/") && account?.user.role !== "ADMIN") {
      fail(403, "FORBIDDEN", "需要管理员权限");
    }
    const idemKey = `${account?.user.id}:${request.method}:${path}:${request.headers.get("Idempotency-Key")}`;
    if (idempotent) {
      const key = request.headers.get("Idempotency-Key");
      if (!key || !/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(key))
        fail(422, "VALIDATION_FAILED", "缺少有效的幂等键");
      const old = db.idempotency[idemKey];
      if (old) {
        if (old.body !== JSON.stringify(b))
          fail(409, "IDEMPOTENCY_CONFLICT", "同一意图的请求内容不同");
        return new Response(JSON.stringify({ data: old.data, requestId }), {
          status: old.status,
          headers,
        });
      }
    }
    let data: unknown;
    switch (op.operationId) {
      case "getCurrentGomoku":
      case "quickGomoku":
      case "createGomokuRoom":
      case "joinGomokuRoom":
      case "getGomokuRoom":
      case "placeGomokuMove":
      case "leaveGomokuRoom":
      case "connectGomokuRoom": {
        const user = requiredAccount(db, request).user;
        data = gomokuMock(
          (db.games ||= []),
          op.operationId,
          user,
          params.roomId,
          b,
          fail,
        );
        break;
      }
      case "createReport": {
        const a = requiredAccount(db, request);
        const reason = b.reason.trim();
        if (!reason) fail(422, "VALIDATION_FAILED", "请填写举报原因", "reason");
        const limits = (db.reportLimits ||= {});
        let limit = limits[a.user.id];
        if (!limit || limit.until <= Date.now())
          limit = limits[a.user.id] = { hits: 0, until: Date.now() + 3600000 };
        if (++limit.hits > 10)
          throw new Failure(429, "RATE_LIMITED", "请求过于频繁", [], 3600);
        const c =
          b.targetType === "COMMENT"
            ? db.comments.find((row) => row.id === b.targetId)
            : undefined;
        const w = db.works.find(
          (row) =>
            row.id === (b.targetType === "WORK" ? b.targetId : c?.workId) &&
            row.status === "PUBLISHED",
        );
        if (!w || (b.targetType === "COMMENT" && !c))
          fail(404, "REPORT_TARGET_NOT_FOUND", "可举报的公开内容不存在");
        const reports = (db.reports ||= []);
        if (
          reports.some(
            (row) =>
              row.reporterId === a.user.id &&
              row.targetType === b.targetType &&
              row.targetId === b.targetId &&
              row.status === "PENDING",
          )
        )
          fail(409, "REPORT_ALREADY_PENDING", "已有待处理举报");
        const row: NonNullable<Database["reports"]>[number] = {
          id: `report_${crypto.randomUUID()}`,
          reporterId: a.user.id,
          targetType: b.targetType,
          targetId: b.targetId,
          workId: w.id,
          reason,
          status: "PENDING",
          decision: null,
          resolution: null,
          createdAt: iso(),
          handledAt: null,
        };
        reports.push(row);
        data = reportView(db, row);
        status = 201;
        break;
      }
      case "listNotifications": {
        const a = requiredAccount(db, request),
          selected = url.searchParams.get("status") || "ALL";
        if (!["ALL", "UNREAD"].includes(selected))
          fail(400, "BAD_REQUEST", "通知状态无效");
        const normalized = new URL(url);
        normalized.searchParams.set("identity", a.user.id);
        normalized.searchParams.set("status", selected);
        data = paginate(
          db,
          normalized,
          (db.notifications || [])
            .filter(
              (row) =>
                row.recipientId === a.user.id &&
                (selected !== "UNREAD" || !row.readAt),
            )
            .sort(
              (a, b) =>
                b.createdAt.localeCompare(a.createdAt) ||
                b.id.localeCompare(a.id),
            )
            .map((row) => notificationView(db, row)),
        );
        break;
      }
      case "getUnreadCount": {
        const a = requiredAccount(db, request);
        data = {
          count: (db.notifications || []).filter(
            (row) => row.recipientId === a.user.id && !row.readAt,
          ).length,
        };
        break;
      }
      case "readNotification": {
        const a = requiredAccount(db, request),
          row = db.notifications?.find(
            (row) =>
              row.id === params.notificationId && row.recipientId === a.user.id,
          );
        if (!row) fail(404, "NOTIFICATION_NOT_FOUND", "通知不存在");
        row.readAt ||= iso();
        data = ack;
        break;
      }
      case "readAllNotifications": {
        const a = requiredAccount(db, request);
        for (const row of db.notifications || [])
          if (row.recipientId === a.user.id && !row.readAt) row.readAt = iso();
        data = ack;
        break;
      }
      case "getMyReport": {
        const a = requiredAccount(db, request),
          row = db.reports?.find(
            (row) => row.id === params.reportId && row.reporterId === a.user.id,
          );
        if (!row) fail(404, "REPORT_NOT_FOUND", "举报不存在");
        data = reportView(db, row);
        break;
      }
      case "listMyReports":
      case "listAdminReports": {
        const a = requiredAccount(db, request),
          selected = url.searchParams.get("status") || "",
          type = url.searchParams.get("targetType") || "";
        if (
          (selected &&
            !["PENDING", "RESOLVED", "DISMISSED"].includes(selected)) ||
          (type && !["WORK", "COMMENT"].includes(type))
        )
          fail(400, "BAD_REQUEST", "过滤值无效");
        const normalized = new URL(url);
        normalized.searchParams.set("identity", a.user.id);
        data = paginate(
          db,
          normalized,
          (db.reports || [])
            .filter(
              (row) =>
                (op.operationId === "listAdminReports" ||
                  row.reporterId === a.user.id) &&
                (!selected || row.status === selected) &&
                (!type || row.targetType === type),
            )
            .sort(
              (a, b) =>
                b.createdAt.localeCompare(a.createdAt) ||
                b.id.localeCompare(a.id),
            )
            .map((row) => reportView(db, row)),
        );
        break;
      }
      case "reviewReport": {
        const a = requiredAccount(db, request),
          row = db.reports?.find((row) => row.id === params.reportId);
        if (!row) fail(404, "REPORT_NOT_FOUND", "举报不存在");
        if (row.status !== "PENDING")
          fail(409, "REPORT_ALREADY_HANDLED", "该举报已经处理");
        const reason = b.reason.trim();
        if (!reason) fail(422, "VALIDATION_FAILED", "请填写操作原因", "reason");
        const target = reportView(db, row).target;
        if (b.decision === "DELETE") {
          if (!target) fail(409, "REPORT_TARGET_UNAVAILABLE", "内容已不可用");
          if (row.targetType === "WORK") {
            const w = db.works.find((w) => w.id === row.workId)!;
            version(request, w);
            removeWork(db, w.id);
            audit(db, a, "WORK_DELETED", "WORK", w.id, reason, requestId);
          } else {
            const c = db.comments.find((c) => c.id === row.targetId)!;
            removeComment(db, c);
            audit(db, a, "COMMENT_DELETED", "COMMENT", c.id, reason, requestId);
          }
        }
        if (b.decision === "CLOSE" && target)
          fail(409, "REPORT_TARGET_AVAILABLE", "内容仍然存在");
        row.status = b.decision === "DISMISS" ? "DISMISSED" : "RESOLVED";
        row.decision = b.decision;
        row.resolution = reason;
        row.handledAt = iso();
        notify(
          db,
          row.reporterId,
          null,
          row.status === "DISMISSED" ? "REPORT_DISMISSED" : "REPORT_RESOLVED",
          null,
          null,
          row.id,
        );
        audit(
          db,
          a,
          row.status === "DISMISSED" ? "REPORT_DISMISSED" : "REPORT_RESOLVED",
          "REPORT",
          row.id,
          reason,
          requestId,
        );
        data = reportView(db, row);
        break;
      }
      case "searchWorks": {
        const q = (url.searchParams.get("q") || "").trim();
        const kind = url.searchParams.get("kind") || "";
        if (
          Array.from(q).length > 100 ||
          (kind &&
            !["TEXT", "IMAGE", "VIDEO", "AUDIO", "MUSIC_LINK"].includes(kind))
        )
          fail(400, "BAD_REQUEST", "搜索条件无效");
        const normalized = new URL(url);
        if (q) normalized.searchParams.set("q", q);
        else normalized.searchParams.delete("q");
        if (!kind) normalized.searchParams.delete("kind");
        const rows = db.works
          .filter(
            (w) =>
              w.status === "PUBLISHED" &&
              (!kind || w.kind === kind) &&
              (!q ||
                w.title.toLowerCase().includes(q.toLowerCase()) ||
                w.body.toLowerCase().includes(q.toLowerCase())),
          )
          .sort(
            (a, b) =>
              (b.publishedAt || "").localeCompare(a.publishedAt || "") ||
              b.id.localeCompare(a.id),
          );
        data = paginate(
          db,
          normalized,
          await Promise.all(
            rows.map(async (w) => card(await detail(db, w, account))),
          ),
        );
        break;
      }
      case "recordVisit": {
        if (request.credentials !== "include")
          fail(403, "CSRF_INVALID", "访客登记需要 Cookie");
        const date = new Date(Date.now() + 8 * 3600000)
          .toISOString()
          .slice(0, 10);
        let visitor = localStorage.getItem("htw.mock.visitor");
        if (!visitor) {
          visitor = crypto.randomUUID();
          localStorage.setItem("htw.mock.visitor", visitor);
        }
        const visits = (db.visits ||= {});
        const visitors = (visits[date] ||= []);
        if (!visitors.includes(visitor)) visitors.push(visitor);
        data = { date };
        break;
      }
      case "getSiteActivity": {
        const today = new Date(Date.now() + 8 * 3600000)
          .toISOString()
          .slice(0, 10);
        const end = Date.parse(today + "T00:00:00Z");
        data = {
          timezone: "Asia/Shanghai",
          today,
          todayVisitors: db.visits?.[today]?.length || 0,
          days: Array.from({ length: 30 }, (_, i) => {
            const date = new Date(end - (29 - i) * 86400000)
              .toISOString()
              .slice(0, 10);
            return { date, visitors: db.visits?.[date]?.length || 0 };
          }),
        };
        break;
      }
      case "getCapabilities":
        data = capabilities;
        break;
      case "getCsrf":
        csrf = crypto.randomUUID();
        data = {
          csrfToken: csrf,
          expiresAt: new Date(Date.now() + 3600000).toISOString(),
        };
        break;
      case "register": {
        const email = b.email.trim().toLowerCase();
        if (db.accounts.some((a) => a.email === email))
          fail(
            409,
            "EMAIL_TAKEN",
            "邮箱已注册，请登录、继续验证或找回密码",
            "email",
          );
        if (db.accounts.some((a) => a.user.username === b.username))
          fail(409, "USERNAME_TAKEN", "用户名已被使用", "username");
        db.accounts.push({
          user: {
            ...demoUser,
            id: `user_${crypto.randomUUID()}`,
            username: b.username,
            displayName: b.displayName.trim(),
            bio: "",
            publishedWorkCount: 0,
            createdAt: iso(),
          },
          email,
          verified: false,
          settings: { ...defaultSettings },
          resent: Date.now(),
          attempts: 0,
        });
        passwords.set(email, b.password);
        status = 202;
        data = accepted;
        break;
      }
      case "verifyEmail": {
        const a = db.accounts.find(
          (a) => a.email === b.email.trim().toLowerCase(),
        );
        if (!a) fail(422, "VERIFICATION_CODE_INVALID", "验证码不正确", "code");
        if (!a.verified) {
          if (a.attempts >= 5)
            throw new Failure(
              429,
              "VERIFICATION_ATTEMPTS_EXCEEDED",
              "尝试次数过多，请重发验证码",
              [],
              60,
            );
          if (a.resent && Date.now() - a.resent > 600000)
            fail(410, "VERIFICATION_CODE_EXPIRED", "验证码已过期");
          if (b.code !== ((a.resendCount || 0) % 2 ? "654321" : "123456")) {
            a.attempts++;
            fail(422, "VERIFICATION_CODE_INVALID", "验证码不正确", "code");
          }
          a.verified = true;
        }
        data = ack;
        break;
      }
      case "resendVerification": {
        const a = db.accounts.find(
          (a) => a.email === b.email.trim().toLowerCase(),
        );
        if (a) {
          const wait = Math.ceil((a.resent + 60000 - Date.now()) / 1000);
          if (wait > 0)
            throw new Failure(429, "RATE_LIMITED", "请等待后重发", [], wait);
          a.resent = Date.now();
          a.attempts = 0;
          a.resendCount = (a.resendCount || 0) + 1;
        }
        status = 202;
        data = accepted;
        break;
      }
      case "login": {
        const a = db.accounts.find(
          (a) => a.email === b.email.trim().toLowerCase(),
        );
        if (!a || passwords.get(a.email) !== b.password)
          fail(401, "INVALID_CREDENTIALS", "邮箱或密码不正确");
        if (a.status === "BANNED") fail(403, "ACCOUNT_BANNED", "账号已被封禁");
        if (!a.verified) fail(403, "EMAIL_NOT_VERIFIED", "请先验证邮箱");
        localStorage.setItem(sessionKey, `${a.user.id}|${crypto.randomUUID()}`);
        data = session(db, a);
        break;
      }
      case "refreshSession": {
        const id = localStorage.getItem(sessionKey)?.split("|")[0],
          a = db.accounts.find((a) => a.user.id === id && a.verified);
        if (!a || a.status === "BANNED")
          fail(401, "REFRESH_INVALID", "没有可恢复的会话");
        data = session(db, a);
        break;
      }
      case "logout":
        localStorage.removeItem(sessionKey);
        data = ack;
        break;
      case "forgotPassword": {
        const email = b.email.trim().toLowerCase();
        resetCredential = db.accounts.some(
          (a) => a.email === email && a.verified,
        )
          ? { token: crypto.randomUUID(), email, expires: Date.now() + 1800000 }
          : undefined;
        status = 202;
        data = accepted;
        break;
      }
      case "resetPassword":
        if (!resetCredential || resetCredential.token !== b.token)
          fail(422, "RESET_TOKEN_INVALID", "重置凭证无效");
        if (resetCredential.expires < Date.now())
          fail(410, "RESET_TOKEN_EXPIRED", "重置凭证已过期");
        passwords.set(resetCredential.email, b.newPassword);
        resetCredential = undefined;
        localStorage.removeItem(sessionKey);
        tokens.clear();
        data = ack;
        break;
      case "changePassword": {
        const a = requiredAccount(db, request);
        if (passwords.get(a.email) !== b.currentPassword)
          fail(401, "INVALID_CREDENTIALS", "当前密码不正确", "currentPassword");
        passwords.set(a.email, b.newPassword);
        localStorage.removeItem(sessionKey);
        tokens.clear();
        data = ack;
        break;
      }
      case "getMe":
        data = me(db, requiredAccount(db, request));
        break;
      case "getAdminMe": {
        const a = requiredAccount(db, request);
        if (a.user.role !== "ADMIN") fail(403, "FORBIDDEN", "需要管理员权限");
        data = me(db, a);
        break;
      }
      case "listAdminUsers": {
        const q = (url.searchParams.get("q") || "").trim().toLowerCase();
        const state = url.searchParams.get("status") || "";
        const role = url.searchParams.get("role") || "";
        if (
          Array.from(q).length > 100 ||
          !["", "ACTIVE", "BANNED"].includes(state) ||
          !["", "USER", "ADMIN"].includes(role)
        )
          fail(400, "BAD_REQUEST", "搜索条件无效");
        const list = db.accounts
          .filter(
            (a) =>
              (!q ||
                [a.email, a.user.username, a.user.displayName, a.user.id].some(
                  (text) => text.toLowerCase().includes(q),
                )) &&
              (!state || (a.status || "ACTIVE") === state) &&
              (!role || a.user.role === role),
          )
          .map((a) => adminUserView(db, a))
          .sort(
            (a, b) =>
              b.createdAt.localeCompare(a.createdAt) ||
              b.id.localeCompare(a.id),
          );
        data = paginate(db, url, list);
        break;
      }
      case "listAdminAuditLogs": {
        const action = url.searchParams.get("action"),
          type = url.searchParams.get("targetType");
        const actor = url.searchParams.get("actorId"),
          target = url.searchParams.get("targetId");
        if (
          action &&
          ![
            "USER_BANNED",
            "USER_UNBANNED",
            "WORK_DELETED",
            "COMMENT_DELETED",
          ].includes(action)
        )
          fail(400, "BAD_REQUEST", "操作类型无效");
        if (type && !["USER", "WORK", "COMMENT"].includes(type))
          fail(400, "BAD_REQUEST", "目标类型无效");
        const list = (db.audits || [])
          .filter(
            (row) =>
              (!action || row.action === action) &&
              (!type || row.targetType === type) &&
              (!actor || row.actorId === actor) &&
              (!target || row.targetId === target),
          )
          .map((row) => ({
            ...row,
            actorName: publicUser(db, row.actorId).displayName,
          }))
          .sort(
            (a, b) =>
              b.createdAt.localeCompare(a.createdAt) ||
              b.id.localeCompare(a.id),
          );
        data = paginate(db, url, list);
        break;
      }
      case "listAdminWorks": {
        const q = (url.searchParams.get("q") || "").trim().toLowerCase();
        const owner = url.searchParams.get("ownerId") || "";
        const list = db.works
          .filter(
            (w) =>
              w.status === "PUBLISHED" &&
              (!owner || w.author.id === owner) &&
              (!q || w.id === q || w.title.toLowerCase().includes(q)),
          )
          .sort(
            (a, b) =>
              (b.publishedAt || "").localeCompare(a.publishedAt || "") ||
              b.id.localeCompare(a.id),
          );
        data = paginate(
          db,
          url,
          await Promise.all(
            list.map(async (w) => card(await detail(db, w, account))),
          ),
        );
        break;
      }
      case "listAdminComments": {
        const q = (url.searchParams.get("q") || "").trim().toLowerCase();
        const workId = url.searchParams.get("workId") || "",
          userId = url.searchParams.get("userId") || "";
        const list = db.comments
          .filter(
            (c) =>
              db.works.some(
                (w) => w.id === c.workId && w.status === "PUBLISHED",
              ) &&
              (!workId || c.workId === workId) &&
              (!userId || c.author.id === userId) &&
              (!q || c.id === q || c.body.toLowerCase().includes(q)),
          )
          .map((comment) => ({
            id: comment.id,
            workId: comment.workId,
            author: publicUser(db, comment.author.id),
            body: comment.body,
            createdAt: comment.createdAt,
            rootId: comment.rootId || null,
            replyCount: comment.rootId
              ? 0
              : db.comments.filter((row) => row.rootId === comment.id).length,
          }))
          .sort(
            (a, b) =>
              b.createdAt.localeCompare(a.createdAt) ||
              b.id.localeCompare(a.id),
          );
        data = paginate(db, url, list);
        break;
      }
      case "setAdminWorkFeatured": {
        const target = db.works.find(
          (w) => w.id === params.workId && w.status === "PUBLISHED",
        );
        if (!target) fail(404, "WORK_NOT_FOUND", "公开作品不存在");
        if (!b.reason.trim())
          fail(422, "VALIDATION_FAILED", "请填写操作原因", "reason");
        version(request, target);
        if (target.featured !== b.featured) {
          target.featured = b.featured;
          target.version++;
          target.updatedAt = iso();
          audit(
            db,
            requiredAccount(db, request),
            b.featured ? "WORK_FEATURED" : "WORK_UNFEATURED",
            "WORK",
            target.id,
            b.reason,
            requestId,
          );
        }
        headers.set("ETag", `"v${target.version}"`);
        data = await detail(db, target, account);
        break;
      }
      case "deleteAdminWork": {
        const target = db.works.find(
          (w) => w.id === params.workId && w.status === "PUBLISHED",
        );
        if (!target) fail(404, "WORK_NOT_FOUND", "公开作品不存在");
        if (!b.reason.trim())
          fail(422, "VALIDATION_FAILED", "请填写操作原因", "reason");
        version(request, target);
        removeWork(db, target.id);
        audit(
          db,
          requiredAccount(db, request),
          "WORK_DELETED",
          "WORK",
          target.id,
          b.reason,
          requestId,
        );
        data = ack;
        break;
      }
      case "deleteAdminComment": {
        const target = db.comments.find((c) => c.id === params.commentId);
        if (!target) fail(404, "COMMENT_NOT_FOUND", "评论不存在");
        if (
          !db.works.some(
            (w) => w.id === target.workId && w.status === "PUBLISHED",
          )
        )
          fail(404, "WORK_NOT_FOUND", "公开作品不存在");
        if (!b.reason.trim())
          fail(422, "VALIDATION_FAILED", "请填写操作原因", "reason");
        removeComment(db, target);
        audit(
          db,
          requiredAccount(db, request),
          "COMMENT_DELETED",
          "COMMENT",
          target.id,
          b.reason,
          requestId,
        );
        data = ack;
        break;
      }
      case "setAdminUserStatus": {
        const actor = requiredAccount(db, request);
        const target = db.accounts.find((a) => a.user.id === params.userId);
        if (!target) fail(404, "USER_NOT_FOUND", "用户不存在");
        if (!b.reason.trim())
          fail(422, "VALIDATION_FAILED", "请填写操作原因", "reason");
        if (b.status === "BANNED" && target.user.role === "ADMIN")
          fail(409, "ADMIN_PROTECTED", "不能封禁管理员账号");
        if ((target.status || "ACTIVE") !== b.status) {
          target.status = b.status;
          if (b.status === "BANNED") {
            for (const [token, entry] of tokens)
              if (entry.user === target.user.id) tokens.delete(token);
          }
          audit(
            db,
            actor,
            b.status === "BANNED" ? "USER_BANNED" : "USER_UNBANNED",
            "USER",
            target.user.id,
            b.reason,
            requestId,
          );
        }
        data = adminUserView(db, target);
        break;
      }
      case "updateMe": {
        const a = requiredAccount(db, request);
        if (b.displayName !== undefined) {
          if (!b.displayName.trim())
            fail(422, "VALIDATION_FAILED", "昵称不能为空", "displayName");
          a.user.displayName = b.displayName.trim();
        }
        if (b.bio !== undefined) a.user.bio = b.bio;
        if (b.avatarAssetId !== undefined) {
          const asset = b.avatarAssetId ? db.assets[b.avatarAssetId] : null;
          if (
            b.avatarAssetId &&
            (!asset ||
              asset.purpose !== "AVATAR" ||
              asset.status !== "READY" ||
              db.assetOwners[asset.id] !== a.user.id)
          )
            fail(422, "ASSET_NOT_READY", "头像尚不可用");
          a.avatarAssetId = b.avatarAssetId;
          a.user.avatarUrl = asset ? await blobUrl(asset.id) : null;
        }
        data = me(db, a);
        break;
      }
      case "getSettings":
        data = requiredAccount(db, request).settings;
        break;
      case "updateSettings": {
        const a = requiredAccount(db, request);
        Object.assign(a.settings, b);
        data = a.settings;
        break;
      }
      case "getUser": {
        if (!db.accounts.some((a) => a.user.id === params.userId))
          fail(404, "USER_NOT_FOUND", "用户不存在");
        data = publicUser(db, params.userId);
        break;
      }
      case "getFeed": {
        const featured = url.searchParams.get("featured") === "true";
        const cursor = url.searchParams.get("cursor");
        let sid = cursor ? db.cursors[cursor]?.session : undefined;
        if (cursor && !sid) fail(400, "INVALID_CURSOR", "游标无效");
        if (!sid) {
          sid = crypto.randomUUID();
          db.feeds[sid] = {
            ids: db.works
              .filter(
                (w) =>
                  w.status === "PUBLISHED" &&
                  (!featured || w.featured) &&
                  Date.parse(w.publishedAt!) <= Date.now(),
              )
              .sort(
                (a, b) =>
                  Date.parse(b.publishedAt!) - Date.parse(a.publishedAt!) ||
                  b.id.localeCompare(a.id),
              )
              .map((w) => w.id),
            expiresAt: new Date(Date.now() + 1800000).toISOString(),
          };
        }
        const feed = db.feeds[sid];
        if (
          !feed ||
          Date.parse(feed.expiresAt) < Date.now() ||
          consume("feed-expired")
        )
          fail(
            410,
            "FEED_SESSION_EXPIRED",
            "这次探索已过期，画面已保留，刷新后开始新的探索",
          );
        const cards = await Promise.all(
          feed.ids
            .map((id) =>
              db.works.find(
                (w) =>
                  w.id === id &&
                  w.status === "PUBLISHED" &&
                  (!featured || w.featured),
              ),
            )
            .filter((w): w is T.WorkDetail => !!w)
            .map(async (w) => card(await detail(db, w, account))),
        );
        data = {
          ...paginate(db, url, cards, sid),
          feedSession: { id: sid, expiresAt: feed.expiresAt },
        };
        break;
      }
      case "listUserWorks":
      case "listMyWorks":
      case "listMyBookmarks": {
        if (
          op.operationId === "listUserWorks" &&
          !db.accounts.some((a) => a.user.id === params.userId)
        )
          fail(404, "USER_NOT_FOUND", "用户不存在");
        const mine =
          op.operationId !== "listUserWorks"
            ? requiredAccount(db, request)
            : account;
        for (const w of db.works) await detail(db, w, mine);
        let list = db.works.filter((w) =>
          op.operationId === "listMyWorks"
            ? w.author.id === mine!.user.id
            : op.operationId === "listMyBookmarks"
              ? w.status === "PUBLISHED" &&
                db.bookmarks[w.id]?.includes(mine!.user.id)
              : w.status === "PUBLISHED" && w.author.id === params.userId,
        );
        const filter = url.searchParams.get("status");
        if (filter) list = list.filter((w) => w.status === filter);
        list.sort(
          (a, b) =>
            b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
        );
        if (op.operationId === "listMyBookmarks") {
          const order =
            db.bookmarkOrder?.[mine!.user.id] ||
            Object.keys(db.bookmarks).reverse();
          list.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
        }
        data = paginate(
          db,
          url,
          await Promise.all(
            list.map(async (w) => card(await detail(db, w, mine))),
          ),
        );
        break;
      }
      case "createWork": {
        const a = requiredAccount(db, request);
        const w: T.WorkDetail = {
          id: `work_${crypto.randomUUID()}`,
          kind: b.kind,
          status: "DRAFT",
          featured: false,
          version: 1,
          title: "",
          body: "",
          excerpt: "",
          author: a.user,
          cover: null,
          stats: { likeCount: 0, bookmarkCount: 0, commentCount: 0 },
          viewer: { liked: false, bookmarked: false, isOwner: true },
          assets: [],
          coverAsset: null,
          musicLink: null,
          createdAt: iso(),
          publishedAt: null,
          updatedAt: iso(),
          failureCode: null,
        };
        applyInput(db, w, b, a);
        db.works.unshift(w);
        data = await detail(db, w, a);
        status = 201;
        break;
      }
      case "getWork":
        if (consume("resource-404")) fail(404, "WORK_NOT_FOUND", "作品不存在");
        data = await detail(db, work(db, params.workId, account), account);
        break;
      case "updateWorkContent": {
        const account = requiredAccount(db, request);
        const target = work(db, params.workId, account);
        if (target.author.id !== account.user.id)
          fail(404, "WORK_NOT_FOUND", "作品不存在");
        version(request, target);
        if (target.status !== "PUBLISHED")
          fail(409, "WORK_NOT_EDITABLE", "只有已发布作品可修改公开内容");
        if (!b.title.trim())
          fail(422, "VALIDATION_FAILED", "标题不能为空", "title");
        if (target.kind === "TEXT" && !b.body.trim())
          fail(422, "VALIDATION_FAILED", "文字作品需要正文", "body");
        target.title = b.title.trim();
        target.body = b.body;
        target.version++;
        target.updatedAt = iso();
        headers.set("ETag", `"v${target.version}"`);
        data = await detail(db, target, account);
        break;
      }
      case "updateWork":
      case "publishWork":
      case "deleteWork": {
        const a = requiredAccount(db, request);
        const w = work(db, params.workId, a);
        owner(w, a);
        version(request, w);
        if (op.operationId === "deleteWork") {
          removeWork(db, w.id);
          data = ack;
          break;
        }
        if (op.operationId === "updateWork") {
          if (!["DRAFT", "FAILED"].includes(w.status))
            fail(409, "WORK_NOT_EDITABLE", "当前状态不能修改");
          applyInput(db, w, b, a);
          w.status = "DRAFT";
          w.failureCode = null;
          w.version++;
        } else if (["DRAFT", "FAILED"].includes(w.status)) {
          if (w.status === "FAILED")
            fail(409, "WORK_NOT_EDITABLE", "请先保存修正后的草稿");
          applyInput(db, w, workInput(w), a, true);
          w.status = [
            ...w.assets,
            ...(w.coverAsset ? [w.coverAsset] : []),
          ].every((a) => a.status === "READY")
            ? "PUBLISHED"
            : "PROCESSING";
          w.version++;
          if (w.status === "PUBLISHED") w.publishedAt = iso();
          else db.workReady[w.id] = Date.now() + 2000;
        }
        data = await detail(db, w, a);
        if (w.status === "PROCESSING") status = 202;
        break;
      }
      case "likeWork":
      case "unlikeWork":
      case "bookmarkWork":
      case "unbookmarkWork": {
        const a = requiredAccount(db, request),
          w = work(db, params.workId, a);
        if (w.status !== "PUBLISHED")
          fail(409, "WORK_NOT_PUBLISHED", "作品尚未发布");
        const like = op.operationId.toLowerCase().includes("like"),
          store = like ? db.likes : db.bookmarks;
        const values = (store[w.id] ||= []);
        const index = values.indexOf(a.user.id);
        if (request.method === "PUT" && index < 0) {
          values.push(a.user.id);
          if (!like) {
            db.bookmarkOrder ||= {};
            db.bookmarkOrder[a.user.id] = [
              w.id,
              ...(db.bookmarkOrder[a.user.id] || []).filter(
                (id) => id !== w.id,
              ),
            ];
            delete store[w.id];
            store[w.id] = values;
          }
          w.stats[like ? "likeCount" : "bookmarkCount"]++;
          notify(
            db,
            w.author.id,
            a.user.id,
            like ? "LIKE" : "BOOKMARK",
            w.id,
            null,
            null,
          );
        }
        if (request.method === "DELETE" && index >= 0) {
          if (!like && db.bookmarkOrder?.[a.user.id])
            db.bookmarkOrder[a.user.id] = db.bookmarkOrder[a.user.id].filter(
              (id) => id !== w.id,
            );
          values.splice(index, 1);
          w.stats[like ? "likeCount" : "bookmarkCount"] = Math.max(
            0,
            w.stats[like ? "likeCount" : "bookmarkCount"] - 1,
          );
        }
        data = {
          workId: w.id,
          liked: !!db.likes[w.id]?.includes(a.user.id),
          bookmarked: !!db.bookmarks[w.id]?.includes(a.user.id),
          likeCount: w.stats.likeCount,
          bookmarkCount: w.stats.bookmarkCount,
        };
        break;
      }
      case "listComments":
      case "createComment": {
        const w = work(db, params.workId, account);
        if (w.status !== "PUBLISHED")
          fail(409, "WORK_NOT_PUBLISHED", "作品尚未发布");
        if (op.operationId === "createComment") {
          const a = requiredAccount(db, request);
          if (!b.body.trim())
            fail(422, "VALIDATION_FAILED", "评论不能为空", "body");
          const c: T.Comment = {
            id: `comment_${crypto.randomUUID()}`,
            workId: w.id,
            author: publicUser(db, a.user.id),
            body: b.body.trim(),
            canDelete: true,
            createdAt: iso(),
            rootId: null,
            replyToId: null,
            replyTo: null,
            replyCount: 0,
          };
          db.comments.push(c);
          notify(db, w.author.id, a.user.id, "COMMENT", w.id, c.id, null);
          w.stats.commentCount++;
          data = c;
          status = 201;
        } else
          data = paginate(
            db,
            url,
            db.comments
              .filter((c) => c.workId === w.id && !c.rootId)
              .sort(
                (a, b) =>
                  a.createdAt.localeCompare(b.createdAt) ||
                  a.id.localeCompare(b.id),
              )
              .map((c) => commentView(db, c, account)),
          );
        break;
      }
      case "listCommentReplies":
      case "createCommentReply": {
        const target = db.comments.find((row) => row.id === params.commentId);
        if (!target) fail(404, "COMMENT_NOT_FOUND", "评论不存在");
        const w = work(db, target.workId, account);
        if (w.status !== "PUBLISHED")
          fail(409, "WORK_NOT_PUBLISHED", "作品尚未发布");
        if (op.operationId === "listCommentReplies") {
          if (target.rootId) fail(400, "BAD_REQUEST", "请使用一级评论读取回复");
          data = paginate(
            db,
            url,
            db.comments
              .filter((row) => row.rootId === target.id)
              .sort(
                (a, b) =>
                  a.createdAt.localeCompare(b.createdAt) ||
                  a.id.localeCompare(b.id),
              )
              .map((row) => commentView(db, row, account)),
          );
        } else {
          const actor = requiredAccount(db, request);
          if (!b.body.trim())
            fail(422, "VALIDATION_FAILED", "回复不能为空", "body");
          const row: T.Comment = {
            id: `comment_${crypto.randomUUID()}`,
            workId: w.id,
            author: publicUser(db, actor.user.id),
            body: b.body.trim(),
            canDelete: true,
            createdAt: iso(),
            rootId: target.rootId || target.id,
            replyToId: target.id,
            replyTo: publicUser(db, target.author.id),
            replyCount: 0,
          };
          db.comments.push(row);
          notify(
            db,
            target.author.id,
            actor.user.id,
            "REPLY",
            w.id,
            row.id,
            null,
          );
          w.stats.commentCount++;
          data = row;
          status = 201;
        }
        break;
      }
      case "deleteComment": {
        const a = requiredAccount(db, request),
          c = db.comments.find((c) => c.id === params.commentId);
        if (!c) fail(404, "COMMENT_NOT_FOUND", "评论不存在");
        const w = work(db, c.workId, a);
        if (a.user.id !== c.author.id && a.user.id !== w.author.id)
          fail(403, "FORBIDDEN", "无法删除此评论");
        if (w.status !== "PUBLISHED")
          fail(409, "WORK_NOT_PUBLISHED", "作品尚未发布");
        removeComment(db, c);
        data = ack;
        break;
      }
      case "createUpload": {
        const a = requiredAccount(db, request),
          rule = capabilities.uploadRules.find(
            (r) =>
              r.purpose === b.purpose &&
              r.allowedMimeTypes.includes(b.contentType),
          );
        if (!rule) fail(415, "UNSUPPORTED_MEDIA_TYPE", "不支持这个文件格式");
        if (b.sizeBytes > rule.maxBytes)
          fail(413, "FILE_TOO_LARGE", "文件超过大小限制");
        const id = crypto.randomUUID(),
          ticket: T.UploadTicket = {
            uploadId: `upload_${id}`,
            assetId: `asset_${id}`,
            uploadUrl: absolute(`/mock-storage/upload_${id}`),
            method: "PUT",
            headers: { "Content-Type": b.contentType },
            expiresAt: new Date(Date.now() + 900000).toISOString(),
            maxBytes: rule.maxBytes,
          };
        db.uploads[ticket.uploadId] = {
          ticket,
          input: b,
          owner: a.user.id,
          complete: false,
          cancelled: false,
          received: 0,
          readyAt: 0,
          fail: consume("asset-failed") || b.fileName.includes(".fail."),
        };
        db.assetOwners[ticket.assetId] = a.user.id;
        db.assets[ticket.assetId] = {
          id: ticket.assetId,
          purpose: b.purpose,
          mediaType: rule.mediaType,
          status: "CREATED",
          mimeType: b.contentType,
          sizeBytes: b.sizeBytes,
          url: null,
          thumbnailUrl: null,
          width: null,
          height: null,
          durationMs: null,
          failureCode: null,
          createdAt: iso(),
        };
        data = ticket;
        status = 201;
        break;
      }
      case "completeUpload":
      case "cancelUpload": {
        const a = requiredAccount(db, request),
          u = db.uploads[params.uploadId];
        if (!u || u.cancelled || u.owner !== a.user.id)
          fail(404, "UPLOAD_NOT_FOUND", "上传不存在");
        if (op.operationId === "cancelUpload") {
          if (u.complete)
            fail(409, "UPLOAD_ALREADY_COMPLETED", "文件已完成上传");
          u.cancelled = true;
          data = ack;
          break;
        }
        if (Date.parse(u.ticket.expiresAt) < Date.now())
          fail(410, "UPLOAD_EXPIRED", "上传票据已过期");
        if (u.received !== b.sizeBytes || u.received !== u.input.sizeBytes)
          fail(422, "VALIDATION_FAILED", "实际上传大小不符");
        if (!u.complete) {
          u.complete = true;
          u.readyAt = Date.now() + 2500;
          db.assets[u.ticket.assetId].status = "PROCESSING";
        }
        data = await assetView(db, db.assets[u.ticket.assetId]);
        status = 202;
        break;
      }
      case "getAsset": {
        const a = db.assets[params.assetId];
        const publicAsset =
          db.accounts.some(
            (account) => account.avatarAssetId === params.assetId,
          ) ||
          db.works.some(
            (w) =>
              w.status === "PUBLISHED" &&
              (w.assets.some((a) => a.id === params.assetId) ||
                w.coverAsset?.id === params.assetId),
          );
        if (!a || (!publicAsset && db.assetOwners[a.id] !== account?.user.id))
          fail(404, "ASSET_NOT_FOUND", "资源不存在");
        data = await assetView(db, a);
        break;
      }
      case "resolveMusicLink": {
        const a = requiredAccount(db, request),
          urls = b.input.match(/https:\/\/[^\s<>]+/g);
        if (!urls || urls.length !== 1)
          fail(
            400,
            "MUSIC_LINK_INVALID",
            "请输入包含一条 HTTPS 链接的分享文案",
          );
        let parsed: URL;
        try {
          parsed = new URL(urls[0]);
        } catch {
          fail(400, "MUSIC_LINK_INVALID", "音乐链接无效");
        }
        const sourceUrl = parsed.href;
        if (new URL(sourceUrl).username || new URL(sourceUrl).password)
          fail(400, "MUSIC_LINK_INVALID", "音乐链接无效");
        const value: T.MusicLink = {
          id: `music_${crypto.randomUUID()}`,
          provider:
            parsed.hostname === "music.163.com"
              ? "NETEASE"
              : ["open.spotify.com", "spotify.com"].includes(parsed.hostname)
                ? "SPOTIFY"
                : "OTHER",
          sourceUrl,
          title: null,
          artist: null,
          coverUrl: null,
          metadataStatus: "PARTIAL",
          playback: { mode: "EXTERNAL", embedUrl: null },
        };
        db.music[value.id] = { owner: a.user.id, value };
        data = value;
        break;
      }
      default:
        fail(500, "INTERNAL_ERROR", "Mock 未实现这个契约操作");
    }
    const schema =
      op.responses[String(status)].content["application/json"].schema;
    const envelope = { data, requestId };
    const check = validator(schema);
    if (!check(envelope))
      throw new Error(
        `Mock response violates ${op.operationId}: ${JSON.stringify(check.errors)}`,
      );
    if (data && typeof data === "object" && "version" in data)
      headers.set("ETag", `"v${data.version}"`);
    if (idempotent)
      db.idempotency[idemKey] = { body: JSON.stringify(b), status, data };
    save(db);
    return new Response(JSON.stringify(envelope), { status, headers });
  } catch (error) {
    save(db);
    if (error instanceof DOMException && error.name === "AbortError")
      throw error;
    if (!(error instanceof Failure)) {
      console.error(error);
      throw error;
    }
    if (error.retry) headers.set("Retry-After", String(error.retry));
    return new Response(
      JSON.stringify({
        code: error.code,
        message: error.message,
        requestId,
        details: error.details,
      }),
      { status: error.status, headers },
    );
  }
}
let mockFlight: Promise<unknown> = Promise.resolve();
export function mockFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const run = async () =>
    typeof navigator !== "undefined" && navigator.locks
      ? await navigator.locks.request("htw-mock-business", () =>
          dispatchMock(input, init),
        )
      : await dispatchMock(input, init);
  const response = mockFlight.then(run, run);
  mockFlight = response.catch(() => {});
  return response;
}
