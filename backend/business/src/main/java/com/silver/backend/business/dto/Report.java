package com.silver.backend.business.dto;

public record Report(String id, String targetType, String targetId, String workId, String reason,
                     String status, String decision, String resolution, String createdAt,
                     String handledAt, PublicUser reporter, ReportTarget target) {}
