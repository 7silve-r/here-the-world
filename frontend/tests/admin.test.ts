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
