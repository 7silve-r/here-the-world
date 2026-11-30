import { test, expect, type Page } from "@playwright/test";
import { login } from "./support";

async function comment(page: Page, body: string) {
  await page.getByLabel("评论内容", { exact: true }).fill(body);
  await page.getByRole("button", { name: "发布评论" }).click();
  const thread = page
    .locator(".comment-thread")
    .filter({ has: page.locator(":scope > p", { hasText: body }) });
  await expect(thread).toBeVisible();
  return thread;
}

for (const width of [1280, 390]) {
  test(`${width}宽评论回复保持两层，删除时清理引用和整组回复`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page);
    await page.goto("/works/work_01");
    const thread = await comment(page, "我的一级评论");
    await thread
      .locator(".comment-actions")
      .first()
      .getByRole("button", { name: "回复", exact: true })
      .click();
    await thread.getByLabel("回复内容", { exact: true }).fill("第一条回复");
    await thread.getByRole("button", { name: "发布回复", exact: true }).click();
    const first = thread
      .locator(".comment-reply")
      .filter({ hasText: "第一条回复" });
    await expect(first).toBeVisible();
    await first.getByRole("button", { name: "回复", exact: true }).click();
    await thread.getByLabel("回复内容", { exact: true }).fill("对回复的回复");
    await thread.getByRole("button", { name: "发布回复", exact: true }).click();
    await expect(thread.locator(".comment-reply")).toHaveCount(2);
    await expect(thread.locator(".comment-reply .comment-reply")).toHaveCount(
      0,
    );
    await first.getByRole("button", { name: "删除", exact: true }).click();
    await expect(thread.locator(".comment-reply")).toHaveCount(1);
    await expect(
      thread.getByText("回复的评论已删除", { exact: true }),
    ).toBeVisible();
    await thread
      .locator(".comment-actions")
      .first()
      .getByRole("button", { name: "删除", exact: true })
      .click();
    const confirmation = thread.getByRole("group", {
      name: "删除整组评论确认",
    });
    await expect(confirmation).toContainText("同时删除其下全部回复");
    await confirmation
      .getByRole("button", { name: "取消", exact: true })
      .click();
    await expect(thread).toBeVisible();
    await thread
      .locator(".comment-actions")
      .first()
      .getByRole("button", { name: "删除", exact: true })
      .click();
    await confirmation
      .getByRole("button", { name: "确认删除评论", exact: true })
      .click();
    await expect(thread).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}

test("回复按需读取和分页，展开收起不会重复显示", async ({ page }) => {
  await login(page);
  await page.goto("/works/work_01");
  await expect(page.getByRole("button", { name: "发布评论" })).toBeVisible();
  const id = await page.evaluate(async () => {
    const path = "/src/api/client.ts",
      { api } = await import(path);
    const root = await api(
      "createComment",
      { body: "分页测试评论" },
      { params: { workId: "work_01" }, key: crypto.randomUUID() },
    );
    for (let i = 0; i < 13; i++)
      await api(
        "createCommentReply",
        { body: `分页回复 ${i}` },
        { params: { commentId: root.id }, key: crypto.randomUUID() },
      );
    return root.id;
  });
  await page.reload();
  const thread = page.locator(`#comment-${id}`);
  await expect(
    thread.getByRole("button", { name: "查看 13 条回复", exact: true }),
  ).toBeVisible();
  await expect(thread.locator(".comment-reply")).toHaveCount(0);
  await thread
    .getByRole("button", { name: "查看 13 条回复", exact: true })
    .click();
  await expect(thread.locator(".comment-reply")).toHaveCount(12);
  await thread.getByRole("button", { name: "继续看看" }).click();
  await expect(thread.locator(".comment-reply")).toHaveCount(13);
  await thread.getByRole("button", { name: "收起回复", exact: true }).click();
  await expect(thread.locator(".comment-reply")).toHaveCount(0);
  await thread
    .getByRole("button", { name: "查看 13 条回复", exact: true })
    .click();
  await expect(thread.locator(".comment-reply")).toHaveCount(13);
});
