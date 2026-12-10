export type WorkReturn = { path: string; scrollY: number };

export function workReturn(state: unknown, fallback = "/"): WorkReturn {
  const value = (state as { workReturn?: unknown } | null)?.workReturn;
  if (!value || typeof value !== "object")
    return { path: fallback, scrollY: 0 };
  const target = value as Partial<WorkReturn>;
  if (
    typeof target.path !== "string" ||
    !target.path.startsWith("/") ||
    target.path.includes("\\")
  )
    return { path: fallback, scrollY: 0 };
  let url: URL;
  try {
    url = new URL(target.path, "http://local");
  } catch {
    return { path: fallback, scrollY: 0 };
  }
  if (
    url.origin !== "http://local" ||
    !/^\/(?:me\/(?:works|bookmarks)|users\/[^/]+)?$/.test(url.pathname)
  )
    return { path: fallback, scrollY: 0 };
  return {
    path: url.pathname + url.search,
    scrollY:
      typeof target.scrollY === "number" && Number.isFinite(target.scrollY)
        ? Math.max(0, target.scrollY)
        : 0,
  };
}

export function returnLabel(path: string) {
  if (/^\/works\/[^/]+$/.test(path)) return "返回作品详情";
  if (path.startsWith("/me/works")) return "返回我的作品";
  if (path.startsWith("/me/bookmarks")) return "返回我的收藏";
  if (path.startsWith("/users/")) return "返回个人主页";
  return "返回作品墙";
}
