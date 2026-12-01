import { test, expect } from "./support";

test("真实访客 Cookie 按浏览器去重并展示访问活跃度", async ({
  page,
  context,
}, info) => {
  const recorded = page.waitForResponse(
    (r) => r.url().endsWith("/api/v1/system/visits") && r.status() === 200,
  );
  await page.goto("/about");
  await recorded;
  await expect(page.locator(".activity-day")).toHaveCount(30);
  const visitors = await page.locator(".activity-today strong").innerText();
  const cookie = (await context.cookies()).find(
    (value) => value.name === "htw_visitor",
  );
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.path).toBe("/api/v1/system/visits");
  expect(await page.evaluate(() => document.cookie)).not.toContain(
    "htw_visitor",
  );
  const repeated = page.waitForResponse(
    (r) => r.url().endsWith("/api/v1/system/visits") && r.status() === 200,
  );
  await page.reload();
  await repeated;
  await expect(page.locator(".activity-today strong")).toHaveText(visitors);
  await page.screenshot({
    path: info.outputPath("site-desktop.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("site-mobile.png"),
    fullPage: true,
  });
});
