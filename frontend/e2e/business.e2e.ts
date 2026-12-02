import { test, expect, register, login, password } from "./support";
import type { Page } from "@playwright/test";

async function logout(page: Page) {
  await page.evaluate(async () => {
    const path = "/src/api/client.ts";
    const client = await import(path);
    await client.api("logout");
    client.clearSession();
  });
}

test("真实搜索、举报和跨账号互动通知形成完整流程", async ({
  page,
  request,
}, info) => {
  const owner = await register(page, request);
  const title = `作品检索${crypto.randomUUID().slice(0, 8)}`;
  await page.goto("/publish");
  await page.getByRole("button", { name: "文字", exact: true }).click();
  await page.getByLabel("作品标题", { exact: true }).fill(title);
  await page
    .getByLabel("正文", { exact: true })
    .fill("真实搜索、举报与通知的联调正文。");
  await page.getByRole("button", { name: "发布作品", exact: true }).click();
  await page.getByRole("link", { name: "看看作品", exact: true }).click();
  const workUrl = page.url();
  await logout(page);
  const actor = await register(page, request);
  await page.goto("/search");
  await page.getByLabel("搜索内容", { exact: true }).fill(title);
  await page.getByLabel("作品类型", { exact: true }).selectOption("TEXT");
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  await expect(page.locator(".grid-card")).toHaveCount(1);
  await page.screenshot({
    path: info.outputPath("search-desktop.png"),
    fullPage: true,
  });
  await page.locator(".grid-card").click();
  await expect(page).toHaveURL(workUrl);
  await page.getByRole("button", { name: /喜欢/ }).click();
  await page.getByRole("button", { name: /收藏/ }).click();
  await page
    .getByLabel("评论内容", { exact: true })
    .fill("给作者的一条真实评论");
  await page.getByRole("button", { name: "发布评论", exact: true }).click();
  await page.getByRole("button", { name: "举报作品", exact: true }).click();
  await page
    .getByLabel("举报原因", { exact: true })
    .fill("联调验证举报入口与进度");
  await page.getByRole("button", { name: "提交举报", exact: true }).click();
  await page.getByRole("link", { name: "查看举报进度", exact: true }).click();
  await expect(page.getByText("待处理", { exact: true })).toBeVisible();
  await logout(page);
  await login(page, owner, password);
  await page.goto("/notifications");
  await expect(page.locator(".notification-card")).toHaveCount(3);
  const bookmark = page
    .locator(".notification-card")
    .filter({ hasText: "有人收藏了你的作品" });
  await expect(bookmark).toBeVisible();
  await expect(bookmark.locator(".user-name")).toHaveCount(0);
  const payload = await page.evaluate(async () => {
    const path = "/src/api/client.ts";
    return (await import(path)).api("listNotifications");
  });
  expect(
    payload.items.find((row: { type: string }) => row.type === "BOOKMARK")
      .actor,
  ).toBeNull();
  await page.screenshot({
    path: info.outputPath("notifications-desktop.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "全部已读", exact: true }).click();
  await page.getByRole("button", { name: "未读通知", exact: true }).click();
  await expect(
    page.getByText("暂时没有未读通知。", { exact: true }),
  ).toBeVisible();
  await page.goto(workUrl);
  const thread = page
    .locator(".comment-thread")
    .filter({ hasText: "给作者的一条真实评论" });
  await thread
    .locator(".comment-actions")
    .first()
    .getByRole("button", { name: "回复", exact: true })
    .click();
  await thread
    .getByLabel("回复内容", { exact: true })
    .fill("作者收到并回复了评论");
  await thread.getByRole("button", { name: "发布回复", exact: true }).click();
  await expect(
    thread.getByText("作者收到并回复了评论", { exact: true }),
  ).toBeVisible();
  await logout(page);
  await login(page, actor, password);
  await page.goto("/notifications");
  await expect(
    page.locator(".notification-card").filter({ hasText: "回复了你的评论" }),
  ).toBeVisible();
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
});
