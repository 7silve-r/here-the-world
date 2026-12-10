import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, m } from "motion/react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUpRight,
  AudioLines,
  Star,
  Check,
  Compass,
  Image,
  LoaderCircle,
  Plus,
  Settings,
  Type,
  User,
  Video,
  Shield,
  Bell,
  Flag,
  Info,
  Search,
  Gamepad2,
} from "lucide-react";
import type { WorkCard } from "../api/generated";
import { api, ApiError, refreshSession } from "../api/client";
import { useAuth, useReducedMotion } from "./hooks";
import { UserName } from "./UserName";
import { Reveal, softEase } from "./animation";
import { coverName, prepareWork, transitionRoute } from "./cover-transition";
import { requestWallAction } from "../wall/interaction";
import { feedSnapshot, subscribeFeed, wallMemory } from "../feed/provider";
import { workReturn, returnLabel } from "./navigation";
import { useNotificationCount } from "../notifications/useNotificationCount";
const navContext = createContext({
  open: false,
  setOpen: (_value: boolean) => {},
});
export const useNavigation = () => useContext(navContext);
export function NavigationProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useLayoutEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
  return (
    <navContext.Provider value={{ open, setOpen }}>
      {children}
    </navContext.Provider>
  );
}
export const kindNames = {
  TEXT: "文字",
  IMAGE: "图片",
  VIDEO: "视频",
  AUDIO: "音频",
  MUSIC_LINK: "音乐链接",
} as const;
export const kindIcons = {
  TEXT: Type,
  IMAGE: Image,
  VIDEO: Video,
  AUDIO: AudioLines,
  MUSIC_LINK: AudioLines,
};
export function Button({
  children,
  busy,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  busy?: boolean;
}) {
  return (
    <button
      {...props}
      disabled={props.disabled || busy}
      className={`button ${className}`}
      aria-busy={busy}
    >
      {busy && <LoaderCircle className="spin" size={16} />} {children}
    </button>
  );
}

