package com.silver.backend;

import com.silver.backend.common.Values;
import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class AdminAuditTest extends AdminTestSupport {
    @Test
    void requiresAdministrator() throws Exception {
        mvc.perform(get("/api/v1/admin/audit-logs")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/admin/audit-logs").header("Authorization", bearer(account("USER"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void keepsDeletedTargetRecord() throws Exception {
        var admin = account("ADMIN");
        String work = work(account("USER"), true), token = bearer(admin);
        mvc.perform(post("/api/v1/admin/works/" + work + "/delete").header("Authorization", token)
                        .header("If-Match", "\"v2\"").header("X-Request-ID", "audit-read-test")
                        .contentType("application/json").content("{\"reason\":\"违规内容检查\"}"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/admin/audit-logs").header("Authorization", token)
                        .param("targetId", work).param("actorId", admin.getId())
                        .param("action", "WORK_DELETED").param("targetType", "WORK"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items.length()").value(1))
                .andExpect(jsonPath("$.data.items[0].actorId").value(admin.getId()))
                .andExpect(jsonPath("$.data.items[0].actorName").value(admin.getDisplayName()))
                .andExpect(jsonPath("$.data.items[0].targetId").value(work))
                .andExpect(jsonPath("$.data.items[0].reason").value("违规内容检查"))
                .andExpect(jsonPath("$.data.items[0].requestId").value("audit-read-test"))
                .andExpect(jsonPath("$.data.items[0].body").doesNotExist())
                .andExpect(jsonPath("$.data.items[0].email").doesNotExist())
                .andExpect(jsonPath("$.data.items[0].passwordHash").doesNotExist());
        mvc.perform(delete("/api/v1/admin/audit-logs/missing").header("Authorization", token))
                .andExpect(status().isNotFound());
    }

    @Test
    @SuppressWarnings("unchecked")
    void pagesEqualTimestamps() throws Exception {
        var admin = account("ADMIN");
        String target = Values.id(), token = bearer(admin);
        Set<String> expected = new HashSet<>();
        for (int i = 0; i < 3; i++) {
            String id = Values.id();
            expected.add(id);
            jdbc.update("""
                    INSERT INTO admin_audit_logs(id,actor_id,action,target_type,target_id,reason,request_id,created_at)
                    VALUES(?,?,'COMMENT_DELETED','COMMENT',?,'分页检查','audit-page-test',1000)
                    """, id, admin.getId(), target);
        }
        Set<String> actual = new HashSet<>();
        var response = mvc.perform(get("/api/v1/admin/audit-logs").header("Authorization", token)
                        .param("targetId", target).param("limit", "2"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.hasMore").value(true))
                .andReturn().getResponse();
        var first = data(response.getContentAsString());
        ((List<Map<String, Object>>) first.get("items")).forEach(row -> actual.add((String) row.get("id")));
        String cursor = (String) first.get("nextCursor");
        var next = mvc.perform(get("/api/v1/admin/audit-logs").header("Authorization", token)
                        .param("targetId", target).param("cursor", cursor).param("limit", "2"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.hasMore").value(false))
                .andReturn().getResponse();
        ((List<Map<String, Object>>) data(next.getContentAsString()).get("items"))
                .forEach(row -> assertTrue(actual.add((String) row.get("id"))));
        assertEquals(expected, actual);
        mvc.perform(get("/api/v1/admin/audit-logs").header("Authorization", token).param("cursor", cursor))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_CURSOR"));
        mvc.perform(get("/api/v1/admin/users").header("Authorization", token).param("cursor", cursor))
                .andExpect(status().isBadRequest());
    }

    @Test
    void validatesAuditFilters() throws Exception {
        String token = bearer(account("ADMIN"));
        for (String field : List.of("action", "targetType", "limit", "cursor")) {
            mvc.perform(get("/api/v1/admin/audit-logs").header("Authorization", token).param(field, "invalid"))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(get("/api/v1/admin/audit-logs").header("Authorization", token).param("actorId", "x".repeat(65)))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/admin/audit-logs").header("Authorization", token).param("targetId", "' OR 1=1 --"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items.length()").value(0));
    }
}
