import { describe, expect, it } from "vitest";
import { workReturn, returnLabel } from "../src/shared/navigation";

describe("作品返回来源", () => {
  it("保留站内列表的筛选和滚动位置", () => {
    expect(
      workReturn({
        workReturn: { path: "/me/works?status=PUBLISHED", scrollY: 420 },
      }),
    ).toEqual({ path: "/me/works?status=PUBLISHED", scrollY: 420 });
    expect(returnLabel("/me/bookmarks")).toBe("返回我的收藏");
    expect(returnLabel("/users/u1")).toBe("返回个人主页");
    expect(returnLabel("/works/w1")).toBe("返回作品详情");
  });
  it("缺少来源或不支持的地址使用安全回退", () => {
    for (const path of [
      "https://evil.test",
      "//evil.test",
      "/\\evil.test",
      "/login",
      "/works/w1",
    ]) {
      expect(workReturn({ workReturn: { path, scrollY: 10 } }).path).toBe("/");
    }
    expect(workReturn(null, "/me/works")).toEqual({
      path: "/me/works",
      scrollY: 0,
    });
  });
  it("忽略无效滚动值", () => {
    for (const scrollY of [NaN, Infinity, -5, "300"]) {
      expect(workReturn({ workReturn: { path: "/", scrollY } }).scrollY).toBe(
        0,
      );
    }
  });
});
