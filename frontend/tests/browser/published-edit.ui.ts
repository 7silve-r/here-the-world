import { test, expect, type Page } from "@playwright/test";
import { login, textDraft } from "./support";

async function publish(page: Page) {
  await login(page);
  await textDraft(page, "待修订的公开作品");
  await page.getByRole("button", { name: "发布作品", exact: true }).click();
  await page.getByRole("link", { name: "看看作品", exact: true }).click();
  return new URL(page.url()).pathname;
}

async function current(page: Page, path: string) {
  return page.evaluate(async (path) => {
    const module = "/src/api/client.ts";
    return (await import(module)).api("getWork", undefined, {
      params: { workId: path.split("/").at(-1) },
    });
  }, path);
}

test("作者编辑公开内容，保留互动和发布时间，并同步作品墙与列表", async ({
  page,
}) => {
  const path = await publish(page);
  await page.getByRole("button", { name: /喜欢/ }).click();
  await page.getByRole("button", { name: /收藏/ }).click();
  await page.getByLabel("评论内容", { exact: true }).fill("编辑后保留的评论");
  await page.getByRole("button", { name: "发布评论", exact: true }).click();
  await expect(
    page.getByText("编辑后保留的评论", { exact: true }),
  ).toBeVisible();
  const before = await current(page, path);
  await page.goto("/");
  await expect
    .poll(() =>
      page.evaluate(async (id) => {
        const module = "/src/feed/provider.ts";
        return !!(await import(module)).wallMemory.items[id];
      }, before.id),
    )
    .toBe(true);
  await page.goto("/me/works?status=PUBLISHED");
  await page.locator(".grid-card").filter({ hasText: before.title }).click();
  await page.getByRole("link", { name: "编辑作品", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${path}/edit$`));
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  await page.getByLabel("作品标题", { exact: true }).fill("修订后的公开标题");
  await page
    .getByLabel("正文", { exact: true })
    .fill("## 修订后的笔记\n\n**保留 Markdown**\n");
  await page.getByRole("button", { name: "预览", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "正文预览" }).locator("strong"),
  ).toHaveText("保留 Markdown");
  await page.getByRole("button", { name: "保存修改", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  await expect(
    page.getByRole("heading", { name: "修订后的公开标题", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("编辑后保留的评论", { exact: true }),
  ).toBeVisible();
  const after = await current(page, path);
  expect(after).toMatchObject({
    status: "PUBLISHED",
    publishedAt: before.publishedAt,
    createdAt: before.createdAt,
    stats: before.stats,
    featured: before.featured,
  });
  expect(after.version).toBe(before.version + 1);
  expect(
    await page.evaluate(
      (id) =>
        JSON.parse(sessionStorage.getItem("htw.wall.v3")!).items[id].title,
      before.id,
    ),
  ).toBe("修订后的公开标题");
  await page.getByRole("button", { name: "返回我的作品", exact: true }).click();
  await expect(page).toHaveURL(/\/me\/works\?status=PUBLISHED$/);
  await expect(
    page.locator(".grid-card").filter({ hasText: "修订后的公开标题" }),
  ).toHaveCount(1);
});

test("版本冲突保留输入，读取新版本后才能继续保存", async ({ page }) => {
  const path = await publish(page);
  await page.getByRole("link", { name: "编辑作品", exact: true }).click();
  await page.getByLabel("作品标题", { exact: true }).fill("本地尚未保存的标题");
  await page.getByLabel("正文", { exact: true }).fill("本地尚未保存的正文");
  await page.evaluate(async (path) => {
    const module = "/src/api/client.ts",
      { api } = await import(module);
    const params = { workId: path.split("/").at(-1) };
    const work = await api("getWork", undefined, { params });
    await api(
      "updateWorkContent",
      { title: "另一处已保存的标题", body: "服务器新正文" },
      { params, version: work.version },
    );
  }, path);
  await page.getByRole("button", { name: "保存修改", exact: true }).click();
  await expect(page.getByText(/本地输入已保留/)).toBeVisible();
  await expect(page.getByLabel("作品标题", { exact: true })).toHaveValue(
    "本地尚未保存的标题",
  );
  await expect(page.getByLabel("正文", { exact: true })).toHaveValue(
    "本地尚未保存的正文",
  );
  await expect(
    page.getByRole("button", { name: "保存修改", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "使用服务器最新版本", exact: true })
    .click();
  await expect(page.getByLabel("作品标题", { exact: true })).toHaveValue(
    "另一处已保存的标题",
  );
  await page.getByLabel("作品标题", { exact: true }).fill("核对后保存的标题");
  await page.getByRole("button", { name: "保存修改", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "核对后保存的标题", exact: true }),
  ).toBeVisible();
});

test("非作者和草稿没有公开内容编辑表单", async ({ page }) => {
  await login(page);
  await page.goto("/works/work_02/edit");
  await expect(
    page.getByText("只有作者可以修改作品内容。", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "保存修改", exact: true }),
  ).toHaveCount(0);
  await textDraft(page, "仍使用原流程的草稿");
  await page.getByRole("button", { name: "保存草稿", exact: true }).click();
  await expect(page.getByText("草稿已保存。", { exact: true })).toBeVisible();
  const id = new URL(page.url()).pathname.split("/").at(-1);
  await page.goto(`/works/${id}/edit`);
  await expect(
    page.getByRole("heading", { name: "作品当前不可编辑", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "管理作品", exact: true }).click();
  await expect(page.getByLabel("作品标题", { exact: true })).toHaveValue(
    "仍使用原流程的草稿",
  );
});

test("手机端可以修改媒体作品说明并返回原作品，取消不保存", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  const id = await page.evaluate(async () => {
    const module = "/src/api/client.ts",
      { api } = await import(module);
    return (
      await api("listMyWorks", undefined, { query: { status: "PUBLISHED" } })
    ).items.find((work: any) => work.kind === "IMAGE")!.id;
  });
  const path = `/works/${id}`;
  const before = await current(page, path);
  await page.goto(`${path}/edit`);
  await page.getByLabel("作品说明", { exact: true }).fill("");
  await page.getByRole("button", { name: "保存修改", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  const after = await current(page, path);
  expect(after.assets.map((asset: { id: string }) => asset.id)).toEqual(
    before.assets.map((asset: { id: string }) => asset.id),
  );
  expect(after.coverAsset?.id).toEqual(before.coverAsset?.id);
  expect(after.body).toBe("");
  await page.getByRole("link", { name: "编辑作品", exact: true }).click();
  await page.getByLabel("作品标题", { exact: true }).fill("不会保存的标题");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath("published-edit-mobile.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "返回作品详情", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: new RegExp(before.title), level: 1 }),
  ).toBeVisible();
});
