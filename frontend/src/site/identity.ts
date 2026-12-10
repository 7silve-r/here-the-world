export const site = {
  name: "世界在此",
  sourceUrl: "https://github.com/7silve-r/here-the-world",
  icpFiling: "京ICP备2026086523号",
  icpUrl: "https://beian.miit.gov.cn/",
  publicSecurityFiling: "京公网安备11010802051635号",
  publicSecurityUrl:
    "https://beian.mps.gov.cn/#/query/webSearch?code=11010802051635",
} as const;

const titles: Record<string, string> = {
  "/": "作品墙",
  "/welcome": "作品墙",
  "/login": "登录",
  "/register": "注册",
  "/verify-email": "邮箱验证",
  "/forgot-password": "找回密码",
  "/reset-password": "重置密码",
  "/me/works": "我的作品",
  "/me/bookmarks": "我的收藏",
  "/me/reports": "我的举报",
  "/notifications": "站内通知",
  "/publish": "发布作品",
  "/settings": "设置",
  "/about": "关于本站",
  "/search": "搜索作品",
  "/games": "小游戏",
  "/games/snake": "贪吃蛇",
  "/games/tetris": "俄罗斯方块",
  "/games/gomoku": "五子棋",
  "/admin": "管理后台",
  "/admin/users": "用户管理",
  "/admin/works": "作品管理",
  "/admin/comments": "评论管理",
  "/admin/reports": "举报处理",
  "/admin/audit-logs": "操作记录",
};

export function pageTitle(pathname: string) {
  const path = pathname.replace(/\/+$/, "") || "/";
  const title =
    titles[path] ||
    (/^\/works\/[^/]+\/edit$/.test(path) ? "编辑作品" : undefined) ||
    (/^\/games\/gomoku\/[^/]+$/.test(path) ? "五子棋对局" : undefined) ||
    (/^\/works\/[^/]+$/.test(path) ? "作品详情" : undefined) ||
    (/^\/users\/[^/]+$/.test(path) ? "个人主页" : undefined) ||
    (/^\/publish\/[^/]+$/.test(path) ? "编辑作品" : undefined) ||
    (/^\/me\/reports\/[^/]+$/.test(path) ? "举报进度" : undefined) ||
    "页面不存在";
  return `${title} · ${site.name}`;
}
