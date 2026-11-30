package com.silver.backend.business.admin;

import com.silver.backend.business.persistence.UserRow;
import com.silver.backend.business.persistence.mapper.AuthMapper;
import com.silver.backend.common.ApiException;
import com.silver.backend.common.Viewer;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

@Component
public class AdminAccess {
    @Autowired
    private AuthMapper users;

    public UserRow require(Viewer viewer) {
        UserRow user = users.user(viewer.requiredUser());
        if (user == null || !"ADMIN".equals(user.getRole()) || !"ACTIVE".equals(user.getStatus())) {
            throw new ApiException(403, "FORBIDDEN", "需要管理员权限");
        }
        return user;
    }
}
