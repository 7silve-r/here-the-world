package com.silver.backend.business.report;

import com.silver.backend.business.admin.AdminAccess;
import com.silver.backend.business.admin.AdminInputs;
import com.silver.backend.business.dto.Report;
import com.silver.backend.business.dto.ReportInput;
import com.silver.backend.business.dto.ReportPage;
import com.silver.backend.business.feed.Pages;
import com.silver.backend.business.persistence.ReportRow;
import com.silver.backend.business.persistence.mapper.ReportMapper;
import com.silver.backend.business.persistence.mapper.SocialMapper;
import com.silver.backend.common.ApiException;
import com.silver.backend.common.Values;
import com.silver.backend.common.Viewer;
import com.silver.backend.infrastructure.Crypto;
import com.silver.backend.infrastructure.JsonCodec;
import com.silver.backend.infrastructure.TransactionHelper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import java.util.List;
import java.util.Objects;
import java.util.Set;

@Service
public class ReportService {
    @Autowired private ReportMapper mapper;
    @Autowired private SocialMapper social;
    @Autowired private ReportViews views;
    @Autowired private AdminAccess access;
    @Autowired private Pages pages;
    @Autowired private JsonCodec json;
    @Autowired private Crypto crypto;
    @Autowired private TransactionHelper tx;

    public Report create(Viewer viewer, ReportInput input) {
        String reporter = viewer.requiredUser();
        String reason = AdminInputs.reason(input.reason());
        String work = input.targetId();
        if ("COMMENT".equals(input.targetType())) {
            var comment = social.comment(input.targetId());
            if (comment == null) throw missing();
            work = comment.getWorkId();
        }
        String workId = work;
        return tx.write("20:work:" + workId, () -> {
            var row = new ReportRow();
            row.setId(Values.id()); row.setReporterId(reporter); row.setTargetType(input.targetType());
            row.setTargetId(input.targetId()); row.setWorkId(workId); row.setReason(reason);
            row.setStatus("PENDING"); row.setCreatedAt(Values.now());
            row.setPendingKey(crypto.digest(reporter + "\n" + input.targetType() + "\n" + input.targetId()));
            if (views.target(row) == null) throw missing();
            if (mapper.pending(row.getPendingKey()) != null) {
                throw new ApiException(409, "REPORT_ALREADY_PENDING", "你已有一条针对该内容的待处理举报");
            }
            mapper.insert(row);
            return views.report(row);
        });
    }

    public Report get(Viewer viewer, String id) {
        String user = viewer.requiredUser();
        var row = mapper.get(id);
        if (row == null || !user.equals(row.getReporterId())) {
            throw new ApiException(404, "REPORT_NOT_FOUND", "举报不存在");
        }
        return views.report(row);
    }

    public ReportPage list(Viewer viewer, boolean mine, String status, String type, String cursor, Integer requested) {
        String user = viewer.requiredUser();
        if (!mine) access.require(viewer);
        String selected = AdminInputs.choice(status, "status", Set.of("PENDING", "RESOLVED", "DISMISSED"));
        String target = AdminInputs.choice(type, "targetType", Set.of("WORK", "COMMENT"));
        String route = mine ? "/me/reports" : "/admin/reports";
        String filter = json.write(List.of(user, Objects.toString(selected, ""), Objects.toString(target, "")));
        int limit = pages.limit(requested);
        var pos = pages.position(cursor, route, filter, false);
        var rows = mapper.page(mine ? user : null, selected, target, pos.time(), pos.id(), limit + 1);
        boolean more = rows.size() > limit;
        if (more) rows = rows.subList(0, limit);
        String next = null;
        if (more) {
            var last = rows.get(rows.size() - 1);
            next = pages.cursor(route, filter, last.getCreatedAt(), last.getId());
        }
        return new ReportPage(rows.stream().map(views::report).toList(), next, more);
    }

    private ApiException missing() {
        return new ApiException(404, "REPORT_TARGET_NOT_FOUND", "可举报的公开内容不存在");
    }
}
