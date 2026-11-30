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

test("管理员查询用户并填写原因完成封禁解封", async ({ page }) => {
  await adminLogin(page);
  await page.getByRole("link", { name: "用户管理", exact: true }).click();
  await page.getByLabel("搜索用户", { exact: true }).fill("yu@example.com");
  await page.getByRole("button", { name: "查询", exact: true }).click();
  await expect(
    page.getByRole("cell", { name: "yu@example.com 已验证" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "封禁", exact: true }).click();
  await page.getByLabel("操作原因", { exact: true }).fill("浏览器测试排查异常");
  await page.getByRole("button", { name: "确认封禁", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("cell", { name: "已封禁", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "解封", exact: true }).click();
  await page.getByLabel("操作原因", { exact: true }).fill("浏览器测试排查完成");
  await page.getByRole("button", { name: "确认解封", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("cell", { name: "正常", exact: true }),
  ).toBeVisible();
});

test("管理员确认删除公开评论和作品，取消操作保留作品", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/works/work_01");
  await page
    .getByLabel("评论内容", { exact: true })
    .fill("浏览器管理删除测试评论");
  await page.getByRole("button", { name: "发布评论" }).click();
  await expect(
    page.getByText("浏览器管理删除测试评论", { exact: true }),
  ).toBeVisible();
  await page.goto("/admin/comments");
  const comment = page.locator(".admin-content-card").first();
  const body = await comment.locator(".admin-comment-body").innerText();
  await comment.getByRole("button", { name: "删除评论", exact: true }).click();
  await page.getByLabel("操作原因", { exact: true }).fill("清理违规评论");
  await page.getByRole("button", { name: "确认删除评论", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.locator(".admin-comment-body").filter({ hasText: body }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "作品管理", exact: true }).click();
  const work = page.locator(".admin-content-card").first();
  const title = await work.locator("h3").innerText();
  await work.getByRole("button", { name: "删除作品", exact: true }).click();
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(work.locator("h3")).toHaveText(title);
  await work.getByRole("button", { name: "删除作品", exact: true }).click();
  await page.getByLabel("操作原因", { exact: true }).fill("清理违规作品");
  await page.getByRole("button", { name: "确认删除作品", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.locator(".admin-content-card h3").filter({ hasText: title }),
  ).toHaveCount(0);
});
