import { test as base, expect, type Page, type APIRequestContext } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
export const test = base.extend<{ capture: void }>({
  capture: [async ({ page }, use, info) => {
    const samples: { status: number; [key: string]: unknown }[] = [];
    const pending: Promise<void>[] = [];
    page.on("response", response => {
      const url = new URL(response.url());
      if (!url.pathname.startsWith("/api/v1/") || !response.headers()["content-type"]?.includes("application/json")) return;
      pending.push((async () => {
        try {
          samples.push({ method: response.request().method(), path: url.pathname, status: response.status(),
            body: await response.json(), etag: response.headers().etag || null });
        } catch { /* Navigation can cancel an unfinished response body. */ }
      })());
    });
    await use();
    await Promise.allSettled(pending);
    const folder = new URL("../test-results/", import.meta.url);
    await mkdir(fileURLToPath(folder), { recursive: true });
    await writeFile(new URL(`responses-${info.testId.replace(/[^A-Za-z0-9_-]/g, "_")}.json`, folder), JSON.stringify(samples));
    await info.attach("real-responses", { body: Buffer.from(JSON.stringify(samples)), contentType: "application/json" });
    expect(samples.filter(s => s.status >= 500)).toEqual([]);
  }, { auto: true }],
});
export { expect };
export const password = "E2e-password-123";

export async function mail(request: APIRequestContext, email: string, purpose: "verify" | "reset") {
  const root = process.env.E2E_MAILPIT_URL || "http://127.0.0.1:8025";
  if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(root)) throw new Error("Use a local Mailpit server");
  let text = "";
  await expect.poll(async () => {
    const response = await request.get(`${root}/api/v1/search`, { params: { query: `to:${email}` } });
    for (const message of (await response.json()).messages || []) {
      const detail = await (await request.get(`${root}/api/v1/message/${message.ID}`)).json();
      const body = detail.Text || "";
      if (purpose === "verify" ? /\d{6}/.test(body) : body.includes("#token=")) { text = body; return true; }
    }
    return false;
  }, { timeout: 20_000 }).toBe(true);
  return text;
}

export async function register(page: Page, request: APIRequestContext) {
  const username = `e2e_${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
  const email = `${username}@example.test`;
  await page.goto("/register");
  await page.getByLabel("邮箱地址", { exact: true }).fill(email);
  await page.getByLabel("用户名", { exact: true }).fill(username);
  await page.getByLabel("昵称", { exact: true }).fill("联调用户");
  await page.getByLabel("密码", { exact: true }).fill(password);
  await page.getByRole("button", { name: "创建账号", exact: true }).click();
  await expect(page).toHaveURL(/verify-email/);
  const code = (await mail(request, email, "verify")).match(/\d{6}/)![0];
  await page.getByLabel("邮箱验证码", { exact: true }).fill(code);
  await page.getByRole("button", { name: "验证邮箱", exact: true }).click();
  await expect(page).toHaveURL(/login/);
  await login(page, email, password);
  return email;
}

export async function login(page: Page, email: string, value: string) {
  await page.goto("/login");
  await page.getByLabel("邮箱地址", { exact: true }).fill(email);
  await page.getByLabel("密码", { exact: true }).fill(value);
  const done = page.waitForResponse(r => r.url().endsWith("/api/v1/auth/login") && r.status() === 200);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await done;
  await expect(page).not.toHaveURL(/\/login/);
}
