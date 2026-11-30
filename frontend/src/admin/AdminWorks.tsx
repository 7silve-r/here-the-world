import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useInfiniteQuery } from "@tanstack/react-query";
import { api, ApiError } from "../api/client";
import { queryClient } from "../api/cache";
import type { WorkCard } from "../api/generated";
import { Button, Empty, Loading, More, Notice, kindNames } from "../shared/ui";
import { UserName } from "../shared/UserName";
import { useAdmin } from "./AdminLayout";
import { AdminActionDialog } from "./AdminActionDialog";
import { AdminSearch } from "./AdminSearch";

export default function AdminWorks() {
  const admin = useAdmin();
  const [search] = useSearchParams();
  const q = search.get("q") || "",
    ownerId = search.get("ownerId") || "";
  const [selected, setSelected] = useState<WorkCard>();
  const [error, setError] = useState<unknown>();
  const list = useInfiniteQuery({
    queryKey: ["admin", "works", admin.id, q, ownerId],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      api("listAdminWorks", undefined, {
        query: { q, ownerId, cursor: pageParam, limit: 24 },
        signal,
      }),
    getNextPageParam: (page) => page.nextCursor || undefined,
  });
  const rows = list.data?.pages.flatMap((page) => page.items) || [];
  return (
    <section className="admin-panel">
      <h2>公开作品管理</h2>
      <p>
        处理已发布的作品；草稿继续仅作者可见。删除作品会一并移除其评论、点赞和收藏。
      </p>
      <AdminSearch
        fields={[
          { name: "q", label: "搜索作品", placeholder: "作品标题或 ID" },
          { name: "ownerId", label: "作者 ID" },
        ]}
      />
      <Notice error={list.error} />
      <Notice error={error} />
      {list.isPending ? (
        <Loading />
      ) : rows.length ? (
        <div className="admin-content-list">
          {rows.map((work) => (
            <article className="admin-content-card" key={work.id}>
              <div>
                <h3>
                  <Link to={`/works/${encodeURIComponent(work.id)}`}>
                    {work.title || "无标题作品"}
                  </Link>
                </h3>
                <Link to={`/users/${encodeURIComponent(work.author.id)}`}>
                  <UserName user={work.author} />
                </Link>
                <p>{work.excerpt || "媒体作品"}</p>
                <small>
                  {kindNames[work.kind]} · 版本 {work.version} · {work.id}
                </small>
              </div>
              <Button
                type="button"
                onClick={() => {
                  setError(undefined);
                  setSelected(work);
                }}
              >
                删除作品
              </Button>
            </article>
          ))}
        </div>
      ) : (
        !list.error && <Empty>没有匹配的公开作品</Empty>
      )}
      <More
        hasMore={!!list.hasNextPage}
        busy={list.isFetchingNextPage}
        load={() => void list.fetchNextPage()}
      />
      {selected && (
        <AdminActionDialog
          title="删除公开作品"
          confirm="确认删除作品"
          description={`即将删除《${selected.title || "无标题作品"}》及其评论、点赞、收藏。此操作无法恢复。`}
          onClose={() => setSelected(undefined)}
          onConfirm={async (reason) => {
            try {
              await api(
                "deleteAdminWork",
                { reason },
                { params: { workId: selected.id }, version: selected.version },
              );
            } catch (failure) {
              if (failure instanceof ApiError && failure.status === 412) {
                setSelected(undefined);
                setError(failure);
                await queryClient.invalidateQueries({
                  queryKey: ["admin", "works"],
                });
                return;
              }
              if (!(failure instanceof ApiError && failure.status === 404))
                throw failure;
            }
            queryClient.removeQueries({
              queryKey: ["work", selected.id],
              exact: true,
            });
            window.dispatchEvent(
              new CustomEvent("htw:deleted", { detail: selected.id }),
            );
            await queryClient.invalidateQueries();
          }}
        />
      )}
    </section>
  );
}
