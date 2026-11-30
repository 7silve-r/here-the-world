package com.silver.backend.business.dto;

import java.util.List;

public record AdminAuditPage(List<AdminAuditEntry> items, String nextCursor, Boolean hasMore) {}
