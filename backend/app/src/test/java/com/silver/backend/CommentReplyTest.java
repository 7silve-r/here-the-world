package com.silver.backend;

import com.silver.backend.business.persistence.mapper.SocialMapper;
import com.silver.backend.common.Values;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class CommentReplyTest extends AdminTestSupport {
    private static final AtomicInteger SOURCES = new AtomicInteger();
    private final String source = "203.0.113." + SOURCES.incrementAndGet();
    @Autowired private SocialMapper social;

    private MockHttpServletRequestBuilder create(String path, String token, String key, Object body) {
        return post("/api/v1" + path).header("Authorization", token).header("Idempotency-Key", key)
                .contentType("application/json").content(json.write(body))
                .with(request -> { request.setRemoteAddr(source); return request; });
    }

    private Map<String, Object> comment(String token, String work) throws Exception {
        return data(mvc.perform(create("/works/" + work + "/comments", token, Values.id(), Map.of("body", "一级评论")))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
    }

    private Map<String, Object> reply(String token, String target, String body) throws Exception {
        return data(mvc.perform(create("/comments/" + target + "/replies", token, Values.id(), Map.of("body", body)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
    }

    @Test
    void keepsTwoLevels() throws Exception {
        var owner = account("USER");
        String work = work(owner, true), token = bearer(owner);
        var root = comment(token, work);
        String rootId = (String) root.get("id");
        var first = reply(token, rootId, "第一条回复");
        var second = reply(token, (String) first.get("id"), "回复楼中楼");
        assertNull(root.get("rootId"));
        assertEquals(rootId, first.get("rootId"));
        assertEquals(rootId, second.get("rootId"));
        assertEquals(first.get("id"), second.get("replyToId"));
        assertEquals(owner.getId(), ((Map<?, ?>) second.get("replyTo")).get("id"));
        mvc.perform(get("/api/v1/works/" + work + "/comments"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items.length()").value(1))
                .andExpect(jsonPath("$.data.items[0].replyCount").value(2));
        mvc.perform(get("/api/v1/comments/" + rootId + "/replies"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items.length()").value(2))
                .andExpect(jsonPath("$.data.items[0].canDelete").value(false));
        mvc.perform(get("/api/v1/comments/" + first.get("id") + "/replies"))
                .andExpect(status().isBadRequest());
        assertEquals(3, social.comments(work));
    }

    @Test
    void validatesReplyInput() throws Exception {
        var owner = account("USER");
        String work = work(owner, true), token = bearer(owner), root = (String) comment(token, work).get("id");
        mvc.perform(post("/api/v1/comments/" + root + "/replies")
                        .contentType("application/json").content("{\"body\":\"回复\"}"))
                .andExpect(status().isUnauthorized());
        for (Object body : List.of(Map.of(), Map.of("body", " "), Map.of("body", "x".repeat(2001)),
                Map.of("body", "回复", "rootId", root))) {
            mvc.perform(create("/comments/" + root + "/replies", token, Values.id(), body))
                    .andExpect(status().isUnprocessableEntity());
        }
        assertEquals("😀".repeat(2000), reply(token, root, "😀".repeat(2000)).get("body"));
        mvc.perform(create("/comments/missing/replies", token, Values.id(), Map.of("body", "回复")))
                .andExpect(status().isNotFound());
    }

    @Test
    void replaysOneReply() throws Exception {
        var owner = account("USER");
        String work = work(owner, true), token = bearer(owner), root = (String) comment(token, work).get("id");
        String key = Values.id(), path = "/comments/" + root + "/replies";
        var input = Map.of("body", "重试回复");
        String first = mvc.perform(create(path, token, key, input)).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String second = mvc.perform(create(path, token, key, input)).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        assertEquals(data(first), data(second));
        assertEquals(1, social.replies(root));
        mvc.perform(create(path, token, key, Map.of("body", "不同内容"))).andExpect(status().isConflict());
    }

    @Test
    void protectsPrivateWorks() throws Exception {
        var owner = account("USER");
        String work = work(owner, true), token = bearer(owner), root = (String) comment(token, work).get("id");
        jdbc.update("UPDATE works SET status='DRAFT' WHERE id=?", work);
        mvc.perform(get("/api/v1/comments/" + root + "/replies")).andExpect(status().isNotFound());
        mvc.perform(create("/comments/" + root + "/replies", bearer(account("USER")), Values.id(), Map.of("body", "回复")))
                .andExpect(status().isNotFound());
        mvc.perform(create("/comments/" + root + "/replies", token, Values.id(), Map.of("body", "回复")))
                .andExpect(status().isConflict());
    }

    @Test
    @SuppressWarnings("unchecked")
    void pagesOneThread() throws Exception {
        var owner = account("USER");
        String work = work(owner, true), token = bearer(owner), root = (String) comment(token, work).get("id");
        Set<String> expected = new HashSet<>();
        for (int i = 0; i < 3; i++) expected.add((String) reply(token, root, "分页" + i).get("id"));
        jdbc.update("UPDATE comments SET created_at=1000 WHERE root_id=?", root);
        var first = data(mvc.perform(get("/api/v1/comments/" + root + "/replies").param("limit", "2"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.hasMore").value(true))
                .andReturn().getResponse().getContentAsString());
        Set<String> actual = new HashSet<>();
        ((List<Map<String, Object>>) first.get("items")).forEach(row -> actual.add((String) row.get("id")));
        String cursor = (String) first.get("nextCursor");
        var next = data(mvc.perform(get("/api/v1/comments/" + root + "/replies").param("limit", "2").param("cursor", cursor))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.hasMore").value(false))
                .andReturn().getResponse().getContentAsString());
        ((List<Map<String, Object>>) next.get("items")).forEach(row -> assertTrue(actual.add((String) row.get("id"))));
        assertEquals(expected, actual);
        String other = (String) comment(token, work).get("id");
        mvc.perform(get("/api/v1/comments/" + other + "/replies").param("cursor", cursor))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_CURSOR"));
    }

    @Test
    void clearsDeletedReplyTarget() throws Exception {
        var owner = account("USER");
        String work = work(owner, true), token = bearer(owner), root = (String) comment(token, work).get("id");
        String first = (String) reply(token, root, "将被删除的回复").get("id");
        String second = (String) reply(token, first, "保留的回复").get("id");
        mvc.perform(delete("/api/v1/comments/" + first).header("Authorization", token)).andExpect(status().isOk());
        assertNull(social.comment(second).getReplyToId());
        assertEquals(1, social.replies(root));
        mvc.perform(get("/api/v1/comments/" + root + "/replies"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items[0].replyTo").isEmpty())
                .andExpect(jsonPath("$.data.items[0].body").value("保留的回复"));
    }

    @Test
    void deletesWholeThread() throws Exception {
        var owner = account("USER");
        String work = work(owner, true), ownerToken = bearer(owner), author = bearer(account("USER"));
        String root = (String) comment(author, work).get("id");
        String reply = (String) reply(ownerToken, root, "其他人的回复").get("id");
        mvc.perform(delete("/api/v1/comments/" + reply).header("Authorization", author)).andExpect(status().isForbidden());
        mvc.perform(delete("/api/v1/comments/" + root).header("Authorization", author)).andExpect(status().isOk());
        assertEquals(0, social.comments(work));
        mvc.perform(get("/api/v1/comments/" + root + "/replies")).andExpect(status().isNotFound());
        mvc.perform(create("/comments/" + reply + "/replies", ownerToken, Values.id(), Map.of("body", "迟到回复")))
                .andExpect(status().isNotFound());
    }

    @Test
    void sharesAdminDeletion() throws Exception {
        var owner = account("USER");
        String work = work(owner, true), token = bearer(owner), root = (String) comment(token, work).get("id");
        String first = (String) reply(token, root, "回复").get("id");
        reply(token, first, "再回复");
        String admin = bearer(account("ADMIN"));
        mvc.perform(get("/api/v1/admin/comments").header("Authorization", admin).param("q", root))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items[0].replyCount").value(2));
        mvc.perform(post("/api/v1/admin/comments/" + root + "/delete").header("Authorization", admin)
                        .contentType("application/json").content("{\"reason\":\"清理整组评论\"}"))
                .andExpect(status().isOk());
        assertEquals(0, social.comments(work));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM admin_audit_logs WHERE target_id=?", Integer.class, root));
    }

    @Test
    void removesRepliesWithWork() throws Exception {
        var owner = account("USER");
        String work = work(owner, true), token = bearer(owner), root = (String) comment(token, work).get("id");
        String first = (String) reply(token, root, "回复").get("id");
        reply(token, first, "再回复");
        mvc.perform(delete("/api/v1/works/" + work).header("Authorization", token).header("If-Match", "\"v2\""))
                .andExpect(status().isOk());
        assertEquals(0, social.comments(work));
    }

    @Test
    void sharesCommentRateLimit() throws Exception {
        var owner = account("USER");
        String work = work(owner, true), token = bearer(owner), root = (String) comment(token, work).get("id");
        for (int i = 0; i < 19; i++) reply(token, root, "回复" + i);
        mvc.perform(create("/works/" + work + "/comments", token, Values.id(), Map.of("body", "超过限额")))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    void rollsBackThreadDeletion() throws Exception {
        var owner = account("USER");
        String work = work(owner, true), token = bearer(owner), root = (String) comment(token, work).get("id");
        String first = (String) reply(token, root, "回复").get("id");
        String second = (String) reply(token, first, "再回复").get("id");
        String admin = bearer(account("ADMIN"));
        jdbc.execute("ALTER TABLE admin_audit_logs ADD CONSTRAINT reject_thread_audit CHECK(reason<>'拒绝整组删除')");
        try {
            var response = mvc.perform(post("/api/v1/admin/comments/" + root + "/delete").header("Authorization", admin)
                            .contentType("application/json").content("{\"reason\":\"拒绝整组删除\"}"))
                    .andReturn().getResponse();
            assertTrue(response.getStatus() >= 400);
            assertEquals(3, social.comments(work));
            assertEquals(first, social.comment(second).getReplyToId());
        } finally {
            jdbc.execute("ALTER TABLE admin_audit_logs DROP CONSTRAINT reject_thread_audit");
        }
    }
}
