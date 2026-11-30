import { beforeEach, expect, it } from "vitest";
import {
  acceptSession,
  api,
  clearSession,
  setTransport,
} from "../src/api/client";
import { mockFetch } from "./mocks/server";

beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  clearSession();
  setTransport(mockFetch);
  acceptSession(
    await api("login", {
      email: "world@example.com",
      password: "HelloWorld2026",
    }),
  );
});
const root = () =>
  api(
    "createComment",
    { body: "一级评论" },
    { params: { workId: "work_01" }, key: crypto.randomUUID() },
  );
const reply = (id: string, body = "二级回复", key = crypto.randomUUID()) =>
  api("createCommentReply", { body }, { params: { commentId: id }, key });

it("replies to replies share one root and do not enter the top-level page", async () => {
  const parent = await root(),
    first = await reply(parent.id),
    second = await reply(first.id);
  expect(second.rootId).toBe(parent.id);
  expect(second.replyToId).toBe(first.id);
  const comments = await api("listComments", undefined, {
    params: { workId: parent.workId },
  });
  expect(comments.items).toHaveLength(1);
  expect(comments.items[0].replyCount).toBe(2);
  const replies = await api("listCommentReplies", undefined, {
    params: { commentId: parent.id },
  });
  expect(new Set(replies.items.map((row) => row.id))).toEqual(
    new Set([first.id, second.id]),
  );
  await expect(
    api("listCommentReplies", undefined, { params: { commentId: first.id } }),
  ).rejects.toMatchObject({ status: 400 });
});

it("reply deletion preserves its siblings and clears the reply target", async () => {
  const parent = await root(),
    first = await reply(parent.id),
    second = await reply(first.id);
  await api("deleteComment", undefined, { params: { commentId: first.id } });
  const replies = await api("listCommentReplies", undefined, {
    params: { commentId: parent.id },
  });
  expect(replies.items).toHaveLength(1);
  expect(replies.items[0]).toMatchObject({
    id: second.id,
    rootId: parent.id,
    replyToId: null,
    replyTo: null,
  });
  await api("deleteComment", undefined, { params: { commentId: parent.id } });
  expect(
    (await api("getWork", undefined, { params: { workId: parent.workId } }))
      .stats.commentCount,
  ).toBe(0);
  await expect(reply(second.id)).rejects.toMatchObject({ status: 404 });
});

it("pagination is bound to the root and duplicate submissions return the original reply", async () => {
  const parent = await root(),
    key = crypto.randomUUID();
  const first = await reply(parent.id, "重试", key);
  expect((await reply(parent.id, "重试", key)).id).toBe(first.id);
  await reply(parent.id, "回复二");
  await reply(parent.id, "回复三");
  const page = await api("listCommentReplies", undefined, {
    params: { commentId: parent.id },
    query: { limit: 2 },
  });
  expect(page.hasMore).toBe(true);
  const next = await api("listCommentReplies", undefined, {
    params: { commentId: parent.id },
    query: { limit: 2, cursor: page.nextCursor! },
  });
  expect(
    new Set([...page.items, ...next.items].map((row) => row.id)).size,
  ).toBe(3);
  const other = await root();
  await expect(
    api("listCommentReplies", undefined, {
      params: { commentId: other.id },
      query: { cursor: page.nextCursor! },
    }),
  ).rejects.toMatchObject({ code: "INVALID_CURSOR" });
});

it("administrator deletion uses the same thread cleanup and records one operation", async () => {
  const parent = await root(),
    first = await reply(parent.id);
  await reply(first.id);
  acceptSession(
    await api("login", {
      email: "admin@example.com",
      password: "HelloWorld2026",
    }),
  );
  const comments = await api("listAdminComments", undefined, {
    query: { q: parent.id },
  });
  expect(comments.items[0].replyCount).toBe(2);
  await api(
    "deleteAdminComment",
    { reason: "管理删除整组评论" },
    { params: { commentId: parent.id } },
  );
  expect(
    (
      await api("listComments", undefined, {
        params: { workId: parent.workId },
      })
    ).items,
  ).toHaveLength(0);
  const logs = await api("listAdminAuditLogs", undefined, {
    query: { targetId: parent.id },
  });
  expect(logs.items).toHaveLength(1);
});
