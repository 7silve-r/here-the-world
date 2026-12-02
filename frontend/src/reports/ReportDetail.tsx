import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/client";
import { Loading, Notice, Page } from "../shared/ui";
import { useAuth } from "../shared/hooks";
import { ReportCard } from "./ReportCard";

export default function ReportDetail() {
  const { reportId = "" } = useParams();
  const { session } = useAuth();
  const report = useQuery({
    queryKey: ["my-report", session?.user.id, reportId],
    queryFn: ({ signal }) =>
      api("getMyReport", undefined, { params: { reportId }, signal }),
    refetchOnWindowFocus: true,
    refetchInterval: (query) =>
      query.state.data?.status === "PENDING" ? 30000 : false,
  });
  return (
    <Page title="举报进度" eyebrow="REPORT DETAILS">
      <Link className="report-back" to="/me/reports">
        ← 返回我的举报
      </Link>
      <Notice error={report.error} />
      {report.isPending ? (
        <Loading />
      ) : (
        report.data && <ReportCard report={report.data} />
      )}
    </Page>
  );
}
