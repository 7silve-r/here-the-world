package com.silver.backend.business.report;

import com.silver.backend.business.Views;
import com.silver.backend.business.dto.Report;
import com.silver.backend.business.dto.ReportTarget;
import com.silver.backend.business.persistence.ReportRow;
import com.silver.backend.business.persistence.mapper.SocialMapper;
import com.silver.backend.business.persistence.mapper.WorkMapper;
import com.silver.backend.business.work.MarkdownText;
import com.silver.backend.common.Values;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

@Component
public class ReportViews {
    @Autowired private WorkMapper works;
    @Autowired private SocialMapper social;
    @Autowired private Views views;

    public ReportTarget target(ReportRow row) {
        var work = works.get(row.getWorkId());
        if (work == null || !"PUBLISHED".equals(work.getStatus())) return null;
        if ("WORK".equals(row.getTargetType())) {
            return new ReportTarget(work.getId(), work.getTitle(), MarkdownText.excerpt(work.getBody(), 200),
                    work.getVersion(), false, 0);
        }
        var comment = social.comment(row.getTargetId());
        if (comment == null || !row.getWorkId().equals(comment.getWorkId())) return null;
        boolean root = comment.getRootId() == null;
        return new ReportTarget(work.getId(), work.getTitle(), Values.excerpt(comment.getBody(), 200),
                work.getVersion(), root, root ? social.replies(comment.getId()) : 0);
    }

    public Report report(ReportRow row) {
        return new Report(row.getId(), row.getTargetType(), row.getTargetId(), row.getWorkId(),
                row.getReason(), row.getStatus(), row.getDecision(), row.getResolution(),
                Values.time(row.getCreatedAt()), Values.time(row.getHandledAt()),
                views.user(row.getReporterId()), target(row));
    }
}
