import { test, expect } from "@playwright/test";
import { gameFits } from "./support";
test("贪吃蛇可匿名开始、暂停、失焦暂停与重开", async ({ page }) => {
  await page.goto("/games");
  await page.getByRole("link", { name: "单机贪吃蛇，开始游戏" }).click();
  await expect(page).toHaveTitle("贪吃蛇 · 世界在此");
  const field = page.getByLabel("贪吃蛇操作区域", { exact: true });
  await expect(field).toHaveAttribute("data-phase", "ready");
  for (const viewport of [
    { width: 1366, height: 768 },
    { width: 1280, height: 720 },
  ]) {
    await page.setViewportSize(viewport);
    await gameFits(page);
  }
  await page.getByRole("button", { name: "开始游戏", exact: true }).click();
  await field.press("ArrowUp");
  await field.press(" ");
  await expect(field).toHaveAttribute("data-phase", "paused");
  await page.getByRole("button", { name: "继续游戏", exact: true }).click();
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(field).toHaveAttribute("data-phase", "paused");
  await page.getByRole("button", { name: "重新开始", exact: true }).click();
  await expect(field).toHaveAttribute("data-phase", "ready");
  await page.setViewportSize({ width: 390, height: 844 });
  await gameFits(page);
  await page.getByText("规则与操作", { exact: true }).click();
  await gameFits(page);
  await page.getByText("规则与操作", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "向上", exact: true }),
  ).toBeInViewport();
  await page.getByRole("button", { name: "开始游戏", exact: true }).click();
  await page.getByRole("button", { name: "向上", exact: true }).click();
  await expect(field).toHaveAttribute("data-phase", "running");
});
