package com.silver.backend.business.work;

import com.silver.backend.common.ApiException;

public final class WorkVersions {
    private WorkVersions() {}

    public static long parse(String ifMatch) {
        if (ifMatch == null) throw new ApiException(428, "PRECONDITION_REQUIRED", "需要 If-Match");
        if (!ifMatch.matches("\"v[1-9][0-9]*\"")) {
            throw new ApiException(400, "BAD_REQUEST", "If-Match 格式错误");
        }
        try {
            return Long.parseLong(ifMatch.substring(2, ifMatch.length() - 1));
        } catch (NumberFormatException e) {
            throw new ApiException(400, "BAD_REQUEST", "If-Match 超出范围");
        }
    }
}
