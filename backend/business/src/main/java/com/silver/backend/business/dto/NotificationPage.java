package com.silver.backend.business.dto;

import java.util.List;

public record NotificationPage(List<Notification> items, String nextCursor, boolean hasMore) {}
