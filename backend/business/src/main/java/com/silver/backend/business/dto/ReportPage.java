package com.silver.backend.business.dto;

import java.util.List;

public record ReportPage(List<Report> items, String nextCursor, boolean hasMore) {}
