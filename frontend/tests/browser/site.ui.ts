import { test, expect } from "@playwright/test";

test("访客可查看活跃度与源码，刷新不会重复计数", async ({ page }) => {
  await page.goto("/about");
  await expect(
    page
      .getByRole("list", { name: "最近30天每日访客数" })
      .getByRole("listitem"),
  ).toHaveCount(30);
  await expect(page.locator(".activity-today strong")).toHaveText("1");
  const source = page.getByRole("link", { name: "GitHub · 项目源码" });
  await expect(source).toHaveAttribute(
    "href",
    "https://github.com/7silve-r/here-the-world",
  );
  await expect(source).toHaveAttribute("target", "_blank");
  await page.reload();
  await expect(page.locator(".activity-today strong")).toHaveText("1");
  await page.getByRole("button", { name: "展开导航", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "关于本站", exact: true }),
  ).toBeVisible();
});

test("手机上的活跃度方格可阅读且不横向溢出", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/about");
  await expect(page.locator(".activity-day")).toHaveCount(30);
  await expect(page.locator(".activity-today strong")).toHaveText("1");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("活跃度读取失败时展示重试并保留源码入口", async ({ page }) => {
  await page.goto("/about");
  await expect(page.locator(".activity-day")).toHaveCount(30);
  await page.evaluate(async () => {
    const clientPath = "/src/api/client.ts",
      cachePath = "/src/api/cache.ts",
      mockPath = "/tests/mocks/server.ts";
    const client = await import(clientPath),
      cache = await import(cachePath),
      mock = await import(mockPath);
    client.setTransport(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input).includes("/system/activity"))
          return new Response(
            JSON.stringify({
              code: "SERVICE_UNAVAILABLE",
              message: "暂时不可用",
              requestId: "test",
              details: [],
            }),
            { status: 503 },
          );
        return mock.mockFetch(input, init);
      },
    );
    await cache.queryClient.invalidateQueries({ queryKey: ["site-activity"] });
  });
  await expect(page.getByRole("button", { name: "重新读取" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "GitHub · 项目源码" }),
  ).toBeVisible();
  await page.evaluate(async () => {
    const clientPath = "/src/api/client.ts",
      mockPath = "/tests/mocks/server.ts";
    const client = await import(clientPath),
      mock = await import(mockPath);
    client.setTransport(mock.mockFetch);
  });
  await page.getByRole("button", { name: "重新读取" }).click();
  await expect(page.locator(".activity-day")).toHaveCount(30);
});
