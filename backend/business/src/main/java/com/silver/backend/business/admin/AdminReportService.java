package com.silver.backend.business.admin;

import com.silver.backend.business.dto.Report;
import com.silver.backend.business.dto.ReportReviewInput;
import com.silver.backend.business.persistence.mapper.ReportMapper;
import com.silver.backend.business.report.ReportViews;
import com.silver.backend.business.notification.NotificationService;
import com.silver.backend.common.ApiException;
import com.silver.backend.common.Values;
import com.silver.backend.common.Viewer;
import com.silver.backend.infrastructure.TransactionHelper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import java.util.List;

@Service
public class AdminReportService {
    @Autowired private AdminAccess access;
    @Autowired private ReportMapper mapper;
    @Autowired private ReportViews views;
    @Autowired private AdminContentService contents;
    @Autowired private AdminAudit audit;
    @Autowired private TransactionHelper tx;
    @Autowired private NotificationService notifications;

    public Report review(Viewer viewer, String id, String ifMatch, ReportReviewInput input, String requestId) {
        access.require(viewer);
        String actor = viewer.requiredUser(), reason = AdminInputs.reason(input.reason());
        var hint = mapper.get(id);
        if (hint == null) throw new ApiException(404, "REPORT_NOT_FOUND", "举报不存在");
        return tx.write(List.of("10:user:" + actor, "20:work:" + hint.getWorkId()), () -> {
            access.require(viewer);
            var row = mapper.get(id);
            if (row == null) throw new ApiException(404, "REPORT_NOT_FOUND", "举报不存在");
            if (!"PENDING".equals(row.getStatus())) {
                throw new ApiException(409, "REPORT_ALREADY_HANDLED", "该举报已经处理，请刷新列表");
            }
            var target = views.target(row);
            switch (input.decision()) {
                case "DELETE" -> {
                    if (target == null) throw new ApiException(409, "REPORT_TARGET_UNAVAILABLE", "内容已不可用，请刷新后标记处理");
                    if ("WORK".equals(row.getTargetType())) contents.deleteWork(viewer, row.getTargetId(), ifMatch, reason, requestId);
                    else contents.deleteComment(viewer, row.getTargetId(), reason, requestId);
                }
                case "CLOSE" -> {
                    if (target != null) throw new ApiException(409, "REPORT_TARGET_AVAILABLE", "内容仍然存在，请选择删除或驳回");
                }
                case "DISMISS" -> { }
                default -> throw ApiException.invalid("decision", "NOT_ALLOWED", "不支持的处理方式");
            }
            row.setStatus("DISMISS".equals(input.decision()) ? "DISMISSED" : "RESOLVED");
            row.setDecision(input.decision()); row.setResolution(reason); row.setHandledBy(actor); row.setHandledAt(Values.now());
            if (mapper.finish(row) != 1) throw new ApiException(409, "REPORT_ALREADY_HANDLED", "该举报已经处理");
            audit.record(actor, "DISMISSED".equals(row.getStatus()) ? "REPORT_DISMISSED" : "REPORT_RESOLVED",
                    "REPORT", row.getId(), reason, requestId);
            notifications.reportResult(row);
            return views.report(row);
        });
    }
}
