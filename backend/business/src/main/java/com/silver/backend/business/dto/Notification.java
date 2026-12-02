package com.silver.backend.business.dto;

public record Notification(String id, String type, PublicUser actor, String workId, String commentId,
                           String reportId, String workTitle, boolean targetAvailable,
                           String createdAt, String readAt) {}
