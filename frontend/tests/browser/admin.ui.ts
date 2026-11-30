import { test, expect } from "@playwright/test";
import { login, textDraft } from "./support";

async function adminLogin(page: Parameters<typeof login>[0]) {
  await page.goto("/login?returnTo=%2Fadmin");
  await page.getByLabel("邮箱地址", { exact: true }).fill("admin@example.com");
  await page.getByLabel("密码", { exact: true }).fill("HelloWorld2026");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

test("管理员展示身份徽标并照常保存作品", async ({ page }) => {
  await adminLogin(page);
  await expect(page.locator(".admin-heading .user-name__badge")).toHaveText(
    "管理员",
  );
  await textDraft(page, "管理员的日常作品");
  await page.getByRole("button", { name: "保存草稿", exact: true }).click();
  await expect(page).toHaveURL(/\/publish\/[^/]+$/);
  await page.goto("/users/user_admin");
  await expect(page.locator("h1 .user-name__badge")).toHaveText("管理员");
  await expect(page.getByText("管理员的日常作品")).toHaveCount(0);
  await page.goto("/me/works?status=DRAFT");
  await expect(
    page.getByText("管理员的日常作品", { exact: true }),
  ).toBeVisible();
});

test("普通用户直接进入管理页面会被拒绝", async ({ page }) => {
  await login(page);
  await page.goto("/admin");
  await expect(page.getByText("需要管理员权限", { exact: true })).toBeVisible();
  await expect(page.locator(".admin-panel")).toHaveCount(0);
  await page.goto("/users/user_lin");
  await expect(page.locator("h1 .user-name__badge")).toHaveCount(0);
});
