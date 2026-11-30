import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useInfiniteQuery } from "@tanstack/react-query";
import { api, ApiError } from "../api/client";
import { queryClient } from "../api/cache";
import type { AdminComment } from "../api/generated";
import { Button, Empty, Loading, More, Notice } from "../shared/ui";
import { UserName } from "../shared/UserName";
import { useAdmin } from "./AdminLayout";
import { AdminActionDialog } from "./AdminActionDialog";
import { AdminSearch } from "./AdminSearch";

export default function AdminComments() {
  const admin = useAdmin();
  const [search] = useSearchParams();
  const q = search.get("q") || "",
    workId = search.get("workId") || "",
    userId = search.get("userId") || "";
  const [selected, setSelected] = useState<AdminComment>();
  const list = useInfiniteQuery({
    queryKey: ["admin", "comments", admin.id, q, workId, userId],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      api("listAdminComments", undefined, {
        query: { q, workId, userId, cursor: pageParam, limit: 24 },
        signal,
      }),
    getNextPageParam: (page) => page.nextCursor || undefined,
  });
  const rows = list.data?.pages.flatMap((page) => page.items) || [];
  return (
    <section className="admin-panel">
      <h2>公开评论管理</h2>
      <p>搜索公开作品下的评论，并记录管理删除的原因。</p>
      <AdminSearch
        fields={[
          { name: "q", label: "搜索评论", placeholder: "评论内容或 ID" },
          { name: "workId", label: "作品 ID" },
          { name: "userId", label: "评论者 ID" },
        ]}
      />
      <Notice error={list.error} />
      {list.isPending ? (
        <Loading />
      ) : rows.length ? (
        <div className="admin-content-list">
          {rows.map((comment) => (
            <article className="admin-content-card" key={comment.id}>
              <div>
                <Link to={`/users/${encodeURIComponent(comment.author.id)}`}>
                  <UserName user={comment.author} />
                </Link>
                <p className="admin-comment-body">{comment.body}</p>
                <small>
                  {comment.rootId
                    ? "二级回复"
                    : `一级评论 · ${comment.replyCount} 条回复`}
                </small>
                <Link to={`/works/${encodeURIComponent(comment.workId)}`}>
                  查看所属作品
                </Link>
                <small>
                  {new Date(comment.createdAt).toLocaleString()} · {comment.id}
                </small>
              </div>
              <Button type="button" onClick={() => setSelected(comment)}>
                删除评论
              </Button>
            </article>
          ))}
        </div>
      ) : (
        !list.error && <Empty>没有匹配的公开评论</Empty>
      )}
      <More
        hasMore={!!list.hasNextPage}
        busy={list.isFetchingNextPage}
        load={() => void list.fetchNextPage()}
      />
      {selected && (
        <AdminActionDialog
          title="删除公开评论"
          confirm="确认删除评论"
          description={`即将删除 ${selected.author.displayName} 的这条${selected.rootId ? "回复" : "评论及其下全部回复"}。此操作无法恢复。`}
          onClose={() => setSelected(undefined)}
          onConfirm={async (reason) => {
            try {
              await api(
                "deleteAdminComment",
                { reason },
                { params: { commentId: selected.id } },
              );
            } catch (failure) {
              if (!(failure instanceof ApiError && failure.status === 404))
                throw failure;
            }
            await queryClient.invalidateQueries();
          }}
        />
      )}
    </section>
  );
}
