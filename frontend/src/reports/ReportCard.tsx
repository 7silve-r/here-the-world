import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Report } from "../api/generated";
import { UserName } from "../shared/UserName";
import {
  FileText,
  MessageSquare,
  Clock3,
  CheckCheck,
  CircleMinus,
} from "lucide-react";
import "./reports.css";

export const reportStatuses = {
  PENDING: "待处理",
  RESOLVED: "已处理",
  DISMISSED: "已驳回",
};

export function ReportCard({
  report,
  showReporter = false,
  children,
}: {
  report: Report;
  showReporter?: boolean;
  children?: ReactNode;
}) {
  const Icon = report.targetType === "WORK" ? FileText : MessageSquare;
  const StatusIcon =
    report.status === "PENDING"
      ? Clock3
      : report.status === "RESOLVED"
        ? CheckCheck
        : CircleMinus;
  return (
    <article className="report-card">
      <div className="report-card-heading">
        <span className="report-type">
          <Icon size={16} aria-hidden="true" />{" "}
          {report.targetType === "WORK" ? "作品举报" : "评论举报"}
        </span>
        <strong data-status={report.status}>
          <StatusIcon size={13} aria-hidden="true" />
          {reportStatuses[report.status]}
        </strong>
      </div>
      {showReporter && (
        <p>
          举报人：
          <UserName user={report.reporter} />
        </p>
      )}
      {report.target ? (
        <>
          <Link
            className="report-target-title"
            to={`/works/${encodeURIComponent(report.workId)}`}
          >
            {report.target.title || "未命名作品"}
          </Link>
          <p className="report-excerpt">{report.target.excerpt}</p>
        </>
      ) : (
        <p className="muted">被举报的内容已删除或不可用。</p>
      )}
      <p className="report-reason">举报原因：{report.reason}</p>
      <small>提交于 {new Date(report.createdAt).toLocaleString("zh-CN")}</small>
      {report.resolution && (
        <p className="report-resolution">处理说明：{report.resolution}</p>
      )}
      {report.handledAt && (
        <small>
          处理于 {new Date(report.handledAt).toLocaleString("zh-CN")}
        </small>
      )}
      {children}
    </article>
  );
}
