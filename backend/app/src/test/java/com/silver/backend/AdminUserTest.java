package com.silver.backend;

import com.silver.backend.business.dto.EmailInput;
import com.silver.backend.business.dto.LoginInput;
import com.silver.backend.business.persistence.UserRow;
import com.silver.backend.common.ApiException;
import com.silver.backend.common.Values;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class AdminUserTest extends AdminTestSupport {
    private void state(String token, String id, String status, String reason) throws Exception {
        mvc.perform(patch("/api/v1/admin/users/" + id + "/status").header("Authorization", token)
                        .contentType("application/json").content(json.write(Map.of("status", status, "reason", reason))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value(status));
    }

    @Test
    void protectsUserList() throws Exception {
        mvc.perform(get("/api/v1/admin/users")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/admin/users").header("Authorization", bearer(account("USER"))))
                .andExpect(status().isForbidden());
        var target = account("USER");
        mvc.perform(get("/api/v1/admin/users").header("Authorization", bearer(account("ADMIN")))
                        .param("q", target.getEmail().toUpperCase()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items.length()").value(1))
                .andExpect(jsonPath("$.data.items[0].email").value(target.getEmail()))
                .andExpect(jsonPath("$.data.items[0].passwordHash").doesNotExist())
                .andExpect(jsonPath("$.data.items[0].refreshHash").doesNotExist());
    }

    @Test
    @SuppressWarnings("unchecked")
    void stablePagination() throws Exception {
        String token = bearer(account("ADMIN"));
        String prefix = "分页" + Values.id().substring(0, 8);
        Set<String> expected = new HashSet<>();
        for (int i = 0; i < 3; i++) {
            var user = account("USER");
            expected.add(user.getId());
            jdbc.update("UPDATE users SET display_name=?,created_at=1000 WHERE id=?", prefix + i, user.getId());
        }
        var first = mvc.perform(get("/api/v1/admin/users").header("Authorization", token)
                        .param("q", prefix).param("limit", "2"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.hasMore").value(true))
                .andReturn().getResponse();
        var page = data(first.getContentAsString());
        String cursor = (String) page.get("nextCursor");
        Set<String> actual = new HashSet<>();
        ((List<Map<String, Object>>) page.get("items")).forEach(row -> actual.add((String) row.get("id")));
        var second = mvc.perform(get("/api/v1/admin/users").header("Authorization", token)
                        .param("q", prefix).param("limit", "2").param("cursor", cursor))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.hasMore").value(false))
                .andReturn().getResponse();
        ((List<Map<String, Object>>) data(second.getContentAsString()).get("items"))
                .forEach(row -> assertTrue(actual.add((String) row.get("id"))));
        assertEquals(expected, actual);
        mvc.perform(get("/api/v1/admin/users").header("Authorization", token)
                        .param("q", prefix).param("status", "ACTIVE").param("cursor", cursor))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_CURSOR"));
    }

    @Test
    void validatesFilters() throws Exception {
        String token = bearer(account("ADMIN"));
        for (String key : new String[]{"status", "role", "limit", "cursor"}) {
            mvc.perform(get("/api/v1/admin/users").header("Authorization", token).param(key, "invalid"))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(get("/api/v1/admin/users").header("Authorization", token).param("q", "x".repeat(101)))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/admin/users").header("Authorization", token).param("q", "' OR 1=1 --"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items.length()").value(0));
    }

    @Test
    void banRevokesCredentials() throws Exception {
        var target = account("USER");
        var login = auth.login(new LoginInput(target.getEmail(), PASSWORD));
        auth.forgot(new EmailInput(target.getEmail()));
        String token = bearer(account("ADMIN"));
        state(token, target.getId(), "BANNED", "违规操作");
        assertEquals("BANNED", users.user(target.getId()).getStatus());
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM sessions WHERE user_id=? AND revoked=FALSE",
                Integer.class, target.getId()));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM password_resets WHERE user_id=? AND consumed=FALSE",
                Integer.class, target.getId()));
        mvc.perform(get("/api/v1/me").header("Authorization", "Bearer " + login.data().accessToken()))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/media/private/assets/missing/file").cookie(new Cookie("htw_media", login.media())))
                .andExpect(status().isUnauthorized());
        assertEquals("REFRESH_INVALID", assertThrows(ApiException.class, () -> auth.refresh(login.refresh())).code);
        mvc.perform(authPost("login", Map.of("email", target.getEmail(), "password", PASSWORD)))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("ACCOUNT_BANNED"));
        mvc.perform(get("/api/v1/admin/users").header("Authorization", token)
                        .param("q", target.getId()).param("status", "BANNED").param("role", "USER"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items.length()").value(1));
    }

    @Test
    void checksAccountState() throws Exception {
        var target = account("USER");
        String token = bearer(target);
        jdbc.update("UPDATE users SET status='BANNED' WHERE id=?", target.getId());
        mvc.perform(get("/api/v1/me").header("Authorization", token))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("ACCOUNT_BANNED"));
    }

    @Test
    void unbanNeedsNewLogin() throws Exception {
        var target = account("USER");
        String old = bearer(target);
        String token = bearer(account("ADMIN"));
        state(token, target.getId(), "BANNED", "检查账号");
        state(token, target.getId(), "ACTIVE", "检查完成");
        mvc.perform(get("/api/v1/me").header("Authorization", old)).andExpect(status().isUnauthorized());
        var fresh = auth.login(new LoginInput(target.getEmail(), PASSWORD));
        mvc.perform(get("/api/v1/me").header("Authorization", "Bearer " + fresh.data().accessToken()))
                .andExpect(status().isOk());
        state(token, target.getId(), "ACTIVE", "重复提交");
        assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM admin_audit_logs WHERE target_id=?",
                Integer.class, target.getId()));
    }

    @Test
    void protectsAdministrators() throws Exception {
        var admin = account("ADMIN");
        String token = bearer(admin);
        for (String id : new String[]{admin.getId(), account("ADMIN").getId()}) {
            mvc.perform(patch("/api/v1/admin/users/" + id + "/status").header("Authorization", token)
                            .contentType("application/json").content("{\"status\":\"BANNED\",\"reason\":\"测试\"}"))
                    .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ADMIN_PROTECTED"));
        }
    }

    @Test
    void requiresValidReason() throws Exception {
        var target = account("USER");
        String token = bearer(account("ADMIN"));
        for (String reason : new String[]{"", "   ", "a".repeat(501)}) {
            mvc.perform(patch("/api/v1/admin/users/" + target.getId() + "/status").header("Authorization", token)
                            .contentType("application/json").content(json.write(Map.of("status", "BANNED", "reason", reason))))
                    .andExpect(status().isUnprocessableEntity());
        }
        mvc.perform(patch("/api/v1/admin/users/" + target.getId() + "/status").header("Authorization", token)
                        .contentType("application/json").content("{\"status\":\"BANNED\",\"reason\":\"测试\",\"role\":\"ADMIN\"}"))
                .andExpect(status().isUnprocessableEntity());
        assertEquals("ACTIVE", users.user(target.getId()).getStatus());
    }

    @Test
    void recordsActorAndReason() throws Exception {
        var admin = account("ADMIN");
        var target = account("USER");
        mvc.perform(patch("/api/v1/admin/users/" + target.getId() + "/status")
                        .header("Authorization", bearer(admin)).header("X-Request-ID", "admin-ban-test")
                        .contentType("application/json").content("{\"status\":\"BANNED\",\"reason\":\"  排查异常  \"}"))
                .andExpect(status().isOk());
        var row = jdbc.queryForMap("SELECT * FROM admin_audit_logs WHERE target_id=?", target.getId());
        assertEquals(admin.getId(), row.get("actor_id"));
        assertEquals("USER_BANNED", row.get("action"));
        assertEquals("排查异常", row.get("reason"));
        assertEquals("admin-ban-test", row.get("request_id"));
    }

    @Test
    void rollsBackWithoutAudit() throws Exception {
        var target = account("USER");
        String token = bearer(target);
        String admin = bearer(account("ADMIN"));
        jdbc.execute("ALTER TABLE admin_audit_logs ADD CONSTRAINT reject_test_audit CHECK(reason<>'拒绝记录')");
        try {
            var response = mvc.perform(patch("/api/v1/admin/users/" + target.getId() + "/status")
                            .header("Authorization", admin).contentType("application/json")
                            .content("{\"status\":\"BANNED\",\"reason\":\"拒绝记录\"}"))
                    .andReturn().getResponse();
            assertTrue(response.getStatus() >= 400);
            assertEquals("ACTIVE", users.user(target.getId()).getStatus());
            mvc.perform(get("/api/v1/me").header("Authorization", token)).andExpect(status().isOk());
            assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM admin_audit_logs WHERE target_id=?",
                    Integer.class, target.getId()));
        } finally {
            jdbc.execute("ALTER TABLE admin_audit_logs DROP CONSTRAINT reject_test_audit");
        }
    }
}
