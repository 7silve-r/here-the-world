import { useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import {
  Bell,
  Bookmark,
  Heart,
  MessageCircle,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { api } from "../api/client";
import type { Notification } from "../api/generated";
import { useAuth } from "../shared/hooks";
import { Button, Empty, Loading, More, Notice, Page } from "../shared/ui";
import { UserName } from "../shared/UserName";
import "./notifications.css";
import { useNotificationCount } from "./useNotificationCount";

const descriptions: Record<Notification["type"], string> = {
  LIKE: "赞了你的作品",
  BOOKMARK: "有人收藏了你的作品",
  COMMENT: "评论了你的作品",
  REPLY: "回复了你的评论",
  REPORT_RESOLVED: "你的举报已处理",
  REPORT_DISMISSED: "你的举报已驳回",
};
const icons = {
  LIKE: Heart,
  BOOKMARK: Bookmark,
  COMMENT: MessageCircle,
  REPLY: MessageCircle,
  REPORT_RESOLVED: ShieldCheck,
  REPORT_DISMISSED: ShieldCheck,
};

export default function Notifications() {
  const { session } = useAuth();
  const [search, setSearch] = useSearchParams();
  const status = search.get("status") || "ALL";
  const cache = useQueryClient();
  const count = useNotificationCount();
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<unknown>();
  const list = useInfiniteQuery({
    queryKey: ["notifications", session?.user.id, status],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      api("listNotifications", undefined, {
        query: { status, cursor: pageParam, limit: 24 },
        signal,
      }),
    getNextPageParam: (page) => page.nextCursor || undefined,
    refetchOnWindowFocus: true,
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
  });
  const rows = Array.from(
    new Map(
      (list.data?.pages.flatMap((page) => page.items) || []).map((row) => [
        row.id,
        row,
      ]),
    ).values(),
  );
  async function read(id?: string) {
    if (busy) return;
    setBusy(id || "all");
    setError(undefined);
    try {
      if (id)
        await api("readNotification", undefined, {
          params: { notificationId: id },
        });
      else await api("readAllNotifications");
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["notifications"] }),
        cache.invalidateQueries({ queryKey: ["notification-count"] }),
      ]);
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(undefined);
    }
  }
  return (
    <Page eyebrow="NOTIFICATIONS" title="站内通知">
      <section className="notification-intro" aria-label="收件箱">
        <div className="notification-intro-copy">
          <span className="notification-kicker">
            <Mail size={15} aria-hidden="true" /> 收件箱
          </span>
          <h2>互动与处理结果</h2>
          <p>点赞、收藏、评论与回复，以及举报处理结果。</p>
          <span className="notification-privacy">
            <Bookmark size={13} aria-hidden="true" /> 收藏通知不显示收藏者身份
          </span>
        </div>
        <div className="notification-unread-summary">
          <span className="notification-envelope" aria-hidden="true">
            <Mail size={60} strokeWidth={1} />
            <span>✦</span>
          </span>
          <div>
            <span>未读消息</span>
            <strong>{count.data ? count.data.count : "—"}</strong>
          </div>
        </div>
      </section>
      <div className="notification-toolbar">
        <div className="notification-tabs" aria-label="通知状态">
          <button
            type="button"
            aria-pressed={status === "ALL"}
            onClick={() => setSearch({})}
          >
            全部通知
          </button>
          <button
            type="button"
            aria-pressed={status === "UNREAD"}
            onClick={() => setSearch({ status: "UNREAD" })}
          >
            未读通知
          </button>
        </div>
        <Button
          disabled={!!busy}
          busy={busy === "all"}
          onClick={() => void read()}
        >
          全部已读
        </Button>
      </div>
      <Notice error={error || list.error} />
      {list.isPending ? (
        <Loading />
      ) : rows.length ? (
        <div className="notification-list">
          {rows.map((row) => {
            const Icon = icons[row.type] || Bell;
            const target = row.reportId
              ? `/me/reports/${encodeURIComponent(row.reportId)}`
              : `/works/${encodeURIComponent(row.workId || "")}`;
            return (
              <article
                className="notification-card"
                data-unread={!row.readAt || undefined}
                key={row.id}
              >
                <span className="notification-symbol">
                  <Icon size={21} aria-hidden="true" />
                </span>
                <div className="notification-content">
                  <p>
                    {row.actor && (
                      <>
                        <UserName user={row.actor} />{" "}
                      </>
                    )}
                    {descriptions[row.type]}
                  </p>
                  {row.workTitle && (
                    <p className="notification-work">{row.workTitle}</p>
                  )}
                  <time dateTime={row.createdAt}>
                    {new Date(row.createdAt).toLocaleString("zh-CN")}
                  </time>
                  <div className="notification-actions">
                    {row.targetAvailable ? (
                      <Link
                        to={target}
                        onClick={() => {
                          if (!row.readAt) void read(row.id);
                        }}
                      >
                        {row.reportId ? "查看处理结果" : "查看作品"}
                      </Link>
                    ) : (
                      <span>内容已删除或不可用</span>
                    )}
                    {!row.readAt && (
                      <button
                        type="button"
                        disabled={!!busy}
                        onClick={() => void read(row.id)}
                      >
                        {busy === row.id ? "正在标记…" : "标为已读"}
                      </button>
                    )}
                  </div>
                </div>
                {!row.readAt && (
                  <span className="notification-dot" aria-label="未读" />
                )}
              </article>
            );
          })}
        </div>
      ) : (
        !list.error && (
          <Empty>
            {status === "UNREAD"
              ? "暂时没有未读通知。"
              : "还没有收到通知，新的互动会出现在这里。"}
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
