package com.silver.backend.business.dto;

import java.util.List;

public record AdminCommentPage(List<AdminComment> items, String nextCursor, Boolean hasMore) {}
