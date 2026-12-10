import { useInfiniteQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import type { AdminAuditAction, AdminAuditTarget } from "../api/generated";
import { Button, Empty, Loading, More, Notice } from "../shared/ui";
import { useAdmin } from "./AdminLayout";

const actions: Record<AdminAuditAction, string> = {
  USER_BANNED: "封禁用户",
  USER_UNBANNED: "解封用户",
  WORK_DELETED: "删除作品",
  WORK_FEATURED: "设为精华",
  WORK_UNFEATURED: "取消精华",
  COMMENT_DELETED: "删除评论",
  REPORT_RESOLVED: "处理举报",
  REPORT_DISMISSED: "驳回举报",
};
const targets: Record<AdminAuditTarget, string> = {
  USER: "用户",
  WORK: "作品",
  COMMENT: "评论",
  REPORT: "举报",
};

export default function AdminAudit() {
  const admin = useAdmin();
  const [search, setSearch] = useSearchParams();
  const action = search.get("action") || "",
    targetType = search.get("targetType") || "";
  const actorId = search.get("actorId") || "",
    targetId = search.get("targetId") || "";
  const list = useInfiniteQuery({
    queryKey: [
      "admin",
      "audit",
      admin.id,
      action,
      targetType,
      actorId,
      targetId,
    ],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      api("listAdminAuditLogs", undefined, {
        query: {
          action: action || undefined,
          targetType: targetType || undefined,
          actorId,
          targetId,
          cursor: pageParam,
          limit: 24,
        },
        signal,
      }),
    getNextPageParam: (page) => page.nextCursor || undefined,
  });
  const rows = list.data?.pages.flatMap((page) => page.items) || [];
  return (
    <section className="admin-panel">
      <h2>管理员操作记录</h2>
      <p>
        查看已提交的封禁、解封和管理删除。原因及目标 ID
        会保留，已删除的内容不在这里存档。
      </p>
      <form
        key={search.toString()}
        className="admin-filter"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget),
            next = new URLSearchParams();
          for (const name of ["action", "targetType", "actorId", "targetId"]) {
            const value = String(form.get(name) || "").trim();
            if (value) next.set(name, value);
          }
          setSearch(next);
        }}
      >
        <label className="field">
          操作类型
          <select aria-label="操作类型" name="action" defaultValue={action}>
            <option value="">全部操作</option>
            {Object.entries(actions).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          目标类型
          <select
            aria-label="目标类型"
            name="targetType"
            defaultValue={targetType}
          >
            <option value="">全部目标</option>
            {Object.entries(targets).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          操作者 ID
          <input name="actorId" defaultValue={actorId} maxLength={64} />
        </label>
        <label className="field">
          目标 ID
          <input name="targetId" defaultValue={targetId} maxLength={64} />
        </label>
        <Button type="submit">查询</Button>
      </form>
      <Notice error={list.error} />
      {list.isPending ? (
        <Loading />
      ) : rows.length ? (
        <div className="admin-audit-list">
          {rows.map((row) => (
            <article className="admin-audit-entry" key={row.id}>
              <div className="admin-audit-summary">
                <strong>{actions[row.action]}</strong>
                <time dateTime={row.createdAt}>
                  {new Date(row.createdAt).toLocaleString()}
                </time>
              </div>
              <p className="admin-audit-reason">{row.reason}</p>
              <dl>
                <div>
                  <dt>操作者</dt>
                  <dd>
                    <Link to={`/users/${encodeURIComponent(row.actorId)}`}>
                      {row.actorName}
                    </Link>
                    <small>{row.actorId}</small>
                  </dd>
                </div>
                <div>
                  <dt>目标</dt>
                  <dd>
                    {targets[row.targetType]}
                    <small>{row.targetId}</small>
                  </dd>
                </div>
                <div>
                  <dt>请求编号</dt>
                  <dd>{row.requestId}</dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      ) : (
        !list.error && <Empty>没有匹配的操作记录</Empty>
      )}
      <More
        hasMore={!!list.hasNextPage}
        busy={list.isFetchingNextPage}
        load={() => void list.fetchNextPage()}
      />
    </section>
  );
}
