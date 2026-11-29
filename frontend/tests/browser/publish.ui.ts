import { test, expect } from "@playwright/test";
import { login, textDraft } from "./support";

test("新作品直接发布并在刷新后保持发布状态", async ({ page }) => {
  await login(page);
  await textDraft(page, "直接发布回归");
  await page.getByRole("button", { name: "发布作品", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "作品已发布", exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/publish\/[^/]+$/);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "作品已发布", exact: true }),
  ).toBeVisible();
});

test("发布校验失败后保留同一草稿和输入并允许修正", async ({ page }) => {
  await login(page);
  await textDraft(page, "失败重试回归");
  await page.getByLabel("正文", { exact: true }).fill("");
  await page.getByRole("button", { name: "发布作品", exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  const draftUrl = page.url();
  expect(draftUrl).toMatch(/\/publish\/[^/]+$/);
  await expect(page.getByLabel("作品标题", { exact: true })).toHaveValue(
    "失败重试回归",
  );
  await page.getByLabel("正文", { exact: true }).fill("修正后正文");
  await page.getByRole("button", { name: "发布作品", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "作品已发布", exact: true }),
  ).toBeVisible();
  expect(page.url()).toBe(draftUrl);
});

test("保存草稿后发布以及再次新建作品互不干扰", async ({ page }) => {
  await login(page);
  await textDraft(page, "先保存再发布");
  await page.getByRole("button", { name: "保存草稿", exact: true }).click();
  await expect(page.getByText("草稿已保存。", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "发布作品", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "作品已发布", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "展开导航", exact: true }).click();
  await page.getByRole("link", { name: "发布作品", exact: true }).click();
  await expect(page.getByLabel("作品标题", { exact: true })).toHaveValue("");
});

test("慢响应时阻止重复发布并保持提交遮罩", async ({ page }) => {
  await login(page);
  await textDraft(page, "连续点击发布回归");
  await page.evaluate(async () => {
    const clientPath = "/src/api/client.ts",
      mockPath = "/tests/mocks/server.ts";
    const client = await import(clientPath),
      mock = await import(mockPath);
    client.setTransport(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        if (
          init?.method === "POST" &&
          String(input).startsWith("/api/v1/works")
        )
          await new Promise((resolve) => setTimeout(resolve, 700));
        return mock.mockFetch(input, init);
      },
    );
  });
  await page.locator('.publish-buttons button[type="submit"]').dblclick();
  const dialog = page.getByRole("dialog", {
    name: "正在发布作品",
    exact: true,
  });
  await expect(dialog).toBeVisible();
  await dialog.press("Escape");
  await expect(dialog).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "作品已发布", exact: true }),
  ).toBeVisible();
  await page.goto("/me/works?status=PUBLISHED");
  await expect(
    page.locator(".grid-card").filter({ hasText: "连续点击发布回归" }),
  ).toHaveCount(1);
});
