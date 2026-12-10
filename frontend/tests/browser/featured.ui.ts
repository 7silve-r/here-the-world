import { test, expect } from "@playwright/test";

test("管理员设置精华后可在作品墙筛选，返回与刷新保留筛选", async ({ page }) => {
  await page.goto("/login?returnTo=%2Fadmin%2Fworks");
  await page.getByLabel("邮箱地址", { exact: true }).fill("admin@example.com");
  await page.getByLabel("密码", { exact: true }).fill("HelloWorld2026");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/works$/);
  const work = page
    .locator(".admin-content-card")
    .filter({
      has: page.getByRole("button", { name: "设为精华", exact: true }),
    })
    .first();
  const title = await work.locator("h3").innerText();
  await work.getByRole("button", { name: "设为精华", exact: true }).click();
  await page.getByLabel("操作原因", { exact: true }).fill("系列作品精选");
  await page.getByRole("button", { name: "确认设为精华", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const updated = page
    .locator(".admin-content-card")
    .filter({ hasText: title });
  await expect(
    updated.getByRole("button", { name: "取消精华", exact: true }),
  ).toBeVisible();
  await updated.locator("h3 a").click();
  await expect(page.locator(".page-heading .featured-badge")).toHaveText(
    "精华",
  );
  await page.goto("/");
  await page.getByRole("button", { name: "精华作品", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "精华作品", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const path = "/src/feed/provider.ts";
        const { wallMemory } = await import(path);
        return (
          wallMemory.loaded &&
          Object.keys(wallMemory.items).length > 0 &&
          Object.values(wallMemory.items).every((work: any) => work.featured)
        );
      }),
    )
    .toBe(true);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "精华作品", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("button", { name: "精华作品", exact: true }),
  ).toBeInViewport();
  await page.screenshot({
    path: test.info().outputPath("featured-wall-mobile.png"),
  });
});
