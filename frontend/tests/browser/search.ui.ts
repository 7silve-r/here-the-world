import { test, expect } from "@playwright/test";

test("公开搜索可筛选类型并保留地址栏条件", async ({ page }) => {
  await page.goto("/search");
  await expect(page).toHaveTitle("搜索作品 · 世界在此");
  await expect(page.locator(".grid-card").first()).toBeVisible();
  await page.getByLabel("搜索内容", { exact: true }).fill("QP 的布丁时间");
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  await expect(page.locator(".grid-card h3").first()).toHaveText(
    "QP 的布丁时间",
  );
  await page.reload();
  await expect(page.getByLabel("搜索内容", { exact: true })).toHaveValue(
    "QP 的布丁时间",
  );
  await page.getByLabel("搜索内容", { exact: true }).fill("");
  await page.getByLabel("作品类型", { exact: true }).selectOption("TEXT");
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  await expect(page).toHaveURL(/kind=TEXT/);
  await expect(page.locator(".grid-card").first()).toBeVisible();
  for (const art of await page.locator(".grid-card .artwork").all())
    await expect(art).toHaveClass(/art-text/);
});

test("手机搜索支持空结果且不横向溢出", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/search?q=not-found-unique-query");
  await expect(
    page.getByText("没有找到符合条件的作品，换个关键词试试。", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
