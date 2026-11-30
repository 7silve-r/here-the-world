package com.silver.backend.business.dto;

public record AdminAuditEntry(String id, String actorId, String actorName, String action,
                             String targetType, String targetId, String reason, String requestId, String createdAt) {}
