package com.silver.backend;

import com.silver.backend.business.Views;
import com.silver.backend.business.persistence.UserRow;
import com.silver.backend.business.persistence.mapper.WorkMapper;
import com.silver.backend.common.Values;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class PublishedWorkEditTest extends AdminTestSupport {
    @MockitoSpyBean private WorkMapper works;
    @MockitoSpyBean private Views views;

    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder edit(
            String id, String token, String version, Object input) {
        var request = put("/api/v1/works/" + id + "/content")
                .contentType("application/json").content(json.write(input));
        if (token != null) request.header("Authorization", token);
        if (version != null) request.header("If-Match", version);
        return request;
    }

    private Map<String, Object> row(String id) {
        return jdbc.queryForMap("SELECT * FROM works WHERE id=?", id);
    }

    @Test
    void updatesMarkdownWithoutRepublishingOrChangingRelations() throws Exception {
        var owner = account("USER");
        var other = account("USER");
        String id = work(owner, true), token = bearer(owner);
        jdbc.update("UPDATE works SET featured=TRUE,updated_at=1000 WHERE id=?", id);
        jdbc.update("INSERT INTO work_likes(user_id,work_id,created_at) VALUES(?,?,1000)", other.getId(), id);
        jdbc.update("INSERT INTO bookmarks(id,user_id,work_id,created_at) VALUES(?,?,?,1000)", Values.id(), other.getId(), id);
        jdbc.update("INSERT INTO comments(id,work_id,user_id,body,created_at) VALUES(?,?,?,'原评论',1000)", Values.id(), id, other.getId());
        var before = row(id);
        var relations = new LinkedHashMap<String, Object>();
        for (String table : List.of("work_likes", "bookmarks", "comments", "work_assets")) {
            relations.put(table, jdbc.queryForList("SELECT * FROM " + table + " WHERE work_id=?", id));
        }
        long tasks = jdbc.queryForObject("SELECT COUNT(*) FROM background_tasks", Long.class);
        String body = "  ## 修订正文\r\n\r\n**保留 Markdown**\n\n```mermaid\nflowchart TD\nA-->B\n```\n  ";
        var result = mvc.perform(edit(id, token, "\"v2\"", Values.map("title", "  修改后的标题  ", "body", body)))
                .andExpect(status().isOk()).andExpect(header().string("ETag", "\"v3\""))
                .andExpect(jsonPath("$.data.title").value("修改后的标题"))
                .andExpect(jsonPath("$.data.body").value(body))
                .andExpect(jsonPath("$.data.status").value("PUBLISHED"))
                .andExpect(jsonPath("$.data.featured").value(true))
                .andExpect(jsonPath("$.data.stats.likeCount").value(1))
                .andExpect(jsonPath("$.data.stats.bookmarkCount").value(1))
                .andExpect(jsonPath("$.data.stats.commentCount").value(1)).andReturn().getResponse();
        assertTrue(data(result.getContentAsString()).get("excerpt").toString().contains("修订正文"));
        var after = row(id);
        assertTrue(((Number) after.get("updated_at")).longValue() > 1000);
        for (String changed : List.of("title", "body", "version", "updated_at")) {
            before.remove(changed);
            after.remove(changed);
        }
        assertEquals(before, after);
        for (String table : relations.keySet()) {
            assertEquals(relations.get(table), jdbc.queryForList("SELECT * FROM " + table + " WHERE work_id=?", id));
        }
        assertEquals(tasks, jdbc.queryForObject("SELECT COUNT(*) FROM background_tasks", Long.class));
        mvc.perform(get("/api/v1/works/" + id)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.title").value("修改后的标题"));
        mvc.perform(get("/api/v1/users/" + owner.getId() + "/works"))
                .andExpect(jsonPath("$.data.items[0].title").value("修改后的标题"));
        mvc.perform(get("/api/v1/works").param("q", "修改后的标题"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items[0].id").value(id));
    }

    @Test
    void onlyOwnerCanEditIncludingWhenViewerIsAdmin() throws Exception {
        var owner = account("USER");
        String id = work(owner, true);
        var input = Values.map("title", "修改", "body", "正文");
        mvc.perform(edit(id, null, "\"v2\"", input)).andExpect(status().isUnauthorized());
        for (String role : List.of("USER", "ADMIN")) {
            mvc.perform(edit(id, bearer(account(role)), "\"v2\"", input)).andExpect(status().isNotFound());
        }
        mvc.perform(edit(Values.id(), bearer(owner), "\"v2\"", input)).andExpect(status().isNotFound());
        assertEquals(2L, ((Number) row(id).get("version")).longValue());
    }

    @ParameterizedTest
    @ValueSource(strings = {"DRAFT", "FAILED", "PROCESSING"})
    void rejectsNonPublishedStates(String state) throws Exception {
        var owner = account("USER");
        String id = work(owner, false);
        jdbc.update("UPDATE works SET status=? WHERE id=?", state, id);
        var before = row(id);
        mvc.perform(edit(id, bearer(owner), "\"v1\"", Values.map("title", "修改", "body", "正文")))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("WORK_NOT_EDITABLE"));
        assertEquals(before, row(id));
    }

    @Test
    void checksVersionAndRejectsStaleContentAfterAdminDesignation() throws Exception {
        var owner = account("USER");
        String id = work(owner, true), token = bearer(owner);
        var input = Values.map("title", "修订", "body", "内容");
        mvc.perform(edit(id, token, null, input)).andExpect(status().is(428));
        mvc.perform(edit(id, token, "broken", input)).andExpect(status().isBadRequest());
        mvc.perform(edit(id, token, "\"v1\"", input)).andExpect(status().isPreconditionFailed());
        mvc.perform(put("/api/v1/admin/works/" + id + "/featured")
                        .header("Authorization", bearer(account("ADMIN"))).header("If-Match", "\"v2\"")
                        .contentType("application/json").content("{\"featured\":true,\"reason\":\"精选\"}"))
                .andExpect(status().isOk());
        mvc.perform(edit(id, token, "\"v2\"", input)).andExpect(status().isPreconditionFailed());
        mvc.perform(edit(id, token, "\"v3\"", input)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.featured").value(true));
    }

    @Test
    void validatesRequiredFieldsLengthsAndImmutableFields() throws Exception {
        var owner = account("USER");
        String id = work(owner, true), token = bearer(owner);
        var before = row(id);
        for (var input : List.of(
                Values.map("title", " ", "body", "正文"),
                Values.map("title", "标题", "body", " \n\t "),
                Values.map("title", "🌍".repeat(121), "body", "正文"),
                Values.map("title", "标题", "body", "🌍".repeat(20001)),
                Values.map("title", null, "body", "正文"),
                Values.map("title", "标题", "body", null),
                Values.map("title", "标题"), Values.map("body", "正文"))) {
            mvc.perform(edit(id, token, "\"v2\"", input)).andExpect(status().isUnprocessableEntity());
        }
        for (String extra : List.of("kind", "status", "featured", "mediaAssetIds", "coverAssetId", "musicLinkId")) {
            mvc.perform(edit(id, token, "\"v2\"", Values.map("title", "标题", "body", "正文", extra, null)))
                    .andExpect(status().isUnprocessableEntity());
        }
        assertEquals(before, row(id));
        mvc.perform(edit(id, token, "\"v2\"", Values.map("title", "🌍".repeat(120), "body", "🌍".repeat(20000))))
                .andExpect(status().isOk());
    }

    private String asset(UserRow owner, String purpose, String type) {
        String id = Values.id();
        jdbc.update("""
                INSERT INTO assets(id,owner_id,purpose,media_type,status,mime_type,storage_key,size_bytes,created_at)
                VALUES(?,?,?,?,'READY',?,'original/test',10,1000)
                """, id, owner.getId(), purpose, type, type.equals("IMAGE") ? "image/png" : type.equals("AUDIO") ? "audio/mpeg" : "video/mp4");
        return id;
    }

    @ParameterizedTest
    @ValueSource(strings = {"IMAGE", "VIDEO", "AUDIO", "MUSIC_LINK"})
    void permitsEmptyDescriptionAndKeepsMediaAndCover(String kind) throws Exception {
        var owner = account("USER");
        String id = work(owner, true), token = bearer(owner), cover = asset(owner, "WORK_COVER", "IMAGE");
        jdbc.update("UPDATE works SET kind=?,cover_asset_id=? WHERE id=?", kind, cover, id);
        if (kind.equals("MUSIC_LINK")) {
            String music = Values.id();
            jdbc.update("""
                    INSERT INTO music_links(id,owner_id,provider,source_url,metadata_status,created_at)
                    VALUES(?,?,'NETEASE','https://music.163.com/#/song?id=123','UNAVAILABLE',1000)
                    """, music, owner.getId());
            jdbc.update("UPDATE works SET music_link_id=? WHERE id=?", music, id);
        } else {
            for (int position = 0; position < (kind.equals("IMAGE") ? 2 : 1); position++) {
                jdbc.update("INSERT INTO work_assets(work_id,asset_id,position) VALUES(?,?,?)", id,
                        asset(owner, "WORK_MEDIA", kind), position);
            }
        }
        var bindings = jdbc.queryForList("SELECT * FROM work_assets WHERE work_id=? ORDER BY position", id);
        var before = row(id);
        mvc.perform(edit(id, token, "\"v2\"", Values.map("title", "新标题", "body", "")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.body").value(""));
        var after = row(id);
        for (String field : List.of("kind", "cover_asset_id", "music_link_id", "status", "published_at")) {
            assertEquals(before.get(field), after.get(field), field);
        }
        assertEquals(bindings, jdbc.queryForList("SELECT * FROM work_assets WHERE work_id=? ORDER BY position", id));
    }

    @Test
    void failedUpdateOrViewAssemblyRollsBackContent() throws Exception {
        var owner = account("USER");
        String id = work(owner, true), token = bearer(owner);
        var before = row(id);
        var input = Values.map("title", "新标题", "body", "新正文");
        doReturn(0).when(works).updateContent(any(), anyLong());
        mvc.perform(edit(id, token, "\"v2\"", input)).andExpect(status().isPreconditionFailed());
        assertEquals(before, row(id));
        reset(works);
        doThrow(new IllegalStateException("View assembly failure")).when(views).detail(any(), any());
        mvc.perform(edit(id, token, "\"v2\"", input)).andExpect(status().isInternalServerError());
        assertEquals(before, row(id));
    }
}