export function Notice({
  error,
  message,
}: {
  error?: unknown;
  message?: string;
}) {
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    setRemaining(error instanceof ApiError ? error.retryAfter : 0);
  }, [error]);
  useEffect(() => {
    if (remaining > 0) {
      const t = setTimeout(() => setRemaining((v) => v - 1), 1000);
      return () => clearTimeout(t);
    }
  }, [remaining]);
  if (!error && !message) return null;
  return (
    <m.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className={`notice ${error ? "error" : ""}`}
      role={error ? "alert" : "status"}
    >
      {!error && message && /成功|已保存|已更新|已发布/.test(message) && (
        <Check size={16} className="confirm-check" />
      )}
      <span>
        {error instanceof Error ? error.message : message || "请求失败"}
        {remaining > 0 && ` · ${remaining} 秒后可重试`}
      </span>
      {error instanceof ApiError && (
        <>
          <small>请求编号 {error.requestId}</small>
          {error.details.map((d, i) => (
            <small key={i}>
              {d.field ? `${d.field}：` : ""}
              {d.message}
            </small>
          ))}
        </>
      )}
    </m.div>
  );
}
export function Loading() {
  return (
    <div className="empty" role="status">
      <LoaderCircle className="spin" />
      <p>加载中…</p>
    </div>
  );
}
export function Empty({ children = "暂无内容" }: { children?: ReactNode }) {
  return (
    <div className="empty">
      <p>{children}</p>
      <Link to="/">
        返回首页 <ArrowUpRight size={14} />
      </Link>
    </div>
  );
}
export function Page({
  children,
  eyebrow,
  title,
}: {
  children: ReactNode;
  eyebrow?: string;
  title: ReactNode;
}) {
  const reduced = useReducedMotion();
  return (
    <main className="page" data-still={reduced || undefined}>
      <Reveal className="page-heading">
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
      </Reveal>
      {children}
    </main>
  );
}
export function NavigationToggle() {
  const { open, setOpen } = useNavigation();
  const location = useLocation();
  const { pathname } = location;
  const editing = pathname.match(/^\/works\/([^/]+)\/edit$/);
  const target = editing
    ? { path: `/works/${editing[1]}`, scrollY: 0 }
    : workReturn(
        location.state,
        pathname.startsWith("/publish") ? "/me/works" : "/",
      );
  const label = returnLabel(target.path);
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  return (
    <>
      <button
        className="icon-button menu-button floating-navigation-toggle"
        aria-expanded={open}
        aria-controls="main-navigation"
        aria-label={open ? "收起导航" : "展开导航"}
        data-still={reduced || undefined}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <m.svg
          className="navigation-cross"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <m.path animate={{ d: open ? "M6 6L18 18" : "M4 7L20 7" }} />
          <m.path d="M4 12L20 12" animate={{ opacity: open ? 0 : 1 }} />
          <m.path animate={{ d: open ? "M6 18L18 6" : "M4 17L20 17" }} />
        </m.svg>
      </button>
      {(pathname.startsWith("/works/") || pathname.startsWith("/publish")) && (
        <button
          type="button"
          className="icon-button floating-navigation-toggle wall-return-button"
          aria-label={label}
          title={label}
          onClick={() => {
            setOpen(false);
            transitionRoute(() =>
              navigate(target.path, {
                state: editing
                  ? location.state
                  : { restoreScrollY: target.scrollY },
              }),
            );
          }}
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
      )}
    </>
  );
}
export function Navigation() {
  const { open, setOpen } = useNavigation(),
    { session } = useAuth(),
    location = useLocation();
  const navigate = useNavigate();
  const unread = useNotificationCount();
  const reduced = useReducedMotion();
  useSyncExternalStore(subscribeFeed, feedSnapshot);
  const links = [
    ["/", "作品墙", Compass],
    ["/search", "搜索作品", Search],
    ["/me/works", "我的作品", Image],
    [
      session ? `/users/${encodeURIComponent(session.user.id)}` : "/login",
      "个人主页",
      User,
    ],
    ["/publish", "发布作品", Plus],
    ["/me/bookmarks", "我的收藏", Star],
    ["/notifications", "站内通知", Bell],
    ["/me/reports", "我的举报", Flag],
    ["/games", "小游戏", Gamepad2],
    ["/settings", "设置", Settings],
    ["/about", "关于本站", Info],
  ] as const;
  return (
    <AnimatePresence>
      {open && (
        <m.nav
          key="navigation"
          initial={reduced ? false : { opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{
            duration: reduced ? 0 : 0.16,
            ease: softEase,
          }}
          style={{ transformOrigin: "top left" }}
          id="main-navigation"
          className="navigation floating-navigation"
          aria-label="主导航"
          data-still={reduced || undefined}
        >
          <div className="navigation-title">
            世界在此<span>.</span>
          </div>
          <div className="nav-links">
            {links.map(([to, label, Icon]) => (
              <Link
                key={label}
                to={to}
                className={location.pathname === to ? "active" : ""}
                aria-current={location.pathname === to ? "page" : undefined}
                onClick={(e) => {
                  setOpen(false);
                  if (
                    to !== "/" ||
                    e.button ||
                    e.metaKey ||
                    e.ctrlKey ||
                    e.shiftKey ||
                    e.altKey
                  )
                    return;
                  e.preventDefault();
                  transitionRoute(() => navigate("/"));
                }}
              >
                <Icon size={18} aria-hidden="true" />
                <span className="nav-label">{label}</span>
                {to === "/notifications" && session && !!unread.data?.count && (
                  <span
                    className="nav-unread"
                    aria-label={`${unread.data.count} 条未读`}
                  >
                    {unread.data.count > 99 ? "99+" : unread.data.count}
                  </span>
                )}
              </Link>
            ))}
            {session?.user.role === "ADMIN" && (
              <Link
                to="/admin"
                onClick={() => setOpen(false)}
                className={
                  location.pathname.startsWith("/admin") ? "active" : ""
                }
              >
                <Shield size={18} aria-hidden="true" />
                <span className="nav-label">管理后台</span>
              </Link>
            )}
          </div>
          {location.pathname === "/" && (
            <div className="navigation-wall-controls">
              <div className="navigation-wall-actions">
                <Button onClick={() => requestWallAction("center")}>
                  回到中心
                </Button>
                <Button onClick={() => requestWallAction("explore")}>
                  刷新作品
                </Button>
                <Button onClick={() => requestWallAction("clear")}>
                  收起卡片
                </Button>
              </div>
              {(wallMemory.expired || wallMemory.error) && (
                <>
                  <Notice
                    message={
                      wallMemory.expired
                        ? "浏览会话已过期，刷新以查看最新作品。"
                        : undefined
                    }
                    error={
                      wallMemory.error ? new Error(wallMemory.error) : undefined
                    }
                  />
                  <Button onClick={() => requestWallAction("retry")}>
                    重新加载作品
                  </Button>
                </>
              )}
            </div>
          )}
        </m.nav>
      )}
    </AnimatePresence>
  );
}
export function Artwork({
  work,
  priority = false,
  sharedCover = false,
  wallCard = false,
}: {
  work: WorkCard;
  priority?: boolean;
  sharedCover?: boolean;
  wallCard?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const [imageUrl, setImageUrl] = useState(work.cover?.url);
  const [imageAttempt, setImageAttempt] = useState(0);
  const retried = useRef(false),
    request = useRef(new AbortController());
  useEffect(() => {
    setFailed(false);
    setImageUrl(work.cover?.url);
    setImageAttempt(0);
    retried.current = false;
    request.current = new AbortController();
    return () => request.current.abort();
  }, [work.id, work.cover?.url]);
  async function reloadCover() {
    const signal = request.current.signal;
    if (retried.current) {
      setFailed(true);
      return;
    }
    retried.current = true;
    try {
      if (imageUrl?.includes("/media/private/")) await refreshSession();
      if (signal.aborted) return;
      const latest = await api("getWork", undefined, {
        params: { workId: work.id },
        signal,
      });
      if (latest.cover?.url) {
        setImageUrl(latest.cover.url);
        setImageAttempt((value) => value + 1);
      } else setFailed(true);
    } catch {
      if (!signal.aborted) setFailed(true);
    }
  }
  const Icon = kindIcons[work.kind];
  return (
    <div
      className={`artwork art-${work.kind.toLowerCase()} tone-${Array.from(work.id).reduce((sum, char) => sum + char.charCodeAt(0), 0) % 5}`}
    >
      {work.cover && !failed ? (
        <img
          key={`${work.id}:${imageAttempt}`}
          src={imageUrl}
          draggable={false}
          alt=""
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          data-work-cover={work.id}
          style={
            sharedCover ? { viewTransitionName: coverName(work.id) } : undefined
          }
          onError={() => void reloadCover()}
        />
      ) : work.kind === "TEXT" ? (
        <div className="poem">
          {!wallCard && <span className="quote-mark">“</span>}
          <p>{work.excerpt}</p>
          <span className="poem-rule" />
        </div>
      ) : work.kind === "AUDIO" ? (
        <div className="sound-art">
          <AudioLines size={52} strokeWidth={0.8} />
          <div className="waveform">
            {Array.from({ length: 31 }, (_, i) => (
              <i
                key={i}
                style={
                  {
                    height: 10 + Math.abs(Math.sin(i * 2.7)) * 46,
                    "--bar": i,
                  } as CSSProperties
                }
              />
            ))}
          </div>
        </div>
      ) : work.kind === "MUSIC_LINK" ? (
        <div className="record-art">
          <div className="record" />
        </div>
      ) : (
        <div className="fallback-art">
          <Icon size={40} strokeWidth={0.8} />
          <span>{failed ? "封面加载失败" : kindNames[work.kind]}</span>
        </div>
      )}
      {wallCard ? (
        <span className="wall-kind-text">{kindNames[work.kind]}</span>
      ) : (
        <span className="kind-badge">
          <Icon size={12} />
          {kindNames[work.kind]}
        </span>
      )}
      <div className="card-caption">
        <span>
          <UserName user={work.author} />{" "}
          {!wallCard && <ArrowUpRight size={13} />}
        </span>
        <h3>{work.title}</h3>
      </div>
      {work.kind === "VIDEO" && <span className="play-disc">▶</span>}
    </div>
  );
}
export function WorkGrid({
  items,
  editable = false,
}: {
  items: WorkCard[];
  editable?: boolean;
}) {
  const reduced = useReducedMotion();
  const navigate = useNavigate();
  const location = useLocation();
  const opening = useRef(false);
  return (
    <div className="work-grid">
      <AnimatePresence initial={true} mode="popLayout">
        {items.map((w, index) => (
          <m.div
            key={w.id}
            className="grid-cell"
            layout="position"
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: reduced ? 1 : 0.98 }}
            transition={{
              duration: reduced ? 0 : 0.3,
              delay: reduced ? 0 : Math.min(index, 7) * 0.025,
              ease: softEase,
              layout: { type: "spring", stiffness: 360, damping: 36 },
            }}
          >
            <Link
              className="grid-card"
              key={w.id}
              to={
                editable && w.status !== "PUBLISHED"
                  ? `/publish/${encodeURIComponent(w.id)}`
                  : `/works/${encodeURIComponent(w.id)}`
              }
              onPointerEnter={() => {
                if (w.status === "PUBLISHED") void prepareWork(w.id);
              }}
              onClick={async (e) => {
                if (
                  e.button ||
                  e.metaKey ||
                  e.ctrlKey ||
                  e.shiftKey ||
                  e.altKey
                )
                  return;
                e.preventDefault();
                const state = {
                  workReturn: {
                    path: location.pathname + location.search,
                    scrollY: window.scrollY,
                  },
                };
                if (editable && w.status !== "PUBLISHED") {
                  navigate(`/publish/${encodeURIComponent(w.id)}`, { state });
                  return;
                }
                if (opening.current) return;
                opening.current = true;
                const anchor = e.currentTarget;
                const image = anchor.querySelector<HTMLImageElement>(
                  "img[data-work-cover]",
                );
                await prepareWork(w.id);
                if (!anchor.isConnected) {
                  opening.current = false;
                  return;
                }
                if (image?.isConnected)
                  image.style.viewTransitionName = coverName(w.id);
                transitionRoute(() =>
                  navigate(`/works/${encodeURIComponent(w.id)}`, { state }),
                );
                opening.current = false;
              }}
            >
              <Artwork work={w} />
              <div className="grid-meta">
                <span>
                  {w.status === "PUBLISHED" ? (
                    <UserName user={w.author} />
                  ) : (
                    (
                      {
                        DRAFT: "草稿",
                        PROCESSING: "处理中",
                        FAILED: "处理失败",
                      } as Record<string, string>
                    )[w.status]
                  )}
                </span>
                <span>♡ {w.stats.likeCount}</span>
              </div>
            </Link>
          </m.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
export function Success({ children }: { children: ReactNode }) {
  return (
    <p className="success">
      <Check size={16} className="confirm-check" />
      {children}
    </p>
  );
}
export function More({
  hasMore,
  load,
  busy,
}: {
  hasMore: boolean;
  load: () => void;
  busy: boolean;
}) {
  return hasMore ? (
    <div className="more">
      <Button onClick={load} busy={busy}>
        继续看看 <ArrowDown size={15} />
      </Button>
    </div>
  ) : null;
}
