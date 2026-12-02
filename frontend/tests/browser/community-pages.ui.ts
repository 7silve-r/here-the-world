import { test, expect } from "@playwright/test";
import { login } from "./support";

test("首页账号按钮有实色底且可完成登录退出", async ({ page }, info) => {
  await page.goto("/");
  const entry = page.getByRole("link", { name: "登录 / 注册", exact: true });
  await expect(entry).toBeVisible();
  expect(
    await entry.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    ),
  ).toBe("rgb(255, 244, 216)");
  await entry.click();
  await page.getByLabel("邮箱地址", { exact: true }).fill("world@example.com");
  await page.getByLabel("密码", { exact: true }).fill("HelloWorld2026");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL("http://localhost:15174/");
  await expect(
    page.getByRole("button", { name: "退出登录", exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: info.outputPath("home-account-mobile.png") });
  await page.getByRole("button", { name: "退出登录", exact: true }).click();
  await expect(entry).toBeVisible();
  await expect(page).toHaveURL("http://localhost:15174/");
});

test("通知举报关于都有独立导航徽章，源码只放在关于本站", async ({
  page,
}, info) => {
  await login(page);
  await page.getByRole("button", { name: "展开导航", exact: true }).click();
  const navigation = page.getByRole("navigation", { name: "主导航" });
  for (const [label, character] of [
    ["站内通知", "fernet"],
    ["我的举报", "yuki"],
    ["关于本站", "sora"],
  ]) {
    await expect(
      navigation
        .getByRole("link", { name: label, exact: true })
        .locator(`.character-badge[data-character="${character}"]`),
    ).toBeVisible();
  }
  await expect(navigation.locator('a[href*="github.com"]')).toHaveCount(0);
  await navigation.getByRole("link", { name: "关于本站", exact: true }).click();
  await expect(page.locator(".page-character")).toHaveAttribute(
    "data-character",
    "sora",
  );
  await expect(
    page.getByText("欢迎查看实现、提出问题，或分享你的想法。", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("世界很大，先在这里遇见。", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "GitHub · 项目源码" }),
  ).toBeVisible();
  await expect(page.locator(".page-heading")).toHaveCSS("opacity", "1");
  await page.screenshot({
    path: info.outputPath("about-desktop.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: info.outputPath("about-mobile.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("我的举报以独立记录页呈现并能读取提交详情", async ({ page }, info) => {
  await login(page);
  await page.goto("/works/work_01");
  await page.getByRole("button", { name: "举报作品", exact: true }).click();
  await page.getByLabel("举报原因", { exact: true }).fill("本次页面回归记录");
  await page.getByRole("button", { name: "提交举报", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "查看举报进度", exact: true }),
  ).toBeVisible();
  await page.goto("/me/reports");
  await expect(page.locator(".report-intro")).toBeVisible();
  await expect(page.locator(".page-character")).toHaveAttribute(
    "data-character",
    "yuki",
  );
  await expect(
    page.getByText("举报原因：本次页面回归记录", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".page-heading")).toHaveCSS("opacity", "1");
  await page.screenshot({
    path: info.outputPath("reports-desktop.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: info.outputPath("reports-mobile.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
