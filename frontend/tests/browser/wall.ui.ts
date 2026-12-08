import { test, expect, type Page } from "@playwright/test";
import { login } from "./support";

const memory = (page: Page) =>
  page.evaluate(async () => {
    const path = "/src/feed/provider.ts";
    return (await import(path)).wallMemory;
  });
async function centre(page: Page, id: string) {
  const card = page.locator(`.wall-tile[data-work-id="${id}"]`);
  await expect(card).toBeVisible();
  await expect
    .poll(async () => {
      const box = (await card.boundingBox())!;
      const view = page.viewportSize()!;
      return Math.hypot(
        box.x + box.width / 2 - view.width / 2,
        box.y + box.height / 2 - view.height / 2,
      );
    })
    .toBeLessThan(2);
}
test("作品按新到旧从中心向外且不复制，图像没有主题滤镜", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".wall-status")).toContainText("已全部展示");
  const state = await memory(page);
  expect(state.order).toHaveLength(32);
  expect(new Set(Object.values(state.slots)).size).toBe(32);
  await centre(page, "work_01");
  const ids = await page
    .locator(".wall-tile[data-work-id]")
    .evaluateAll((cards) =>
      cards.map((card) => card.getAttribute("data-work-id")),
    );
  expect(new Set(ids).size).toBe(ids.length);
  await expect(
    page.locator("[data-decoration], [data-visual-copy], .ambient-dust"),
  ).toHaveCount(0);
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  await expect(
    page.locator('.wall-tile[data-work-id="work_01"] .artwork > img'),
  ).toHaveCSS("filter", "none");
});
test("点击展开再进入详情，返回后保留位置和所选作品", async ({ page }) => {
  await page.goto("/");
  const card = page.locator('.wall-tile[data-work-id="work_01"]');
  await expect(card).toBeVisible();
  await card.click();
  await expect(card).toHaveAttribute("aria-pressed", "true");
  const before = await memory(page);
  await card.click();
  await expect(page).toHaveURL(/\/works\/work_01$/);
  await page.getByRole("button", { name: "返回作品墙", exact: true }).click();
  await expect(card).toHaveAttribute("aria-pressed", "true");
  expect((await memory(page)).slots).toEqual(before.slots);
  expect((await memory(page)).camera).toEqual(before.camera);
});
test("四向浏览不会复制内容，回到中心后仍显示最新作品", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".wall-status")).toContainText("已全部展示");
  const before = await memory(page);
  for (const [dx, dy] of [
    [1800, 0],
    [-3600, 0],
    [1800, 1800],
    [0, -3600],
  ]) {
    await page.mouse.move(600, 400);
    const camera = (await memory(page)).camera;
    await page.mouse.wheel(dx, dy);
    await expect
      .poll(async () => JSON.stringify((await memory(page)).camera))
      .not.toBe(JSON.stringify(camera));
    expect((await memory(page)).slots).toEqual(before.slots);
  }
  await page.getByRole("button", { name: "回到中心", exact: true }).click();
  await centre(page, "work_01");
});
test("桌面切换手机以及返回首页时保留同一个视野中心", async ({ page }) => {
  await page.goto("/");
  await centre(page, "work_01");
  await page.setViewportSize({ width: 390, height: 844 });
  await centre(page, "work_01");
  await page.goto("/about");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await centre(page, "work_01");
});
test("新作品在主动刷新后进入中心，原浏览过程不会重排", async ({ page }) => {
  await login(page);
  await expect(page.locator(".wall-status")).toContainText("已全部展示");
  const before = await memory(page);
  const id = await page.evaluate(async () => {
    const path = "/src/api/client.ts",
      c = await import(path);
    const work = await c.api(
      "createWork",
      {
        kind: "TEXT",
        title: "刚刚发布的作品",
        body: "时间排序回归",
        mediaAssetIds: [],
        coverAssetId: null,
        musicLinkId: null,
      },
      { key: crypto.randomUUID() },
    );
    await c.api("publishWork", undefined, {
      params: { workId: work.id },
      version: work.version,
    });
    return work.id as string;
  });
  expect((await memory(page)).slots).toEqual(before.slots);
  await page.getByRole("button", { name: "刷新作品", exact: true }).click();
  await centre(page, id);
  await expect(page.locator(".wall-status")).toContainText("33 件作品");
});
