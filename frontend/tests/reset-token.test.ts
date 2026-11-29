import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { captureResetToken, clearResetToken } from "../src/auth/reset-token";

const replaceState = vi.fn();

beforeEach(() => {
  clearResetToken();
  replaceState.mockClear();
  vi.stubGlobal("location", {
    pathname: "/reset-password",
    search: "?returnTo=%2F",
    hash: "#token=reset%2Btest",
  });
  vi.stubGlobal("history", { state: { key: "route" }, replaceState });
});
afterEach(() => vi.unstubAllGlobals());

describe("password reset token", () => {
  it("captures the fragment and removes it without losing route state", () => {
    expect(captureResetToken()).toBe("reset+test");
    expect(replaceState).toHaveBeenCalledWith(
      { key: "route" },
      "",
      "/reset-password?returnTo=%2F",
    );
    location.hash = "";
    expect(captureResetToken()).toBe("reset+test");
    clearResetToken();
    expect(captureResetToken()).toBe("");
  });

  it("ignores fragments on other pages", () => {
    location.pathname = "/login";
    expect(captureResetToken()).toBe("");
    expect(replaceState).not.toHaveBeenCalled();
  });

  it("replaces a previous token when a new reset link is opened", () => {
    captureResetToken();
    location.hash = "#token=next";
    expect(captureResetToken()).toBe("next");
  });
});
