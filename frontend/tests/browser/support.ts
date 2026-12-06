import { expect, type Page } from "@playwright/test";

// This suite uses an isolated Mock server/context and never the developer's database.
export async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("邮箱地址", { exact: true }).fill("world@example.com");
  await page.getByLabel("密码", { exact: true }).fill("HelloWorld2026");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

export async function textDraft(page: Page, title: string) {
  await page.goto("/publish");
  await page.getByRole("button", { name: "文字", exact: true }).click();
  await page.getByLabel("作品标题", { exact: true }).fill(title);
  await page.getByLabel("正文", { exact: true }).fill("浏览器回归测试正文");
}

export async function gameFits(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const root = document.documentElement;
        const board = document
          .querySelector(".gomoku-board-frame, .solo-field")
          ?.getBoundingClientRect();
        const info = document
          .querySelector(".game-info")
          ?.getBoundingClientRect();
        return (
          !!board &&
          !!info &&
          root.scrollWidth <= innerWidth &&
          root.scrollHeight <= innerHeight + 1 &&
          board.top >= 0 &&
          board.bottom <= innerHeight &&
          info.bottom <= innerHeight
        );
      }),
    )
    .toBe(true);
  await expect(
    page.getByRole("link", { name: "小游戏", exact: true }),
  ).toBeInViewport();
}
