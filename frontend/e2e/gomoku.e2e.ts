import { test, expect, register } from "./support";

test("线上五子棋邀请、实时落子、重连、获胜与公开匹配", async ({
  page,
  browser,
  request,
}, info) => {
  await register(page, request);
  const context = await browser.newContext({
      baseURL: new URL(page.url()).origin,
    }),
    other = await context.newPage();
  try {
    await register(other, request);
    await page.goto("/games/gomoku");
    await page
      .getByRole("button", { name: "创建邀请房间", exact: true })
      .click();
    const invite = await page
      .getByLabel("邀请链接", { exact: true })
      .inputValue();
    await other.goto(invite);
    await other.getByRole("button", { name: "加入房间", exact: true }).click();
    await expect(page.locator(".gomoku-layout")).toHaveAttribute(
      "data-live",
      "true",
    );
    await expect(other.locator(".gomoku-layout")).toHaveAttribute(
      "data-live",
      "true",
    );
    for (let column = 1; column <= 4; column++) {
      await expect(
        page.getByRole("status").filter({ hasText: "轮到你落子" }),
      ).toBeVisible();
      await page
        .getByRole("button", {
          name: `第 8 行第 ${column} 列，空位`,
          exact: true,
        })
        .click();
      await expect(
        other.getByRole("button", {
          name: new RegExp(`第 8 行第 ${column} 列，黑棋`),
        }),
      ).toBeVisible();
      await other
        .getByRole("button", {
          name: `第 10 行第 ${column} 列，空位`,
          exact: true,
        })
        .click();
      await expect(
        page.getByRole("button", {
          name: new RegExp(`第 10 行第 ${column} 列，白棋`),
        }),
      ).toBeVisible();
      if (column === 2) {
        await other.reload();
        await expect(other.getByRole("gridcell")).toHaveCount(225);
        await context.setOffline(true);
        await page
          .getByRole("button", { name: "第 6 行第 6 列，空位", exact: true })
          .click();
        await context.setOffline(false);
        await expect(
          other.getByRole("button", { name: /第 6 行第 6 列，黑棋/ }),
        ).toBeVisible();
        await other
          .getByRole("button", { name: "第 12 行第 12 列，空位", exact: true })
          .click();
        await expect(
          page.getByRole("button", { name: /第 12 行第 12 列，白棋/ }),
        ).toBeVisible();
      }
    }
    await page.screenshot({
      path: info.outputPath("gomoku-desktop.png"),
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "第 8 行第 5 列，空位", exact: true })
      .click();
    await expect(
      page.getByRole("status").filter({ hasText: "五子连线，你赢了" }),
    ).toBeVisible();
    await expect(
      other.getByRole("status").filter({ hasText: "对方五子连线" }),
    ).toBeVisible();
    await expect(page.locator("[data-winning=true]")).toHaveCount(5);
    await other.setViewportSize({ width: 390, height: 844 });
    expect(
      await other.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await other.screenshot({
      path: info.outputPath("gomoku-mobile.png"),
      fullPage: true,
    });
    const finishedRoomPath = new URL(page.url()).pathname;
    // Keep the real quick-match response, but delay its delivery to cover slow navigation.
    await page.route(
      "**/api/v1/games/gomoku/quick",
      async (route) => {
        const response = await route.fetch();
        await new Promise((resolve) => setTimeout(resolve, 600));
        await route.fulfill({ response });
      },
      { times: 1 },
    );
    await page.getByRole("button", { name: "再来一局", exact: true }).click();
    await expect(page).toHaveURL(
      (url) =>
        /^\/games\/gomoku\/[^/]+$/.test(url.pathname) &&
        url.pathname !== finishedRoomPath,
    );
    await expect(
      page.getByRole("status").filter({ hasText: "等待另一位玩家入座" }),
    ).toBeVisible();
    // Read the target only after the first player has entered the new room.
    const nextRoomUrl = page.url();
    await other.getByRole("button", { name: "再来一局", exact: true }).click();
    await expect(other).toHaveURL(nextRoomUrl);
    await expect(
      page.getByRole("status").filter({ hasText: "轮到你落子" }),
    ).toBeVisible();
    await other
      .getByRole("button", { name: "认输并退出", exact: true })
      .click();
    await other.getByRole("button", { name: "确认退出", exact: true }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "对方认输" }),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});
