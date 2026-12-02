import { test, expect } from "@playwright/test";
import { login } from "./support";

test("通知隐藏收藏者并支持已读筛选与手机布局", async ({ page }, info) => {
  await login(page);
  await page.evaluate(async () => {
    const path = "/src/api/client.ts";
    const c = await import(path);
    const draft = await c.api(
      "createWork",
      {
        kind: "TEXT",
        title: "通知里的作品",
        body: "正文",
        mediaAssetIds: [],
        coverAssetId: null,
        musicLinkId: null,
      },
      { key: crypto.randomUUID() },
    );
    const work = await c.api("publishWork", undefined, {
      params: { workId: draft.id },
      version: draft.version,
    });
    await c.api("logout");
    c.clearSession();
    c.acceptSession(
      await c.api("login", {
        email: "yu@example.com",
        password: "HelloWorld2026",
      }),
    );
    await c.api("likeWork", undefined, { params: { workId: work.id } });
    await c.api("bookmarkWork", undefined, { params: { workId: work.id } });
    await c.api("logout");
    c.clearSession();
    c.acceptSession(
      await c.api("login", {
        email: "world@example.com",
        password: "HelloWorld2026",
      }),
    );
  });
  await page.goto("/notifications");
  await expect(page.locator(".notification-card")).toHaveCount(2);
  const bookmark = page
    .locator(".notification-card")
    .filter({ hasText: "有人收藏了你的作品" });
  await expect(bookmark.locator(".user-name")).toHaveCount(0);
  await expect(page.locator(".notification-unread-summary strong")).toHaveText(
    "2",
  );
  await page.screenshot({
    path: info.outputPath("notifications-desktop.png"),
    fullPage: true,
  });
  await bookmark.getByRole("button", { name: "标为已读", exact: true }).click();
  await page.getByRole("button", { name: "未读通知", exact: true }).click();
  await expect(page.locator(".notification-card")).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: info.outputPath("notifications-mobile.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "全部已读", exact: true }).click();
  await expect(
    page.getByText("暂时没有未读通知。", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".notification-unread-summary strong")).toHaveText(
    "0",
  );
});
