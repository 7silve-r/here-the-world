import { test, expect } from "@playwright/test";
import { login } from "./support";

test("从我的作品返回时保留筛选和滚动位置", async ({ page }) => {
  await login(page);
  await page.goto("/me/works?status=PUBLISHED");
  const card = page.locator(".grid-card").nth(6);
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await expect(page).toHaveURL(/\/works\/[^/]+$/);
  await page.getByRole("button", { name: "返回我的作品", exact: true }).click();
  await expect(page).toHaveURL(/\/me\/works\?status=PUBLISHED$/);
  await expect(page.getByRole("button", { name: "已发布", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
});

test("个人主页进入作品后返回原主页", async ({ page }) => {
  await login(page);
  await page.goto("/me/works?status=PUBLISHED");
  await page.locator(".grid-card").first().click();
  await page.locator('aside a[href^="/users/"]').click();
  const profile = page.url();
  expect(profile).toMatch(/\/users\/[^/]+$/);
  await page.locator(".grid-card").first().click();
  await page.getByRole("button", { name: "返回个人主页", exact: true }).click();
  await expect(page).toHaveURL(profile);
});

test("直接打开作品时提供作品墙回退", async ({ page }) => {
  await login(page);
  await page.goto("/me/works?status=PUBLISHED");
  const direct = await page.locator(".grid-card").first().getAttribute("href");
  await page.goto(direct!);
  await page.getByRole("button", { name: "返回作品墙", exact: true }).click();
  await expect(page).toHaveURL("http://localhost:15174/");
});
