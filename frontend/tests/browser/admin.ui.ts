import { test, expect } from "@playwright/test";
import { login, textDraft } from "./support";

async function adminLogin(page: Parameters<typeof login>[0]) {
  await page.goto("/login?returnTo=%2Fadmin");
  await page.getByLabel("邮箱地址", { exact: true }).fill("admin@example.com");
  await page.getByLabel("密码", { exact: true }).fill("HelloWorld2026");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

async function findUser(page: Parameters<typeof login>[0], email: string) {
  await page.getByLabel("搜索用户", { exact: true }).fill(email);
  await page.getByRole("button", { name: "查询", exact: true }).click();
  await expect
    .poll(() => new URL(page.url()).searchParams.get("q"))
    .toBe(email);
  await expect(page.locator("tbody tr")).toHaveCount(1);
  const row = page.getByRole("row").filter({
    has: page.getByRole("cell", { name: `${email} 已验证`, exact: true }),
  });
  await expect(row).toBeVisible();
  return row;
}

test("管理员展示星星标识与悬停说明并照常保存作品", async ({ page }) => {
  await adminLogin(page);
  const badge = page
    .locator(".admin-heading")
    .getByRole("img", { name: "管理员专属", exact: true });
  await expect(badge).toBeVisible();
  await expect(badge).toHaveAttribute("title", "管理员专属");
  await expect(badge.locator("svg")).toBeVisible();
  await expect(page.locator(".admin-heading .user-name__text")).toHaveText(
    "牌桌管理员",
  );
  await textDraft(page, "管理员的日常作品");
  await page.getByRole("button", { name: "保存草稿", exact: true }).click();
  await expect(page).toHaveURL(/\/publish\/[^/]+$/);
  await page.goto("/users/user_admin");
  await expect(
    page.locator("h1").getByRole("img", { name: "管理员专属", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("管理员的日常作品")).toHaveCount(0);
  await page.goto("/me/works?status=DRAFT");
  await expect(
    page.getByText("管理员的日常作品", { exact: true }),
  ).toBeVisible();
});

test("普通用户直接进入管理页面会被拒绝", async ({ page }) => {
  await login(page);
  await page.goto("/admin");
  await expect(page.getByText("需要管理员权限", { exact: true })).toBeVisible();
  await expect(page.locator(".admin-panel")).toHaveCount(0);
  await page.goto("/users/user_lin");
  await expect(page.locator("h1 .user-name__badge")).toHaveCount(0);
});

test("管理员查询用户并填写原因完成封禁解封", async ({ page }) => {
  await adminLogin(page);
  await page.getByRole("link", { name: "用户管理", exact: true }).click();
  const row = await findUser(page, "yu@example.com");
  await row.getByRole("button", { name: "封禁", exact: true }).click();
  await page.getByLabel("操作原因", { exact: true }).fill("浏览器测试排查异常");
  await page.getByRole("button", { name: "确认封禁", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("cell", { name: "已封禁", exact: true }),
  ).toBeVisible();
  await row.getByRole("button", { name: "解封", exact: true }).click();
  await page.getByLabel("操作原因", { exact: true }).fill("浏览器测试排查完成");
  await page.getByRole("button", { name: "确认解封", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("cell", { name: "正常", exact: true }),
  ).toBeVisible();
});

test("管理员确认删除公开评论和作品，取消操作保留作品", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/works/work_01");
  await page
    .getByLabel("评论内容", { exact: true })
    .fill("浏览器管理删除测试评论");
  await page.getByRole("button", { name: "发布评论" }).click();
  await expect(
    page.getByText("浏览器管理删除测试评论", { exact: true }),
  ).toBeVisible();
  await page.goto("/admin/comments");
  const comment = page.locator(".admin-content-card").first();
  const body = await comment.locator(".admin-comment-body").innerText();
  await comment.getByRole("button", { name: "删除评论", exact: true }).click();
  await page.getByLabel("操作原因", { exact: true }).fill("清理违规评论");
  await page.getByRole("button", { name: "确认删除评论", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.locator(".admin-comment-body").filter({ hasText: body }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "作品管理", exact: true }).click();
  const work = page.locator(".admin-content-card").first();
  const title = await work.locator("h3").innerText();
  await work.getByRole("button", { name: "删除作品", exact: true }).click();
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(work.locator("h3")).toHaveText(title);
  await work.getByRole("button", { name: "删除作品", exact: true }).click();
  await page.getByLabel("操作原因", { exact: true }).fill("清理违规作品");
  await page.getByRole("button", { name: "确认删除作品", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.locator(".admin-content-card h3").filter({ hasText: title }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "操作记录", exact: true }).click();
  await expect(page.locator(".admin-audit-entry")).toHaveCount(2);
  await expect(page.getByText("清理违规作品", { exact: true })).toBeVisible();
  await page
    .getByLabel("操作类型", { exact: true })
    .selectOption("COMMENT_DELETED");
  await page.getByRole("button", { name: "查询", exact: true }).click();
  await expect(page.locator(".admin-audit-entry")).toHaveCount(1);
  await expect(page.getByText("清理违规评论", { exact: true })).toBeVisible();
  await expect(page.getByText("清理违规作品", { exact: true })).toHaveCount(0);
});

test("移动端管理页面可查询记录，操作原因按文本显示", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await adminLogin(page);
  await page.getByRole("link", { name: "用户管理", exact: true }).click();
  const row = await findUser(page, "yu@example.com");
  await row.getByRole("button", { name: "封禁", exact: true }).click();
  await page
    .getByLabel("操作原因", { exact: true })
    .fill("<img src=x onerror=alert(1)>检查记录");
  await page.getByRole("button", { name: "确认封禁", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("link", { name: "操作记录", exact: true }).click();
  await expect(page.locator(".admin-audit-reason")).toHaveText(
    "<img src=x onerror=alert(1)>检查记录",
  );
  await expect(page.locator(".admin-audit-reason img")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("用户筛选响应未完成时等待结果，操作限定到目标用户", async ({ page }) => {
  await adminLogin(page);
  await page.getByRole("link", { name: "用户管理", exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(4);
  await page.evaluate(async () => {
    const clientPath = "/src/api/client.ts",
      mockPath = "/tests/mocks/server.ts";
    const client = await import(clientPath),
      mock = await import(mockPath);
    const state = window as unknown as {
      adminSearchStarted: boolean;
      releaseAdminSearch: () => void;
    };
    state.adminSearchStarted = false;
    const pending = new Promise<void>((resolve) => {
      state.releaseAdminSearch = resolve;
    });
    client.setTransport(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input), location.origin);
        if (
          url.pathname === "/api/v1/admin/users" &&
          url.searchParams.has("q")
        ) {
          state.adminSearchStarted = true;
          await pending;
        }
        return mock.mockFetch(input, init);
      },
    );
  });
  const result = findUser(page, "yu@example.com");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { adminSearchStarted: boolean })
            .adminSearchStarted,
      ),
    )
    .toBe(true);
  await expect(
    page.getByRole("button", { name: "封禁", exact: true }),
  ).toHaveCount(0);
  await page.evaluate(() =>
    (
      window as unknown as { releaseAdminSearch: () => void }
    ).releaseAdminSearch(),
  );
  const row = await result;
  await row.getByRole("button", { name: "封禁", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "星星收藏夹（@star_archive）",
  );
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(
    row.getByRole("cell", { name: "正常", exact: true }),
  ).toBeVisible();
});
