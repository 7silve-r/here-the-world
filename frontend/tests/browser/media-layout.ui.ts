import { test, expect, type Locator, type Page } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { login } from "./support";

async function compose(page: Page, kind: string) {
  await login(page);
  await page.goto("/publish");
  await page.getByRole("button", { name: kind, exact: true }).click();
  await page.getByLabel("作品标题", { exact: true }).fill(`${kind}比例回归`);
}

async function png(page: Page, width: number, height: number) {
  const data = await page.evaluate(
    ({ width, height }) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d")!;
      context.fillStyle = "#b9d9aa";
      context.fillRect(0, 0, width, height);
      context.strokeStyle = "#694a32";
      context.lineWidth = 24;
      context.strokeRect(12, 12, width - 24, height - 24);
      return canvas.toDataURL("image/png").split(",")[1];
    },
    { width, height },
  );
  return {
    name: `${width}x${height}.png`,
    mimeType: "image/png",
    buffer: Buffer.from(data, "base64"),
  };
}

async function publish(page: Page) {
  await page.getByRole("button", { name: "发布作品", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "作品已发布", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "看看作品", exact: false }).click();
}

async function expectUncropped(media: Locator) {
  await expect
    .poll(() =>
      media.evaluate((element) =>
        element instanceof HTMLImageElement
          ? element.naturalWidth
          : (element as HTMLVideoElement).videoWidth,
      ),
    )
    .toBeGreaterThan(0);
  const size = await media.evaluate((element) => {
    const image = element instanceof HTMLImageElement;
    const video = element as HTMLVideoElement;
    const rect = element.getBoundingClientRect();
    const frame = element.closest("figure") || element.parentElement!;
    const frameRect = frame.getBoundingClientRect(),
      style = getComputedStyle(frame);
    const inset = [
      style.paddingLeft,
      style.paddingRight,
      style.borderLeftWidth,
      style.borderRightWidth,
    ].reduce((sum, value) => sum + parseFloat(value), 0);
    return {
      ratio: image
        ? element.naturalWidth / element.naturalHeight
        : video.videoWidth / video.videoHeight,
      width: rect.width,
      height: rect.height,
      frameWidth: frameRect.width - inset,
      fit: getComputedStyle(element).objectFit,
      screenHeight: innerHeight,
      pageWidth: document.documentElement.scrollWidth,
      screenWidth: innerWidth,
    };
  });
  expect(size.fit).toBe("contain");
  expect(Math.abs(size.width / size.height - size.ratio)).toBeLessThan(0.01);
  expect(size.height).toBeLessThanOrEqual(
    Math.min(size.screenHeight * 0.8, 900) + 1,
  );
  expect(Math.abs(size.frameWidth - size.width)).toBeLessThan(2);
  expect(size.pageWidth).toBeLessThanOrEqual(size.screenWidth + 1);
}

for (const viewport of [
  { width: 1280, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`${viewport.width}宽详情页的多张图片分别保留原比例`, async ({
    page,
  }, info) => {
    await page.setViewportSize(viewport);
    await compose(page, "图片");
    for (const [index, [width, height]] of [
      [1000, 1000],
      [600, 1200],
      [1600, 900],
    ].entries()) {
      await page
        .getByLabel("作品图片（按选择顺序）", { exact: true })
        .setInputFiles(await png(page, width, height));
      await expect(page.getByText("准备好了", { exact: true })).toHaveCount(
        index + 1,
      );
    }
    await publish(page);
    const images = page.locator(".image-group img");
    await expect(images).toHaveCount(3);
    for (const image of await images.all()) await expectUncropped(image);
    await page.screenshot({
      path: info.outputPath("images.png"),
      fullPage: true,
    });
  });
}

for (const [shape, file, viewport] of [
  ["正方形", "../fixtures/square.mp4", { width: 1280, height: 900 }],
  ["竖向", "../fixtures/portrait.mp4", { width: 1280, height: 900 }],
  [
    "横向",
    "../../../backend/app/src/test/resources/media/video.mp4",
    { width: 1280, height: 900 },
  ],
  ["手机竖向", "../fixtures/portrait.mp4", { width: 390, height: 844 }],
] as const) {
  test(`${shape}视频窗口跟随实际画面比例`, async ({ page }, info) => {
    await page.setViewportSize(viewport);
    await compose(page, "视频");
    await page
      .getByLabel("作品视频", { exact: true })
      .setInputFiles(fileURLToPath(new URL(file, import.meta.url)));
    await expect(page.getByText("准备好了", { exact: true })).toBeVisible();
    await publish(page);
    await expectUncropped(page.locator(".media-detail video"));
    await page.screenshot({
      path: info.outputPath("video.png"),
      fullPage: true,
    });
  });
}

test("音乐链接详情中的正方形封面完整显示", async ({ page }) => {
  await compose(page, "音乐链接");
  await page
    .getByLabel("音乐分享链接或文案", { exact: true })
    .fill("https://music.163.com/#/song?id=123");
  await page
    .getByRole("button", { name: "解析音乐链接", exact: false })
    .click();
  await expect(
    page.getByText("将在原平台打开", { exact: false }),
  ).toBeVisible();
  await page.getByText("自定义封面（可选）", { exact: true }).click();
  await page
    .getByLabel("封面图片", { exact: true })
    .setInputFiles(await png(page, 1000, 1000));
  await expect(page.getByText("准备好了", { exact: true })).toBeVisible();
  await publish(page);
  await expectUncropped(page.locator(".music-detail .artwork > img"));
});
