package com.silver.backend.business.dto;

public record ReportTarget(String workId, String title, String excerpt, long version,
                           boolean rootComment, long replyCount) {}
