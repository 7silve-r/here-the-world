import { test, expect, register } from "./support";
import { fileURLToPath } from "node:url";
const fixture = (name: string) => fileURLToPath(new URL(`../../backend/app/src/test/resources/media/${name}`, import.meta.url));

for (const [kind, file] of [["文字", null], ["图片", "cover.jpg"], ["视频", "video.mp4"], ["音频", "audio.mp3"], ["音乐链接", null]] as const) {
  test(`发布${kind}作品并查看真实详情`, async ({ page, request, browser }) => {
    await register(page, request);
    await page.goto("/publish");
    await page.getByRole("button", { name: kind, exact: true }).click();
    const title = `真实${kind}-${crypto.randomUUID().slice(0, 8)}`;
    await page.getByLabel("作品标题", { exact: true }).fill(title);
    const body = kind === "文字"
      ? "## 真实笔记\n\n公式 $E=mc^2$\n\n```mermaid\nflowchart TD\nA[阅读]-->B[记录]\n```"
      : "真实接口作品说明";
    await page.getByLabel(kind === "文字" ? "正文" : "作品说明", { exact: true }).fill(body);
    if (file) {
      await page.locator('input[type="file"]').first().setInputFiles(kind === "视频"
        ? fileURLToPath(new URL("../.e2e-media/long-video.mp4", import.meta.url)) : fixture(file));
      await expect(page.getByText("准备好了", { exact: true }).first()).toBeVisible();
    }
    if (kind === "音乐链接") {
      await page.getByLabel("音乐分享链接或文案").fill("https://music.163.com/#/song?id=123");
      await page.getByRole("button", { name: "解析音乐链接" }).click();
      await expect(page.getByText("在原平台打开", { exact: false }).first()).toBeVisible();
    }
    const saved = page.waitForResponse(r => /\/api\/v1\/works$/.test(r.url()) && r.request().method() === "POST" && r.status() === 201);
    await page.getByRole("button", { name: "保存草稿" }).click();
    const work = (await (await saved).json()).data;
    expect(work.body).toBe(body);
    expect(work.featured).toBe(false);
    const anonymous = await browser.newContext();
    if (file) {
      const privateUrl = work.assets[0].url;
      expect(privateUrl).toContain("/media/private/assets/");
      expect((await page.request.get(privateUrl)).status()).toBe(200);
      expect((await anonymous.request.get(privateUrl)).status()).toBe(401);
    }
    const hidden = await anonymous.request.get(`${process.env.E2E_BASE_URL}/api/v1/works/${work.id}`);
    expect(hidden.status()).toBe(404);
    await page.getByRole("button", { name: "发布作品" }).click();
    await expect(page.getByRole("heading", { name: "作品已发布" })).toBeVisible();
    await page.getByRole("link", { name: "看看作品" }).click();
    if (kind === "文字") {
      const content = page.locator(".detail-text .markdown-body");
      await expect(content.locator(".katex")).toHaveCount(1);
      await expect(content.frameLocator('iframe[title="Mermaid 图表"]').locator("svg")).toBeVisible();
    }
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    expect((await anonymous.request.get(`${process.env.E2E_BASE_URL}/api/v1/works/${work.id}`)).status()).toBe(200);
    await anonymous.close();
    await page.getByRole("button", { name: /喜欢/ }).click();
    await page.getByRole("button", { name: /收藏/ }).click();
    await page.getByLabel("评论内容", { exact: true }).fill("真实浏览器评论");
    await page.getByRole("button", { name: "发布评论" }).click();
    await expect(page.getByText("真实浏览器评论", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "删除", exact: true }).click();
    await page.getByRole("button", { name: "确认删除评论", exact: true }).click();
    await expect(page.getByText("真实浏览器评论", { exact: true })).not.toBeVisible();
    if (kind === "视频" || kind === "音频") {
      if (kind === "视频") await expect.poll(() => page.locator("video")
        .evaluate(el => (el as HTMLMediaElement).duration)).toBeGreaterThan(300);
      const mediaUrl = await page.locator(kind === "视频" ? "video" : "audio")
        .evaluate(el => (el as HTMLMediaElement).currentSrc);
      expect(mediaUrl).toBeTruthy();
      const range = await request.get(mediaUrl!, { headers: { Range: "bytes=0-15" } });
      expect(range.status()).toBe(206);
      expect(range.headers()["content-range"]).toMatch(/^bytes 0-15\//);
    }
    await page.getByRole("button", { name: "删除作品", exact: true }).click();
    await page.getByRole("button", { name: "确认删除", exact: true }).click();
    await expect(page).not.toHaveURL(new RegExp(`/works/${work.id}`));
  });
}
