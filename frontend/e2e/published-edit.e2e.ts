import { test, expect, register } from "./support";

test("真实双页面编辑检测旧版本，核对后保存保持公开和互动", async ({
  page,
  context,
  request,
  browser,
}) => {
  await register(page, request);
  await page.goto("/publish");
  await page.getByRole("button", { name: "文字", exact: true }).click();
  await page
    .getByLabel("作品标题", { exact: true })
    .fill(`修订联调-${crypto.randomUUID().slice(0, 8)}`);
  await page
    .getByLabel("正文", { exact: true })
    .fill("## 原始笔记\n\n原正文。");
  await page.getByRole("button", { name: "发布作品", exact: true }).click();
  await page.getByRole("link", { name: "看看作品", exact: true }).click();
  const path = new URL(page.url()).pathname;
  await page.getByRole("button", { name: /喜欢/ }).click();
  await page.getByRole("button", { name: /收藏/ }).click();
  await page
    .getByLabel("评论内容", { exact: true })
    .fill("修订后仍应存在的评论");
  await page.getByRole("button", { name: "发布评论", exact: true }).click();
  await expect(
    page.getByText("修订后仍应存在的评论", { exact: true }),
  ).toBeVisible();
  const anonymous = await browser.newContext();
  try {
    const endpoint = `${process.env.E2E_BASE_URL}/api/v1${path}`;
    const before = (await (await anonymous.request.get(endpoint)).json()).data;
    const other = await context.newPage();
    await other.goto(new URL(path, page.url()).href);
    await page.getByRole("link", { name: "编辑作品", exact: true }).click();
    await other.getByRole("link", { name: "编辑作品", exact: true }).click();
    await page
      .getByLabel("作品标题", { exact: true })
      .fill("第一个页面保存的标题");
    await other
      .getByLabel("作品标题", { exact: true })
      .fill("另一个页面保留的输入");
    await page.getByRole("button", { name: "保存修改", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "第一个页面保存的标题", exact: true }),
    ).toBeVisible();
    await other.getByRole("button", { name: "保存修改", exact: true }).click();
    await expect(other.getByText(/本地输入已保留/)).toBeVisible();
    await expect(other.getByLabel("作品标题", { exact: true })).toHaveValue(
      "另一个页面保留的输入",
    );
    await other
      .getByRole("button", { name: "使用服务器最新版本", exact: true })
      .click();
    await expect(other.getByLabel("作品标题", { exact: true })).toHaveValue(
      "第一个页面保存的标题",
    );
    await other
      .getByLabel("作品标题", { exact: true })
      .fill("核对后完成的标题");
    const body = "  ## 修订后的真实笔记\n\n**格式与末尾空白保留**\n  ";
    await other.getByLabel("正文", { exact: true }).fill(body);
    await other.getByRole("button", { name: "保存修改", exact: true }).click();
    await expect(
      other.getByRole("heading", { name: "核对后完成的标题", exact: true }),
    ).toBeVisible();
    const after = (await (await anonymous.request.get(endpoint)).json()).data;
    expect(after).toMatchObject({
      title: "核对后完成的标题",
      body,
      status: "PUBLISHED",
      publishedAt: before.publishedAt,
      createdAt: before.createdAt,
      featured: before.featured,
      stats: before.stats,
    });
    expect(after.version).toBe(before.version + 2);
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "核对后完成的标题", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("修订后仍应存在的评论", { exact: true }),
    ).toBeVisible();
    await other.close();
  } finally {
    await anonymous.close();
  }
});
