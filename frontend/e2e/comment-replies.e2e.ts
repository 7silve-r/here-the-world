import { test, expect, register } from "./support";

test("真实评论回复保持两层，删除目标和整组评论后数据一致", async ({
  page,
  request,
}, info) => {
  await register(page, request);
  await page.goto("/publish");
  await page.getByRole("button", { name: "文字", exact: true }).click();
  await page.getByLabel("作品标题", { exact: true }).fill("真实二级评论作品");
  await page.getByLabel("正文", { exact: true }).fill("验证评论回复流程");
  await page.getByRole("button", { name: "发布作品", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "作品已发布", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "看看作品" }).click();
  await page.getByLabel("评论内容", { exact: true }).fill("真实一级评论");
  await page.getByRole("button", { name: "发布评论" }).click();
  const thread = page
    .locator(".comment-thread")
    .filter({ hasText: "真实一级评论" });
  await expect(thread).toBeVisible();
  await thread
    .locator(".comment-actions")
    .first()
    .getByRole("button", { name: "回复", exact: true })
    .click();
  await thread.getByLabel("回复内容", { exact: true }).fill("真实第一条回复");
  await thread.getByRole("button", { name: "发布回复", exact: true }).click();
  const first = thread
    .locator(".comment-reply")
    .filter({ hasText: "真实第一条回复" });
  await expect(first).toBeVisible();
  await first.getByRole("button", { name: "回复", exact: true }).click();
  await thread.getByLabel("回复内容", { exact: true }).fill("真实楼中楼回复");
  await thread.getByRole("button", { name: "发布回复", exact: true }).click();
  await expect(thread.locator(".comment-reply")).toHaveCount(2);
  await page.screenshot({
    path: info.outputPath("comment-replies-desktop.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: info.outputPath("comment-replies-mobile.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const rootId = (await thread.getAttribute("id"))!.slice("comment-".length);
  const url = `${process.env.E2E_BASE_URL}/api/v1/comments/${rootId}/replies`;
  const publicReplies = await request.get(url);
  expect(publicReplies.status()).toBe(200);
  expect(
    (await publicReplies.json()).data.items.every(
      (row: { canDelete: boolean }) => !row.canDelete,
    ),
  ).toBe(true);
  await first.getByRole("button", { name: "删除", exact: true }).click();
  await expect(thread.locator(".comment-reply")).toHaveCount(1);
  await expect(
    thread.getByText("回复的评论已删除", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await thread
    .getByRole("button", { name: "查看 1 条回复", exact: true })
    .click();
  await expect(
    thread.getByText("真实楼中楼回复", { exact: true }),
  ).toBeVisible();
  await thread
    .locator(".comment-actions")
    .first()
    .getByRole("button", { name: "删除", exact: true })
    .click();
  await thread
    .getByRole("button", { name: "确认删除评论", exact: true })
    .click();
  await expect(thread).toHaveCount(0);
  expect((await request.get(url)).status()).toBe(404);
});
