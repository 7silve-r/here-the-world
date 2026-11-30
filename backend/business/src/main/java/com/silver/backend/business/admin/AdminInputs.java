package com.silver.backend.business.admin;

import com.silver.backend.common.ApiException;
import com.silver.backend.common.Values;

import java.util.Objects;
import java.util.Set;

public final class AdminInputs {
    private AdminInputs() {}

    public static String query(String value) {
        String result = Objects.toString(value, "").strip();
        if (Values.length(result) > 100) {
            throw new ApiException(400, "BAD_REQUEST", "搜索内容不能超过 100 个字符");
        }
        return result;
    }

    public static String choice(String value, String field, Set<String> allowed) {
        if (value == null || value.isEmpty()) return null;
        if (!allowed.contains(value)) {
            throw new ApiException(400, "BAD_REQUEST", field + "过滤值无效");
        }
        return value;
    }

    public static String identifier(String value, String field) {
        String result = Objects.toString(value, "").strip();
        if (Values.length(result) > 64) throw new ApiException(400, "BAD_REQUEST", field + "过长");
        return result;
    }

    public static String reason(String value) {
        String result = Objects.toString(value, "").strip();
        if (result.isEmpty()) throw ApiException.invalid("reason", "REQUIRED", "请填写操作原因");
        if (Values.length(result) > 500) {
            throw ApiException.invalid("reason", "OUT_OF_RANGE", "操作原因不能超过 500 个字符");
        }
        return result;
    }
}
