package com.silver.backend.business.admin;

import com.silver.backend.business.dto.AdminAuditEntry;
import com.silver.backend.business.dto.AdminAuditPage;
import com.silver.backend.business.feed.Pages;
import com.silver.backend.business.persistence.AdminAuditRow;
import com.silver.backend.business.persistence.mapper.AdminAuditMapper;
import com.silver.backend.common.Values;
import com.silver.backend.common.Viewer;
import com.silver.backend.infrastructure.JsonCodec;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Objects;
import java.util.Set;

@Service
public class AdminAuditService {
    @Autowired private AdminAccess access;
    @Autowired private AdminAuditMapper mapper;
    @Autowired private Pages pages;
    @Autowired private JsonCodec json;

    public AdminAuditPage list(Viewer viewer, String action, String type, String actorId,
                               String targetId, String cursor, Integer requested) {
        access.require(viewer);
        String selectedAction = AdminInputs.choice(action, "action",
                Set.of("USER_BANNED", "USER_UNBANNED", "WORK_DELETED", "COMMENT_DELETED", "REPORT_RESOLVED", "REPORT_DISMISSED",
                        "WORK_FEATURED", "WORK_UNFEATURED"));
        String selectedType = AdminInputs.choice(type, "targetType", Set.of("USER", "WORK", "COMMENT", "REPORT"));
        String actor = AdminInputs.identifier(actorId, "actorId"), target = AdminInputs.identifier(targetId, "targetId");
        String filter = json.write(List.of(Objects.toString(selectedAction, ""),
                Objects.toString(selectedType, ""), actor, target));
        int limit = pages.limit(requested);
        Pages.Position pos = pages.position(cursor, "/admin/audit-logs", filter, false);
        List<AdminAuditRow> rows = mapper.page(selectedAction, selectedType, actor, target,
                pos.time(), pos.id(), limit + 1);
        boolean more = rows.size() > limit;
        if (more) rows = rows.subList(0, limit);
        String next = null;
        if (more) {
            AdminAuditRow last = rows.get(rows.size() - 1);
            next = pages.cursor("/admin/audit-logs", filter, last.getCreatedAt(), last.getId());
        }
        return new AdminAuditPage(rows.stream().map(row -> new AdminAuditEntry(row.getId(), row.getActorId(),
                row.getActorName(), row.getAction(), row.getTargetType(), row.getTargetId(), row.getReason(),
                row.getRequestId(), Values.time(row.getCreatedAt()))).toList(), next, more);
    }
}
