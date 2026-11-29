import { test, expect } from "@playwright/test";

test("已注册的未验证邮箱有继续验证入口并保留邮箱", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("邮箱地址", { exact: true }).fill("pending@example.com");
  await page.getByLabel("用户名", { exact: true }).fill("another_user");
  await page.getByLabel("昵称", { exact: true }).fill("继续验证");
  await page.getByLabel("密码", { exact: true }).fill("HelloWorld2026");
  await page.getByRole("button", { name: "创建账号", exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByRole("link", { name: "继续验证邮箱", exact: false }).click();
  await expect(page).toHaveURL(/verify-email/);
  await expect(page.getByLabel("邮箱地址", { exact: true })).toHaveValue("pending@example.com");
});

test("未验证邮箱找回密码明确引导验证而不生成模拟重置链接", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByLabel("邮箱地址", { exact: true }).fill("pending@example.com");
  await page.getByRole("button", { name: "发送重置邮件", exact: true }).click();
  await expect(page.getByText(/如果该邮箱已完成验证/)).toBeVisible();
  await expect(page.getByRole("link", { name: "打开模拟重置邮件", exact: false })).toHaveCount(0);
  await page.getByRole("link", { name: "先验证邮箱", exact: false }).click();
  await expect(page.getByLabel("邮箱地址", { exact: true })).toHaveValue("pending@example.com");
  await expect(page.getByRole("button", { name: "重新发送验证码", exact: true })).toBeEnabled();
});
