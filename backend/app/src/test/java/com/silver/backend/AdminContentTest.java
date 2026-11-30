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

class AdminContentTest extends AdminTestSupport {
    private String comment(String token, String work, String body) throws Exception {
        var response = mvc.perform(post("/api/v1/works/" + work + "/comments")
                        .header("Authorization", token).header("Idempotency-Key", Values.id())
                        .contentType("application/json").content(json.write(Map.of("body", body))))
                .andExpect(status().isCreated()).andReturn().getResponse();
        return (String) data(response.getContentAsString()).get("id");
    }

    private int count(String table, String column, String id) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + table + " WHERE " + column + "=?", Integer.class, id);
    }

    @Test
    void protectsContentRoutes() throws Exception {
        String token = bearer(account("USER"));
        for (String path : List.of("works", "comments")) {
            mvc.perform(get("/api/v1/admin/" + path)).andExpect(status().isUnauthorized());
            mvc.perform(get("/api/v1/admin/" + path).header("Authorization", token)).andExpect(status().isForbidden());
        }
        mvc.perform(post("/api/v1/admin/works/missing/delete").header("Authorization", token)
                        .contentType("application/json").content("{\"reason\":\"测试\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void deletesWorkRelations() throws Exception {
        var owner = account("USER");
        String work = work(owner, true), user = bearer(owner), token = bearer(account("ADMIN"));
        comment(user, work, "关联评论");
        mvc.perform(put("/api/v1/works/" + work + "/like").header("Authorization", user)).andExpect(status().isOk());
        mvc.perform(put("/api/v1/works/" + work + "/bookmark").header("Authorization", user)).andExpect(status().isOk());
        String asset = Values.id();
        jdbc.update("""
                INSERT INTO assets(id,owner_id,purpose,media_type,status,mime_type,storage_key,size_bytes,created_at)
                VALUES(?,?,'WORK_MEDIA','IMAGE','READY','image/png',?,100,?)
                """, asset, owner.getId(), "original/" + asset, Values.now());
        jdbc.update("INSERT INTO work_assets(work_id,asset_id,position) VALUES(?,?,0)", work, asset);
        mvc.perform(delete("/api/v1/works/" + work).header("Authorization", token).header("If-Match", "\"v2\""))
                .andExpect(status().isNotFound());
        mvc.perform(post("/api/v1/admin/works/" + work + "/delete").header("Authorization", token)
                        .header("If-Match", "\"v2\"").header("X-Request-ID", "admin-delete-work")
                        .contentType("application/json").content("{\"reason\":\"  违规作品  \"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.success").value(true));
        assertEquals(0, count("works", "id", work));
        for (String table : List.of("comments", "work_likes", "bookmarks", "work_assets")) {
            assertEquals(0, count(table, "work_id", work), table);
        }
        assertEquals(1, count("assets", "id", asset));
        var audit = jdbc.queryForMap("SELECT * FROM admin_audit_logs WHERE target_id=?", work);
        assertEquals("WORK_DELETED", audit.get("action"));
        assertEquals("违规作品", audit.get("reason"));
        assertEquals("admin-delete-work", audit.get("request_id"));
        mvc.perform(get("/api/v1/works/" + work)).andExpect(status().isNotFound());
    }

    @Test
    void requiresCurrentVersion() throws Exception {
        String work = work(account("USER"), true), token = bearer(account("ADMIN"));
        for (String version : new String[]{"", "wrong", "\"v1\""}) {
            var request = post("/api/v1/admin/works/" + work + "/delete").header("Authorization", token)
                    .contentType("application/json").content("{\"reason\":\"测试\"}");
            if (!version.isEmpty()) request.header("If-Match", version);
            mvc.perform(request).andExpect(status().is(version.isEmpty() ? 428 : version.equals("wrong") ? 400 : 412));
        }
        assertEquals(1, count("works", "id", work));
        assertEquals(0, count("admin_audit_logs", "target_id", work));
    }

    @Test
    void keepsDraftsPrivate() throws Exception {
        var owner = account("USER");
        String work = work(owner, true), token = bearer(account("ADMIN"));
        String comment = comment(bearer(owner), work, "私有评论");
        jdbc.update("UPDATE works SET status='DRAFT' WHERE id=?", work);
        mvc.perform(get("/api/v1/admin/works").header("Authorization", token).param("ownerId", owner.getId()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items.length()").value(0));
        mvc.perform(get("/api/v1/admin/comments").header("Authorization", token).param("workId", work))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items.length()").value(0));
        for (String path : List.of("works/" + work, "comments/" + comment)) {
            mvc.perform(post("/api/v1/admin/" + path + "/delete").header("Authorization", token)
                            .header("If-Match", "\"v2\"").contentType("application/json").content("{\"reason\":\"测试\"}"))
                    .andExpect(status().isNotFound());
        }
        assertEquals(1, count("comments", "id", comment));
    }

    @Test
    void deletesForeignComment() throws Exception {
        var owner = account("USER");
        String work = work(owner, true), comment = comment(bearer(owner), work, "公开评论");
        String token = bearer(account("ADMIN"));
        mvc.perform(delete("/api/v1/comments/" + comment).header("Authorization", token))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/admin/comments/" + comment + "/delete").header("Authorization", token)
                        .contentType("application/json").content("{\"reason\":\"违规评论\"}"))
                .andExpect(status().isOk());
        assertEquals(0, count("comments", "id", comment));
        assertEquals(1, count("works", "id", work));
        assertEquals("COMMENT_DELETED", jdbc.queryForObject(
                "SELECT action FROM admin_audit_logs WHERE target_id=?", String.class, comment));
    }

    @Test
    @SuppressWarnings("unchecked")
    void pagesPublicContent() throws Exception {
        var owner = account("USER");
        String user = bearer(owner), token = bearer(account("ADMIN"));
        Set<String> expected = new HashSet<>();
        for (int i = 0; i < 3; i++) {
            String work = work(owner, true);
            expected.add(work);
            jdbc.update("UPDATE works SET published_at=1000 WHERE id=?", work);
            comment(user, work, "分页评论");
        }
        var first = mvc.perform(get("/api/v1/admin/works").header("Authorization", token)
                        .param("ownerId", owner.getId()).param("limit", "2"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.hasMore").value(true))
                .andReturn().getResponse();
        var page = data(first.getContentAsString());
        String cursor = (String) page.get("nextCursor");
        Set<String> actual = new HashSet<>();
        ((List<Map<String, Object>>) page.get("items")).forEach(row -> actual.add((String) row.get("id")));
        var next = mvc.perform(get("/api/v1/admin/works").header("Authorization", token)
                        .param("ownerId", owner.getId()).param("limit", "2").param("cursor", cursor))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.hasMore").value(false))
                .andReturn().getResponse();
        ((List<Map<String, Object>>) data(next.getContentAsString()).get("items"))
                .forEach(row -> assertTrue(actual.add((String) row.get("id"))));
        assertEquals(expected, actual);
        mvc.perform(get("/api/v1/admin/works").header("Authorization", token).param("cursor", cursor))
                .andExpect(status().isBadRequest());
        var comments = mvc.perform(get("/api/v1/admin/comments").header("Authorization", token)
                        .param("userId", owner.getId()).param("limit", "2").param("q", "分页"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items.length()").value(2))
                .andExpect(jsonPath("$.data.items[0].canDelete").doesNotExist()).andReturn().getResponse();
        String after = (String) data(comments.getContentAsString()).get("nextCursor");
        mvc.perform(get("/api/v1/admin/comments").header("Authorization", token)
                        .param("userId", owner.getId()).param("limit", "2").param("q", "分页").param("cursor", after))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items.length()").value(1));
        mvc.perform(get("/api/v1/admin/comments").header("Authorization", token).param("cursor", after))
                .andExpect(status().isBadRequest());
    }

    @Test
    void validatesManagementInput() throws Exception {
        String token = bearer(account("ADMIN")), work = work(account("USER"), true);
        mvc.perform(get("/api/v1/admin/works").header("Authorization", token).param("ownerId", "x".repeat(65)))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/admin/comments").header("Authorization", token).param("q", "' OR 1=1 --"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items.length()").value(0));
        for (String input : List.of("{}", "{\"reason\":\"   \"}", "{\"reason\":\"测试\",\"actorId\":\"forged\"}")) {
            mvc.perform(post("/api/v1/admin/works/" + work + "/delete").header("Authorization", token)
                            .header("If-Match", "\"v2\"").contentType("application/json").content(input))
                    .andExpect(status().isUnprocessableEntity());
        }
    }

    @Test
    void rollsBackContentWithoutAudit() throws Exception {
        var owner = account("USER");
        String work = work(owner, true), comment = comment(bearer(owner), work, "保留的评论");
        String token = bearer(account("ADMIN"));
        jdbc.execute("ALTER TABLE admin_audit_logs ADD CONSTRAINT reject_content_audit CHECK(reason<>'拒绝删除')");
        try {
            var response = mvc.perform(post("/api/v1/admin/works/" + work + "/delete").header("Authorization", token)
                            .header("If-Match", "\"v2\"").contentType("application/json").content("{\"reason\":\"拒绝删除\"}"))
                    .andReturn().getResponse();
            assertTrue(response.getStatus() >= 400);
            assertEquals(1, count("works", "id", work));
            assertEquals(1, count("comments", "id", comment));
            assertEquals(0, count("admin_audit_logs", "target_id", work));
        } finally {
            jdbc.execute("ALTER TABLE admin_audit_logs DROP CONSTRAINT reject_content_audit");
        }
    }
}
