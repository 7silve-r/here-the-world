package com.silver.backend.business.persistence;

import lombok.Data;

@Data
public class AdminAuditRow {
    private String id, actorId, action, targetType, targetId, reason, requestId;
    private long createdAt;
}
