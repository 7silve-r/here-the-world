import { useInfiniteQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import { Button, Empty, Loading, More, Notice, Page } from "../shared/ui";
import { useAuth } from "../shared/hooks";
import { ClipboardList, Send, SearchCheck, CheckCheck } from "lucide-react";
import { ReportCard } from "./ReportCard";

export default function Reports() {
  const { session } = useAuth();
  const [search, setSearch] = useSearchParams();
  const status = search.get("status") || "";
  const list = useInfiniteQuery({
    queryKey: ["my-reports", session?.user.id, status],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      api("listMyReports", undefined, {
        query: { status: status || undefined, cursor: pageParam, limit: 24 },
        signal,
      }),
    getNextPageParam: (page) => page.nextCursor || undefined,
    refetchOnWindowFocus: true,
  });
  const rows = list.data?.pages.flatMap((page) => page.items) || [];
  return (
    <Page title="我的举报" eyebrow="MY REPORTS">
      <section className="report-intro" aria-label="举报记录说明">
        <div>
          <span className="report-kicker">
            <ClipboardList size={15} aria-hidden="true" /> 举报记录
          </span>
          <h2>查看处理进度</h2>
          <p>已提交的举报与管理员的处理说明，都记录在这里。</p>
          <ol className="report-flow" aria-label="举报处理流程">
            <li>
              <Send size={15} aria-hidden="true" /> 提交举报
            </li>
            <li>
              <SearchCheck size={15} aria-hidden="true" /> 管理员核查
            </li>
            <li>
              <CheckCheck size={15} aria-hidden="true" /> 查看结果
            </li>
          </ol>
        </div>
        <div className="report-folder" aria-hidden="true">
          <ClipboardList size={64} strokeWidth={1.1} />
          <span>✓</span>
        </div>
      </section>
      <form
        key={search.toString()}
        className="report-filter"
        onSubmit={(e) => {
          e.preventDefault();
          const value = String(
            new FormData(e.currentTarget).get("status") || "",
          );
          setSearch(value ? { status: value } : {});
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
        <Button type="submit">查询</Button>
      </form>
      <Notice error={list.error} />
      {list.isPending ? (
        <Loading />
      ) : rows.length ? (
        <div className="report-list">
          {rows.map((row) => (
            <ReportCard key={row.id} report={row} />
          ))}
        </div>
      ) : (
        !list.error && <Empty>还没有举报记录。</Empty>
      )}
      <More
        hasMore={list.hasNextPage}
        load={() => list.fetchNextPage()}
        busy={list.isFetchingNextPage}
      />
    </Page>
  );
}
