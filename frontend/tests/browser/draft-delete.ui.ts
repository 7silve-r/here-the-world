import { test, expect } from "@playwright/test";
import { login, textDraft } from "./support";

test("草稿可取消删除并在确认删除后退出列表", async ({ page }) => {
  await login(page);
  await textDraft(page, "删除草稿回归");
  await page.getByRole("button", { name: "保存草稿", exact: true }).click();
  await expect(page.getByText("草稿已保存。", { exact: true })).toBeVisible();
  const draftUrl = page.url();
  await page.getByRole("button", { name: "删除草稿", exact: true }).click();
  await page
    .getByRole("group", { name: "删除草稿确认" })
    .getByRole("button", { name: "取消", exact: true })
    .click();
  await page.reload();
  await expect(page.getByLabel("作品标题", { exact: true })).toHaveValue(
    "删除草稿回归",
  );
  await page.getByRole("button", { name: "删除草稿", exact: true }).click();
  await page.getByRole("button", { name: "确认删除草稿", exact: true }).click();
  await expect(page).toHaveURL(/\/me\/works$/);
  await expect(
    page.getByRole("heading", { name: "删除草稿回归", exact: true }),
  ).toHaveCount(0);
  await page.goto(draftUrl);
  await expect(
    page.getByRole("heading", { name: "无法管理作品", exact: true }),
  ).toBeVisible();
});

test("删除遇到版本冲突时保留草稿与未保存输入", async ({ page }) => {
  await login(page);
  await textDraft(page, "删除版本冲突回归");
  await page.getByRole("button", { name: "保存草稿", exact: true }).click();
  await expect(page.getByText("草稿已保存。", { exact: true })).toBeVisible();
  const draftUrl = page.url();
  await page.getByLabel("正文", { exact: true }).fill("本地尚未保存的正文");
  await page.evaluate(async () => {
    const path = "/tests/mocks/server.ts";
    const mock = await import(path);
    mock.setMockScenario("version-conflict");
  });
  await page.getByRole("button", { name: "删除草稿", exact: true }).click();
  await page.getByRole("button", { name: "确认删除草稿", exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "使用服务器最新版本", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("正文", { exact: true })).toHaveValue(
    "本地尚未保存的正文",
  );
  expect(page.url()).toBe(draftUrl);
  await page.reload();
  await expect(page.getByLabel("作品标题", { exact: true })).toHaveValue(
    "删除版本冲突回归",
  );
});
