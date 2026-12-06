import { test, expect } from "@playwright/test";
import { gameFits, login } from "./support";

test("小游戏入口与登录返回地址", async ({ page }) => {
  await page.goto("/games");
  await expect(page).toHaveTitle("小游戏 · 世界在此");
  await page.getByRole("link", { name: /在线双人.*五子棋/ }).click();
  await expect(page).toHaveURL(/login\?returnTo=/);
  await expect(
    page.getByRole("heading", { name: "登录", exact: true }),
  ).toBeVisible();
});

test("创建邀请房间、手机布局与取消等待", async ({ page }) => {
  await login(page);
  await page.goto("/games/gomoku");
  await page.getByRole("button", { name: "创建邀请房间", exact: true }).click();
  await expect(page.getByLabel("房间码", { exact: true })).toHaveValue(
    /^[A-Z0-9_-]{16}$/,
  );
  await expect(page.getByLabel("邀请链接", { exact: true })).toHaveValue(
    /\/games\/gomoku\?invite=/,
  );
  await expect(page.getByRole("gridcell")).toHaveCount(225);
  await page.reload();
  await expect(
    page.getByRole("status").filter({ hasText: "等待另一位玩家" }),
  ).toBeVisible();
  for (const viewport of [
    { width: 1366, height: 768 },
    { width: 1280, height: 720 },
  ]) {
    await page.setViewportSize(viewport);
    await gameFits(page);
    await expect(page.getByLabel("房间码", { exact: true })).toBeInViewport();
    await expect(page.getByLabel("邀请链接", { exact: true })).toBeInViewport();
    await expect(
      page.getByRole("button", { name: "取消等待", exact: true }),
    ).toBeInViewport();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await gameFits(page);
  await page.getByText("规则与操作", { exact: true }).click();
  await gameFits(page);
  await page.getByText("规则与操作", { exact: true }).click();
  await page.getByRole("button", { name: "取消等待", exact: true }).click();
  await page.getByRole("button", { name: "确认退出", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "这局已取消" }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "返回大厅", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("button", { name: "寻找对手", exact: true }),
  ).toBeVisible();
});
