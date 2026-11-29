import { test, expect, type Page } from "@playwright/test";

async function register(page: Page) {
  await page.goto("/register");
  await page.getByLabel("邮箱地址", { exact: true }).fill("countdown@example.test");
  await page.getByLabel("用户名", { exact: true }).fill("countdown_user");
  await page.getByLabel("昵称", { exact: true }).fill("倒计时用户");
  await page.getByLabel("密码", { exact: true }).fill("Countdown-password-123");
  await page.getByRole("button", { name: "创建账号", exact: true }).click();
  await expect(page).toHaveURL(/verify-email/);
}

test("注册跳转与刷新后保留验证码倒计时", async ({ page }) => {
  await register(page);
  await expect(page.getByRole("button", { name: /秒后可重新发送/ })).toBeDisabled();
  await page.reload();
  await expect(page.getByRole("button", { name: /秒后可重新发送/ })).toBeDisabled();
  await page.getByLabel("邮箱地址", { exact: true }).fill("other@example.test");
  await expect(page.getByRole("button", { name: "重新发送验证码", exact: true })).toBeEnabled();
  await page.getByLabel("邮箱地址", { exact: true }).fill("countdown@example.test");
  await expect(page.getByRole("button", { name: /秒后可重新发送/ })).toBeDisabled();
});

test("冷却结束后重发成功会再次计时并能跨刷新恢复", async ({ page }) => {
  await page.clock.install();
  await register(page);
  await page.clock.fastForward(61_000);
  await page.getByRole("button", { name: "重新发送验证码", exact: true }).click();
  await expect(page.getByText("请求已接受，请留意邮箱。", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /秒后可重新发送/ })).toBeDisabled();
  await page.reload();
  await expect(page.getByRole("button", { name: /秒后可重新发送/ })).toBeDisabled();
});
