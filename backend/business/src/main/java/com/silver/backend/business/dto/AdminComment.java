package com.silver.backend.business.dto;

public record AdminComment(String id, String workId, PublicUser author, String body, String createdAt,
                           String rootId, long replyCount) {}
