import { test, expect } from "@playwright/test";
import { login, textDraft } from "./support";

const source =
  "# Markdown 正文\n\n**重点**与[链接](https://example.com)\n\n> 一段引用\n\n- 第一项\n- 第二项\n\n| 名称 | 数量 |\n| --- | --- |\n| 苹果 | 2 |\n\n```java\nSystem.out.println(1);\n```\n";

test("编辑预览、草稿重读和发布详情使用同一份 Markdown 原文", async ({
  page,
}) => {
  await login(page);
  await textDraft(page, "Markdown 发布回归");
  await page.getByLabel("正文", { exact: true }).fill(source);
  await page.getByRole("button", { name: "预览", exact: true }).click();
  const preview = page.getByRole("region", { name: "正文预览", exact: true });
  await expect(
    preview.getByRole("heading", { name: "Markdown 正文" }),
  ).toBeVisible();
  await expect(preview.locator("strong")).toHaveText("重点");
  await expect(preview.getByRole("table")).toBeVisible();
  await page.getByRole("button", { name: "编辑", exact: true }).click();
  await expect(page.getByLabel("正文", { exact: true })).toHaveValue(source);
  await page.getByRole("button", { name: "保存草稿", exact: true }).click();
  await expect(page.getByText("草稿已保存。", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("正文", { exact: true })).toHaveValue(source);
  await page.getByRole("button", { name: "发布作品", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "作品已发布", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "看看作品", exact: false }).click();
  const content = page.locator(".detail-text .markdown-body");
  await expect(
    content.getByRole("heading", { name: "Markdown 正文" }),
  ).toBeVisible();
  await expect(content.getByRole("table")).toBeVisible();
  await expect(content.locator("pre code")).toHaveText(
    "System.out.println(1);\n",
  );
  await page.screenshot({
    path: test.info().outputPath("markdown-desktop.png"),
    fullPage: true,
  });
  await page.goto("/me/works?status=PUBLISHED");
  const card = page
    .locator(".grid-card")
    .filter({ hasText: "Markdown 发布回归" });
  await expect(card).toBeVisible();
  await expect(card.locator(".poem")).toContainText("Markdown 正文 重点与链接");
  await expect(card.locator(".poem")).not.toContainText("**");
});

test("作品说明支持预览，HTML 和外链图片不会执行或加载", async ({ page }) => {
  await login(page);
  await page.goto("/publish");
  await page.getByLabel("作品标题", { exact: true }).fill("Markdown 图片说明");
  await page
    .getByLabel("作品说明", { exact: true })
    .fill(
      "## 说明\n\n**重点**\n\n<script>window.markdownExecuted=true</script>\n\n[危险](javascript:alert(1))\n\n![图片说明](https://example.com/tracking.png)",
    );
  await page.getByRole("button", { name: "预览", exact: true }).click();
  const preview = page.getByRole("region", { name: "作品说明预览" });
  await expect(preview.getByRole("heading", { name: "说明" })).toBeVisible();
  await expect(preview.locator("strong")).toHaveText("重点");
  await expect(preview.locator("script,img,a")).toHaveCount(0);
  expect(await page.evaluate(() => "markdownExecuted" in window)).toBe(false);
  await page.getByRole("button", { name: "编辑", exact: true }).click();
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: "sample.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=",
        "base64",
      ),
    });
  await expect(page.getByText("准备好了", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "发布作品", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "作品已发布", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "看看作品", exact: false }).click();
  const description = page.locator(".work-body .markdown-body");
  await expect(
    description.getByRole("heading", { name: "说明" }),
  ).toBeVisible();
  await expect(description.locator("script,img,a")).toHaveCount(0);
});

test("手机端长代码和表格在内容区域内滚动", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await textDraft(page, "Markdown 手机布局");
  await page
    .getByLabel("正文", { exact: true })
    .fill(
      source +
        "\n```\n" +
        "long_code_".repeat(60) +
        "\n```\n\n| " +
        "宽表头".repeat(30) +
        " |\n| --- |\n| 内容 |",
    );
  await page.getByRole("button", { name: "预览", exact: true }).click();
  await expect(page.getByRole("region", { name: "正文预览" })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  const code = page.locator(".markdown-preview pre").last();
  expect(
    await code.evaluate((element) => element.scrollWidth > element.clientWidth),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath("markdown-mobile.png"),
    fullPage: true,
  });
});
