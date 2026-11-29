import { beforeEach, describe, expect, it } from "vitest";
import { cooldownRemaining, saveCooldown } from "../src/auth/cooldown";

beforeEach(() => sessionStorage.clear());

describe("邮箱冷却截止时间", () => {
  it("重建页面后可恢复接口返回的冷却时间", () => {
    saveCooldown("verify-email", "USER@example.com", 60, 1000);
    expect(cooldownRemaining("verify-email", " user@example.com ", 1000)).toBe(60);
    expect(cooldownRemaining("verify-email", "user@example.com", 6500)).toBe(55);
  });
  it("后台停留后按实际时间到期而非累计定时器次数", () => {
    saveCooldown("verify-email", "a@example.com", 60, 1000);
    expect(cooldownRemaining("verify-email", "a@example.com", 61_001)).toBe(0);
  });
  it("不同邮箱和找回密码冷却互相独立", () => {
    saveCooldown("verify-email", "a@example.com", 60, 1000);
    expect(cooldownRemaining("verify-email", "b@example.com", 1000)).toBe(0);
    expect(cooldownRemaining("forgot-password", "a@example.com", 1000)).toBe(0);
  });
  it("无效存储和无效时长不会产生无限冷却", () => {
    sessionStorage.setItem("htw.cooldown:verify-email:a@example.com", "invalid");
    expect(cooldownRemaining("verify-email", "a@example.com", 1000)).toBe(0);
    saveCooldown("verify-email", "a@example.com", NaN, 1000);
    expect(cooldownRemaining("verify-email", "a@example.com", 1000)).toBe(0);
  });
});
