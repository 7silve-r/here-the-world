package com.silver.backend.business.persistence;

import lombok.Data;

@Data
public class NotificationRow {
    private String id, recipientId, actorId, type, workId, commentId, reportId, eventKey;
    private long createdAt;
    private Long readAt;
}
