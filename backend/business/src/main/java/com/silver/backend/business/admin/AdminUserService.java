package com.silver.backend.business.admin;

import com.silver.backend.business.dto.AdminUser;
import com.silver.backend.business.dto.AdminUserPage;
import com.silver.backend.business.dto.AdminUserStatusInput;
import com.silver.backend.business.feed.Pages;
import com.silver.backend.business.persistence.UserRow;
import com.silver.backend.business.persistence.mapper.AdminMapper;
import com.silver.backend.business.persistence.mapper.AuthMapper;
import com.silver.backend.common.ApiException;
import com.silver.backend.common.Values;
import com.silver.backend.common.Viewer;
import com.silver.backend.infrastructure.TransactionHelper;
import com.silver.backend.infrastructure.JsonCodec;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Set;

@Service
public class AdminUserService {
    @Autowired private AdminAccess access;
    @Autowired private AdminMapper mapper;
    @Autowired private AuthMapper users;
    @Autowired private AdminAudit audit;
    @Autowired private Pages pages;
    @Autowired private TransactionHelper tx;
    @Autowired private JsonCodec json;

    public AdminUserPage list(Viewer viewer, String query, String status, String role,
                              String cursor, Integer requested) {
        access.require(viewer);
        String q = AdminInputs.query(query);
        status = AdminInputs.choice(status, "status", Set.of("ACTIVE", "BANNED"));
        role = AdminInputs.choice(role, "role", Set.of("USER", "ADMIN"));
        int limit = pages.limit(requested);
        String filter = json.write(List.of(q, status == null ? "" : status, role == null ? "" : role));
        Pages.Position pos = pages.position(cursor, "/admin/users", filter, false);
        List<UserRow> rows = mapper.users(q, status, role, pos.time(), pos.id(), limit + 1);
        boolean more = rows.size() > limit;
        if (more) rows = rows.subList(0, limit);
        String next = null;
        if (more) {
            UserRow last = rows.get(rows.size() - 1);
            next = pages.cursor("/admin/users", filter, last.getCreatedAt(), last.getId());
        }
        return new AdminUserPage(rows.stream().map(this::view).toList(), next, more);
    }

    public AdminUser status(Viewer viewer, String id, AdminUserStatusInput input, String requestId) {
        String actor = viewer.requiredUser();
        String reason = AdminInputs.reason(input.reason());
        if (input.status() == null || !Set.of("ACTIVE", "BANNED").contains(input.status())) {
            throw ApiException.invalid("status", "NOT_ALLOWED", "账号状态无效");
        }
        return tx.write(List.of("10:user:" + actor, "10:user:" + id), () -> {
            access.require(viewer);
            UserRow target = users.user(id);
            if (target == null) throw new ApiException(404, "USER_NOT_FOUND", "用户不存在");
            boolean ban = "BANNED".equals(input.status());
            if (ban && "ADMIN".equals(target.getRole())) {
                throw new ApiException(409, "ADMIN_PROTECTED", "不能封禁管理员账号");
            }
            if (input.status().equals(target.getStatus())) return view(target);
            mapper.status(id, input.status());
            if (ban) {
                users.revokeAll(id);
                users.consumeResets(id);
                users.deleteCode(id);
            }
            audit.record(actor, ban ? "USER_BANNED" : "USER_UNBANNED", "USER", id, reason, requestId);
            return view(users.user(id));
        });
    }

    private AdminUser view(UserRow user) {
        return new AdminUser(user.getId(), user.getUsername(), user.getDisplayName(), user.getEmail(),
                user.isEmailVerified(), user.getRole(), user.getStatus(), Values.time(user.getCreatedAt()));
    }
}
