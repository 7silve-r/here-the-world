package com.silver.backend.business.dto;

import java.util.List;

public record AdminUserPage(List<AdminUser> items, String nextCursor, Boolean hasMore) {}
