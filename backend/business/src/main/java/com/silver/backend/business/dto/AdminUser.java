package com.silver.backend.business.dto;

public record AdminUser(
        String id, String username, String displayName, String email, Boolean emailVerified,
        String role, String status, String createdAt) {}
