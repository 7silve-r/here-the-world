import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  acceptSession,
  api,
  clearSession,
  setTransport,
} from "../src/api/client";
import { mockFetch } from "./mocks/server";

beforeEach(() => {
  vi.stubGlobal("window", new EventTarget());
  localStorage.clear();
  sessionStorage.clear();
  clearSession();
  setTransport(mockFetch);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
async function login(email = "world@example.com") {
  const session = await api("login", { email, password: "HelloWorld2026" });
  acceptSession(session);
  return session;
}

it("hides bookmark identity, scopes recipients, and merges repeated likes", async () => {
  const owner = await login();
  const draft = await api(
    "createWork",
    {
      kind: "TEXT",
      title: "通知测试",
      body: "正文",
      mediaAssetIds: [],
      coverAssetId: null,
      musicLinkId: null,
    },
    { key: crypto.randomUUID() },
  );
  const work = await api("publishWork", undefined, {
    params: { workId: draft.id },
    version: draft.version,
  });
  const actor = await login("yu@example.com");
  await api("likeWork", undefined, { params: { workId: work.id } });
  await api("bookmarkWork", undefined, { params: { workId: work.id } });
  await api("likeWork", undefined, { params: { workId: work.id } });
  await login();
  const list = await api("listNotifications");
  expect(list.items).toHaveLength(2);
  expect(list.items.find((n) => n.type === "LIKE")?.actor?.id).toBe(
    actor.user.id,
  );
  expect(list.items.find((n) => n.type === "BOOKMARK")?.actor).toBeNull();
  const id = list.items.find((n) => n.type === "LIKE")!.id;
  await api("readNotification", undefined, { params: { notificationId: id } });
  const readAt = (await api("listNotifications")).items.find(
    (n) => n.id === id,
  )!.readAt;
  await api("readNotification", undefined, { params: { notificationId: id } });
  expect(
    (await api("listNotifications")).items.find((n) => n.id === id)!.readAt,
  ).toBe(readAt);
  await login("yu@example.com");
  await expect(
    api("readNotification", undefined, { params: { notificationId: id } }),
  ).rejects.toMatchObject({ status: 404 });
  await api("unlikeWork", undefined, { params: { workId: work.id } });
  await api("likeWork", undefined, { params: { workId: work.id } });
  await login();
  expect((await api("getUnreadCount")).count).toBe(1);
  await api("readAllNotifications");
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 601000);
  await login("yu@example.com");
  await api("unlikeWork", undefined, { params: { workId: work.id } });
  await api("likeWork", undefined, { params: { workId: work.id } });
  await login();
  expect((await api("getUnreadCount")).count).toBe(1);
  expect((await api("listNotifications")).items).toHaveLength(2);
  expect(owner.user.id).not.toBe(actor.user.id);
});

it("matches backend pagination errors for notifications and search", async () => {
  await login();
  for (const limit of [0, -1, 51, 1.5]) {
    await expect(
      api("listNotifications", undefined, { query: { limit } }),
    ).rejects.toMatchObject({ status: 400, code: "BAD_REQUEST" });
    await expect(
      api("searchWorks", undefined, { query: { limit } }),
    ).rejects.toMatchObject({ status: 400, code: "BAD_REQUEST" });
  }
});

it("routes replies to the target author and keeps unavailable targets explicit", async () => {
  await login();
  const work = await api("getWork", undefined, {
    params: { workId: "work_01" },
  });
  const root = await api(
    "createComment",
    { body: "一级评论" },
    { params: { workId: work.id }, key: crypto.randomUUID() },
  );
  await login("yu@example.com");
  const reply = await api(
    "createCommentReply",
    { body: "回复" },
    { params: { commentId: root.id }, key: crypto.randomUUID() },
  );
  await login();
  const notification = (await api("listNotifications")).items.find(
    (row) => row.commentId === reply.id,
  )!;
  expect(notification.type).toBe("REPLY");
  expect(notification.targetAvailable).toBe(true);
  await api("deleteComment", undefined, { params: { commentId: root.id } });
  expect(
    (await api("listNotifications")).items.find(
      (row) => row.id === notification.id,
    )?.targetAvailable,
  ).toBe(false);
  await api("readAllNotifications");
  expect(
    (await api("listNotifications", undefined, { query: { status: "UNREAD" } }))
      .items,
  ).toHaveLength(0);
});
