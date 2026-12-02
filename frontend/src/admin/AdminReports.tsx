import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { Report, ReportDecision } from "../api/generated";
import { queryClient } from "../api/cache";
import { Button, Empty, Loading, More, Notice } from "../shared/ui";
import { ReportCard } from "../reports/ReportCard";
import { AdminActionDialog } from "./AdminActionDialog";
import { useAdmin } from "./AdminLayout";

export default function AdminReports() {
  const admin = useAdmin();
  const [search, setSearch] = useSearchParams();
  const status = search.has("status") ? search.get("status") || "" : "PENDING",
    type = search.get("targetType") || "";
  const [selected, setSelected] = useState<{
    report: Report;
    decision: ReportDecision;
  }>();
  const [error, setError] = useState<unknown>();
  const list = useInfiniteQuery({
    queryKey: ["admin", "reports", admin.id, status, type],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      api("listAdminReports", undefined, {
        query: {
          status: status || undefined,
          targetType: type || undefined,
          cursor: pageParam,
          limit: 24,
        },
        signal,
      }),
    getNextPageParam: (page) => page.nextCursor || undefined,
    refetchOnWindowFocus: true,
  });
  const rows = list.data?.pages.flatMap((page) => page.items) || [];
  return (
    <section className="admin-panel">
      <h2>举报处理</h2>
      <p>核查公开内容，处理结果会保留在举报进度与操作记录中。</p>
      <form
        key={search.toString()}
        className="admin-filter"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          setSearch({
            status: String(form.get("status") || ""),
            targetType: String(form.get("targetType") || ""),
          });
        }}
      >
        <label className="field">
          处理状态
          <select name="status" aria-label="处理状态" defaultValue={status}>
            <option value="">全部状态</option>
            <option value="PENDING">待处理</option>
            <option value="RESOLVED">已处理</option>
            <option value="DISMISSED">已驳回</option>
          </select>
        </label>
        <label className="field">
          举报类型
          <select name="targetType" aria-label="举报类型" defaultValue={type}>
            <option value="">全部类型</option>
            <option value="WORK">作品</option>
            <option value="COMMENT">评论</option>
          </select>
        </label>
        <Button type="submit">查询</Button>
      </form>
      <Notice error={error || list.error} />
      {list.isPending ? (
        <Loading />
      ) : rows.length ? (
        <div className="report-list">
          {rows.map((report) => (
            <ReportCard key={report.id} report={report} showReporter>
              {report.status === "PENDING" && (
                <div className="report-actions">
                  <Button
                    className="danger"
                    onClick={() =>
                      setSelected({
                        report,
                        decision: report.target ? "DELETE" : "CLOSE",
                      })
                    }
                  >
                    {report.target ? "删除并处理" : "标记已处理"}
                  </Button>
                  <Button
                    onClick={() => setSelected({ report, decision: "DISMISS" })}
                  >
                    驳回举报
                  </Button>
                </div>
              )}
            </ReportCard>
          ))}
        </div>
      ) : (
        !list.error && <Empty>没有符合条件的举报。</Empty>
      )}
      <More
        hasMore={list.hasNextPage}
        load={() => list.fetchNextPage()}
        busy={list.isFetchingNextPage}
      />
      {selected && (
        <AdminActionDialog
          title={
            selected.decision === "DISMISS"
              ? "驳回举报"
              : selected.decision === "DELETE"
                ? "删除内容并处理举报"
                : "标记举报已处理"
          }
          description={
            selected.decision === "DELETE"
              ? `删除无法恢复。${selected.report.target?.rootComment ? `删除一级评论会一并删除全部回复（当前${selected.report.target.replyCount}条）。` : ""}请填写将展示给举报人的处理说明。`
              : "请填写将展示给举报人的处理说明。"
          }
          confirm="确认处理"
          onClose={() => setSelected(undefined)}
          onConfirm={async (reason) => {
            try {
              await api(
                "reviewReport",
                { decision: selected.decision, reason },
                {
                  params: { reportId: selected.report.id },
                  version:
                    selected.decision === "DELETE" &&
                    selected.report.targetType === "WORK"
                      ? selected.report.target?.version
                      : undefined,
                },
              );
              await queryClient.invalidateQueries();
              setError(undefined);
            } catch (failure) {
              if (
                failure instanceof ApiError &&
                [409, 412].includes(failure.status)
              ) {
                setSelected(undefined);
                await queryClient.invalidateQueries({
                  queryKey: ["admin", "reports"],
                });
                setError(failure);
              }
              throw failure;
            }
          }}
        />
      )}
    </section>
  );
}
