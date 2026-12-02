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
afterEach(() => vi.unstubAllGlobals());
async function login(email = "world@example.com") {
  const session = await api("login", { email, password: "HelloWorld2026" });
  acceptSession(session);
  return session;
}
const body = {
  targetType: "WORK" as const,
  targetId: "work_01",
  reason: "请核查这条内容",
};

it("deduplicates pending reports and exposes the result only to the reporter", async () => {
  await login();
  const key = crypto.randomUUID();
  const report = await api("createReport", body, { key });
  expect((await api("createReport", body, { key })).id).toBe(report.id);
  await expect(
    api("createReport", body, { key: crypto.randomUUID() }),
  ).rejects.toMatchObject({ code: "REPORT_ALREADY_PENDING" });
  await login("yu@example.com");
  await expect(
    api("getMyReport", undefined, { params: { reportId: report.id } }),
  ).rejects.toMatchObject({ status: 404 });
  await expect(api("listAdminReports")).rejects.toMatchObject({ status: 403 });
  await login("admin@example.com");
  const reviewed = await api(
    "reviewReport",
    { decision: "DISMISS", reason: "核查无问题" },
    { params: { reportId: report.id } },
  );
  expect(reviewed.status).toBe("DISMISSED");
  await expect(
    api(
      "reviewReport",
      { decision: "DISMISS", reason: "重复处理" },
      { params: { reportId: report.id } },
    ),
  ).rejects.toMatchObject({ code: "REPORT_ALREADY_HANDLED" });
  await login();
  expect(
    (await api("getMyReport", undefined, { params: { reportId: report.id } }))
      .resolution,
  ).toBe("核查无问题");
  expect(
    (await api("createReport", body, { key: crypto.randomUUID() })).id,
  ).not.toBe(report.id);
});

it("checks versions before deletion and keeps report history without deleted content", async () => {
  await login();
  const report = await api("createReport", body, { key: crypto.randomUUID() });
  await login("admin@example.com");
  await expect(
    api(
      "reviewReport",
      { decision: "DELETE", reason: "处理内容" },
      { params: { reportId: report.id }, version: report.target!.version + 1 },
    ),
  ).rejects.toMatchObject({ status: 412 });
  const done = await api(
    "reviewReport",
    { decision: "DELETE", reason: "处理内容" },
    { params: { reportId: report.id }, version: report.target!.version },
  );
  expect(done.status).toBe("RESOLVED");
  expect(done.target).toBeNull();
  const logs = await api("listAdminAuditLogs", undefined, {
    query: { targetId: report.id },
  });
  expect(logs.items[0].action).toBe("REPORT_RESOLVED");
});
