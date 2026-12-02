package com.silver.backend.business.persistence;

import lombok.Data;

@Data
public class ReportRow {
    private String id, reporterId, targetType, targetId, workId, reason, status,
            pendingKey, decision, resolution, handledBy;
    private long createdAt;
    private Long handledAt;
}
