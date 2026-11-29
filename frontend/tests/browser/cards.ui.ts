import { test, expect } from "@playwright/test";
import { login, textDraft } from "./support";

test("列表文字封面使用当前主题浅色且渐变与背景一致", async ({ page }) => {
  await login(page);
  await textDraft(page, "封面主题回归");
  await page.getByRole("button", { name: "保存草稿", exact: true }).click();
  await expect(page).toHaveURL(/\/publish\/[^/]+$/);
  await page.goto("/me/works?status=DRAFT");
  await expect(page.locator(".grid-card .poem").first()).toBeVisible();
  const colors = await page.locator(".grid-card .art-text").first().evaluate((card) => {
    const original = card.getAttribute("class")!;
    const variants = [];
    for (let tone = 0; tone < 5; tone++) {
      card.classList.remove("tone-0", "tone-1", "tone-2", "tone-3", "tone-4");
      card.classList.add(`tone-${tone}`);
      variants.push({
        background: getComputedStyle(card.querySelector(".poem")!).backgroundColor,
        text: getComputedStyle(card.querySelector(".poem")!).color,
        gradient: getComputedStyle(card, "::after").backgroundImage,
      });
    }
    card.setAttribute("class", original);
    return variants;
  });
  expect(colors).toHaveLength(5);
  const luminance = (color: string) => {
    const channels = color.match(/\d+/g)!.slice(0, 3).map(Number).map((value) => {
      const channel = value / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  };
  for (const color of colors) {
    const background = luminance(color.background), text = luminance(color.text);
    expect((Math.max(background, text) + 0.05) / (Math.min(background, text) + 0.05)).toBeGreaterThanOrEqual(4.5);
    expect(color.gradient).toContain(color.background);
  }
});
