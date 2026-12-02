import { test, expect } from "@playwright/test";
import { login } from "./support";

test("用户提交举报后管理员可核查驳回并保留审计", async ({ page }) => {
  await login(page);
  await page.goto("/works/work_01");
  await page.getByRole("button", { name: "举报作品", exact: true }).click();
  await page.getByLabel("举报原因", { exact: true }).fill("请核查该作品的内容");
  await page.getByRole("button", { name: "提交举报", exact: true }).click();
  await page.getByRole("link", { name: "查看举报进度", exact: true }).click();
  await expect(page.getByText("待处理", { exact: true })).toBeVisible();
  await page.evaluate(async () => {
    const path = "/src/api/client.ts";
    const client = await import(path);
    await client.api("logout");
    client.clearSession();
  });
  await page.goto("/login?returnTo=%2Fadmin%2Freports");
  await page.getByLabel("邮箱地址", { exact: true }).fill("admin@example.com");
  await page.getByLabel("密码", { exact: true }).fill("HelloWorld2026");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/reports$/);
  const card = page
    .locator(".report-card")
    .filter({ hasText: "请核查该作品的内容" });
  await card.getByRole("button", { name: "驳回举报", exact: true }).click();
  await page.getByLabel("操作原因", { exact: true }).fill("核查后未发现问题");
  await page.getByRole("button", { name: "确认处理", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByText("没有符合条件的举报。", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "操作记录", exact: true }).click();
  await expect(
    page.getByText("核查后未发现问题", { exact: true }),
  ).toBeVisible();
});

test("手机举报对话框可取消且内容按文本展示", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await page.goto("/works/work_01");
  await page.getByRole("button", { name: "举报作品", exact: true }).click();
  await page
    .getByLabel("举报原因", { exact: true })
    .fill("<img src=x onerror=alert(1)>核查");
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "举报作品", exact: true }).click();
  await page
    .getByLabel("举报原因", { exact: true })
    .fill("<img src=x onerror=alert(1)>核查");
  await page.getByRole("button", { name: "提交举报", exact: true }).click();
  await page.getByRole("link", { name: "查看举报进度", exact: true }).click();
  await expect(page.locator(".report-reason")).toHaveText(
    "举报原因：<img src=x onerror=alert(1)>核查",
  );
  await expect(page.locator(".report-card img")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
