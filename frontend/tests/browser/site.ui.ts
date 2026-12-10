import { test, expect } from "@playwright/test";

test("首页与关于页展示可访问的备案链接且不影响小游戏布局", async ({ page }) => {
  for (const viewport of [
    { width: 1366, height: 768 },
    { width: 390, height: 844 },
    { width: 320, height: 740 },
  ]) {
    await page.setViewportSize(viewport);
    for (const route of ["/", "/about"]) {
      await page.goto(route);
      const footer = page.getByRole("contentinfo", { name: "网站备案信息" });
      const filing = footer.getByRole("link", {
        name: "京ICP备2026086523号",
        exact: true,
      });
      if (route === "/about") await filing.scrollIntoViewIfNeeded();
      await expect(filing).toBeInViewport();
      await expect(filing).toHaveAttribute(
        "href",
        "https://beian.miit.gov.cn/",
      );
      await expect(filing).toHaveAttribute("target", "_blank");
      const bounds = await filing.boundingBox();
      expect(
        await page.evaluate(
          ({ x, y }) =>
            document.elementFromPoint(x, y)?.closest("a")?.textContent,
          {
            x: bounds!.x + bounds!.width / 2,
            y: bounds!.y + bounds!.height / 2,
          },
        ),
      ).toBe("京ICP备2026086523号");
      const publicSecurity = footer.getByRole("link", {
        name: "京公网安备11010802051635号",
        exact: true,
      });
      await expect(publicSecurity).toBeInViewport();
      await expect(publicSecurity).toHaveAttribute(
        "href",
        "https://beian.mps.gov.cn/#/query/webSearch?code=11010802051635",
      );
      await expect(publicSecurity).toHaveAttribute("target", "_blank");
      await expect(publicSecurity).toHaveAttribute(
        "rel",
        "noopener noreferrer",
      );
      const icon = publicSecurity.locator("img");
      await expect(icon).toBeVisible();
      await expect
        .poll(() =>
          icon.evaluate((image) => (image as HTMLImageElement).naturalWidth),
        )
        .toBeGreaterThan(0);
      const publicBounds = await publicSecurity.boundingBox();
      expect(
        await page.evaluate(
          ({ x, y }) =>
            document.elementFromPoint(x, y)?.closest("a")?.textContent?.trim(),
          {
            x: publicBounds!.x + publicBounds!.width / 2,
            y: publicBounds!.y + publicBounds!.height / 2,
          },
        ),
      ).toBe("京公网安备11010802051635号");
      const footerBounds = await footer.boundingBox();
      expect(footerBounds!.x).toBeGreaterThanOrEqual(0);
      expect(footerBounds!.x + footerBounds!.width).toBeLessThanOrEqual(
        viewport.width,
      );
      if (route === "/")
        await page.screenshot({
          path: test.info().outputPath(`filing-${viewport.width}.png`),
        });
    }
    await page.goto("/games/snake");
    await expect(
      page.getByRole("button", { name: "开始游戏", exact: true }),
    ).toBeInViewport();
    await expect(
      page.getByRole("contentinfo", { name: "网站备案信息" }),
    ).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollHeight <= innerHeight + 1,
      ),
    ).toBe(true);
  }
});

test("页面切换更新标签标题并加载网站图标", async ({ page }) => {
  await page.goto("/about");
  await expect(page).toHaveTitle("关于本站 · 世界在此");
  await expect(
    page.locator('link[rel="icon"][type="image/svg+xml"]'),
  ).toHaveAttribute("href", "/favicon.svg");
  const svg = await page.request.get("/favicon.svg");
  expect(svg.ok()).toBe(true);
  expect(await svg.text()).toContain("世界在此 · 星星");
  for (const [src, size] of [
    ["/favicon-32.png", 32],
    ["/apple-touch-icon.png", 180],
  ] as const) {
    const dimensions = await page.evaluate(
      (src) =>
        new Promise<number[]>((resolve, reject) => {
          const image = new Image();
          image.onload = () =>
            resolve([image.naturalWidth, image.naturalHeight]);
          image.onerror = () => reject(new Error("图标加载失败"));
          image.src = src;
        }),
      src,
    );
    expect(dimensions).toEqual([size, size]);
  }
  await page.goto("/login");
  await expect(page).toHaveTitle("登录 · 世界在此");
  await page.getByRole("link", { name: "注册", exact: true }).click();
  await expect(page).toHaveTitle("注册 · 世界在此");
  await page.goto("/works/work_01");
  await expect(page).toHaveTitle("作品详情 · 世界在此");
  await page.goto("/missing-page");
  await expect(page).toHaveTitle("页面不存在 · 世界在此");
});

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
