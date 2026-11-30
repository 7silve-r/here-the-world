import { useEffect, useId } from "react";
import { m } from "motion/react";
import {
  useInfiniteQuery,
  useQuery,
  type InfiniteData,
} from "@tanstack/react-query";
import {
  Link,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { ArrowUpRight, Plus } from "lucide-react";
import { api } from "../api/client";
import { Empty, Loading, More, Notice, Page, WorkGrid } from "../shared/ui";
import type { WorkCard, WorkPage } from "../api/generated";
import { Reveal } from "../shared/animation";
import { useReducedMotion } from "../shared/hooks";
import { UserName } from "../shared/UserName";
export default function Lists() {
  const { userId = "" } = useParams(),
    location = useLocation(),
    isUser = location.pathname.startsWith("/users/"),
    isBookmarks = location.pathname === "/me/bookmarks";
  const [search, setSearch] = useSearchParams();
  const status = search.get("status") || "";
  const tabId = useId();
  const reduced = useReducedMotion();
  const user = useQuery({
    queryKey: ["user", userId],
    queryFn: ({ signal }) =>
      api("getUser", undefined, { params: { userId }, signal }),
    enabled: isUser,
  });
  const list = useInfiniteQuery({
    queryKey: ["list", location.pathname, status],
    initialPageParam: undefined as string | undefined,
    placeholderData: (previous: InfiniteData<WorkPage> | undefined, query) =>
      query?.queryKey[1] === location.pathname ? previous : undefined,
    queryFn: ({ pageParam, signal }) =>
      api(
        isUser
          ? "listUserWorks"
          : isBookmarks
            ? "listMyBookmarks"
            : "listMyWorks",
        undefined,
        {
          params: { userId },
          query: {
            cursor: pageParam as string | undefined,
            limit: 24,
            status: !isUser && !isBookmarks && status ? status : undefined,
          },
          signal,
        },
      ),
    getNextPageParam: (p) => (p.hasMore ? p.nextCursor! : undefined),
  });
  const items = [
    ...new Map(
      list.data?.pages.flatMap((p) => p.items).map((w) => [w.id, w]),
    ).values(),
  ] as WorkCard[];
  useEffect(() => {
    const saved = location.state?.restoreScrollY;
    if (list.isPending || typeof saved !== "number" || !Number.isFinite(saved))
      return;
    const frame = requestAnimationFrame(() =>
      window.scrollTo(0, Math.max(0, saved)),
    );
    return () => cancelAnimationFrame(frame);
  }, [list.isPending, location.key]);
  return (
    <Page
      title={
        isUser ? (
          user.data ? (
            <UserName user={user.data} />
          ) : (
            "个人主页"
          )
        ) : isBookmarks ? (
          "我的收藏"
        ) : (
          "我的作品"
        )
      }
    >
      {isUser && user.data && (
        <Reveal className="profile-intro" delay={0.06}>
          <span className="avatar large">
            {user.data.avatarUrl ? (
              <img src={user.data.avatarUrl} alt="用户头像" />
            ) : (
              user.data.displayName[0]
            )}
          </span>
          <div>
            <p>
              @{user.data.username} · {user.data.publishedWorkCount} 件作品
            </p>
            <p>{user.data.bio}</p>
          </div>
        </Reveal>
      )}
      {!isUser && !isBookmarks && (
        <div className="list-toolbar">
          <div className="tabs">
            {[
              ["", "全部"],
              ["DRAFT", "草稿"],
              ["PROCESSING", "处理中"],
              ["PUBLISHED", "已发布"],
              ["FAILED", "失败"],
            ].map(([v, label]) => (
              <button
                key={v}
                className={status === v ? "active" : ""}
                aria-pressed={status === v}
                onClick={() =>
                  setSearch(
                    (previous) => {
                      const next = new URLSearchParams(previous);
                      if (v) next.set("status", v);
                      else next.delete("status");
                      return next;
                    },
                    { replace: true },
                  )
                }
              >
                {label}
                {status === v && (
                  <m.span
                    className="tab-indicator"
                    layoutId={tabId}
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 420, damping: 35 }
                    }
                  />
                )}
              </button>
            ))}
          </div>
          <Link className="button primary" to="/publish">
            <Plus size={16} />
            新作品
          </Link>
        </div>
      )}
      <Notice error={user.error || list.error} />
      {list.isPending ? (
        <Loading />
      ) : items.length ? (
        <WorkGrid items={items} editable={!isUser && !isBookmarks} />
      ) : (
        !list.error && (
          <Empty>
            还没有作品。
            <Link to="/publish">
              发布作品 <ArrowUpRight size={14} />
            </Link>
          </Empty>
        )
      )}
      <More
        hasMore={list.hasNextPage}
        load={() => list.fetchNextPage()}
        busy={list.isFetchingNextPage}
      />
    </Page>
  );
}
