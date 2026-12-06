import { test, expect } from "@playwright/test";
import { gameFits } from "./support";
test("俄罗斯方块可匿名操作、直接落底、暂停与手机控制", async ({ page }) => {
  await page.goto("/games");
  await page.getByRole("link", { name: "单机俄罗斯方块，开始游戏" }).click();
  await expect(page).toHaveTitle("俄罗斯方块 · 世界在此");
  const field = page.getByLabel("俄罗斯方块操作区域", { exact: true });
  await expect(
    page.getByRole("img", { name: "俄罗斯方块游戏区域，10 列 20 行" }),
  ).toBeVisible();
  for (const viewport of [
    { width: 1366, height: 768 },
    { width: 1280, height: 720 },
  ]) {
    await page.setViewportSize(viewport);
    await gameFits(page);
  }
  await page.getByRole("button", { name: "开始游戏", exact: true }).click();
  await field.press("ArrowUp");
  await field.press("ArrowLeft");
  await field.press(" ");
  await expect
    .poll(async () =>
      Number(await page.getByLabel("本局得分", { exact: true }).textContent()),
    )
    .toBeGreaterThan(0);
  await field.press("p");
  await expect(field).toHaveAttribute("data-phase", "paused");
  await page.getByRole("button", { name: "继续游戏", exact: true }).click();
  await page.getByText("规则与操作", { exact: true }).click();
  await expect(field).toHaveAttribute("data-phase", "paused");
  await page.getByText("规则与操作", { exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await gameFits(page);
  await expect(
    page.getByRole("button", { name: "直接落底", exact: true }),
  ).toBeInViewport();
  await page.getByRole("button", { name: "继续游戏", exact: true }).click();
  await page.getByRole("button", { name: "旋转方块", exact: true }).click();
  await page.getByRole("button", { name: "直接落底", exact: true }).click();
  await page.getByRole("button", { name: "暂停游戏", exact: true }).click();
  const best = await page.getByLabel("最高分", { exact: true }).textContent();
  await page.reload();
  await expect(field).toHaveAttribute("data-phase", "ready");
  await expect(page.getByLabel("最高分", { exact: true })).toHaveText(best!);
});
