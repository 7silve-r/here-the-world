import { beforeEach, expect, it } from "vitest";
import {
  acceptSession,
  api,
  clearSession,
  onIdentityChange,
  setTransport,
} from "../src/api/client";
import { mockFetch } from "./mocks/server";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  clearSession();
  setTransport(mockFetch);
});

it("ordinary accounts cannot enter administrative endpoints", async () => {
  const session = await api("login", {
    email: "world@example.com",
    password: "HelloWorld2026",
  });
  acceptSession(session);
  await expect(api("getAdminMe")).rejects.toMatchObject({
    status: 403,
    code: "FORBIDDEN",
  });
});

it("administrators share the normal profile and work interfaces", async () => {
  const session = await api("login", {
    email: "admin@example.com",
    password: "HelloWorld2026",
  });
  acceptSession(session);
  expect((await api("getAdminMe")).role).toBe("ADMIN");
  expect((await api("getMe")).id).toBe(session.user.id);
  const work = await api(
    "createWork",
    {
      kind: "TEXT",
      title: "管理员作品",
      body: "普通发作品流程",
      mediaAssetIds: [],
      coverAssetId: null,
      musicLinkId: null,
    },
    { key: crypto.randomUUID() },
  );
  expect(work.author.role).toBe("ADMIN");
});

it("a role change invalidates cached identity data", async () => {
  const session = await api("login", {
    email: "world@example.com",
    password: "HelloWorld2026",
  });
  acceptSession(session);
  let changes = 0;
  const unsubscribe = onIdentityChange(() => changes++);
  try {
    acceptSession({ ...session, user: { ...session.user, role: "ADMIN" } });
    expect(changes).toBe(1);
    acceptSession({ ...session, user: { ...session.user, role: "ADMIN" } });
    expect(changes).toBe(1);
  } finally {
    unsubscribe();
  }
});

it("administrators can search, ban and unban normal accounts", async () => {
  acceptSession(
    await api("login", {
      email: "admin@example.com",
      password: "HelloWorld2026",
    }),
  );
  const page = await api("listAdminUsers", undefined, {
    query: { q: "yu@example.com" },
  });
  expect(page.items).toHaveLength(1);
  const user = page.items[0];
  const banned = await api(
    "setAdminUserStatus",
    { status: "BANNED", reason: "排查异常" },
    { params: { userId: user.id } },
  );
  expect(banned.status).toBe("BANNED");
  expect(
    (
      await api(
        "setAdminUserStatus",
        { status: "ACTIVE", reason: "排查完成" },
        { params: { userId: user.id } },
      )
    ).status,
  ).toBe("ACTIVE");
  await expect(
    api(
      "setAdminUserStatus",
      { status: "BANNED", reason: "测试保护" },
      { params: { userId: "user_admin" } },
    ),
  ).rejects.toMatchObject({ code: "ADMIN_PROTECTED" });
});

it("content management requires a current version and keeps drafts private", async () => {
  acceptSession(
    await api("login", {
      email: "admin@example.com",
      password: "HelloWorld2026",
    }),
  );
  const draft = await api(
    "createWork",
    {
      kind: "TEXT",
      title: "私有管理草稿",
      body: "正文",
      mediaAssetIds: [],
      coverAssetId: null,
      musicLinkId: null,
    },
    { key: crypto.randomUUID() },
  );
  expect(
    (await api("listAdminWorks", undefined, { query: { q: draft.id } })).items,
  ).toHaveLength(0);
  await expect(
    api(
      "deleteAdminWork",
      { reason: "测试" },
      { params: { workId: draft.id }, version: draft.version },
    ),
  ).rejects.toMatchObject({ status: 404 });
  const work = (await api("listAdminWorks")).items[0];
  await expect(
    api(
      "deleteAdminWork",
      { reason: "测试" },
      { params: { workId: work.id }, version: work.version + 1 },
    ),
  ).rejects.toMatchObject({ status: 412 });
  const comment = await api(
    "createComment",
    { body: "管理删除测试" },
    { params: { workId: work.id }, key: crypto.randomUUID() },
  );
  await api(
    "deleteAdminComment",
    { reason: "清理测试" },
    { params: { commentId: comment.id } },
  );
  expect(
    (
      await api("listAdminComments", undefined, { query: { workId: work.id } })
    ).items.some((row) => row.id === comment.id),
  ).toBe(false);
  await api(
    "deleteAdminWork",
    { reason: "清理测试" },
    { params: { workId: work.id }, version: work.version },
  );
  await expect(
    api("getWork", undefined, { params: { workId: work.id } }),
  ).rejects.toMatchObject({ status: 404 });
});

it("audit records expose reasons and identifiers after deletion", async () => {
  acceptSession(
    await api("login", {
      email: "admin@example.com",
      password: "HelloWorld2026",
    }),
  );
  const work = (await api("listAdminWorks")).items[0];
  await api(
    "deleteAdminWork",
    { reason: "<script>这是纯文本</script>" },
    { params: { workId: work.id }, version: work.version },
  );
  const logs = await api("listAdminAuditLogs", undefined, {
    query: { targetId: work.id, action: "WORK_DELETED" },
  });
  expect(logs.items).toHaveLength(1);
  expect(logs.items[0]).toMatchObject({
    action: "WORK_DELETED",
    targetId: work.id,
    actorId: "user_admin",
    reason: "<script>这是纯文本</script>",
  });
  expect(logs.items[0]).not.toHaveProperty("email");
});
