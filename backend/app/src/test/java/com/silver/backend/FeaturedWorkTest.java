package com.silver.backend;

import com.silver.backend.common.Values;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class FeaturedWorkTest extends AdminTestSupport {
    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder feature(
            String id, boolean enabled, String version, String token) {
        var request = put("/api/v1/admin/works/" + id + "/featured")
                .contentType("application/json")
                .content(json.write(Values.map("featured", enabled, "reason", "系列精选")));
        if (version != null) request.header("If-Match", version);
        if (token != null) request.header("Authorization", token);
        return request;
    }

    @Test
    void onlyCurrentAdminCanDesignatePublishedWorks() throws Exception {
        var owner = account("USER");
        String id = work(owner, true), admin = bearer(account("ADMIN"));
        mvc.perform(feature(id, true, "\"v2\"", null)).andExpect(status().isUnauthorized());
        mvc.perform(feature(id, true, "\"v2\"", bearer(owner))).andExpect(status().isForbidden());
        mvc.perform(feature(work(owner, false), true, "\"v1\"", admin)).andExpect(status().isNotFound());
        mvc.perform(feature(id, true, "\"v2\"", admin).header("X-Request-ID", "feature-designation"))
                .andExpect(status().isOk()).andExpect(header().string("ETag", "\"v3\""))
                .andExpect(jsonPath("$.data.featured").value(true));
        mvc.perform(get("/api/v1/works/" + id)).andExpect(jsonPath("$.data.featured").value(true));
        var row = jdbc.queryForMap("SELECT * FROM admin_audit_logs WHERE target_id=?", id);
        assertEquals("WORK_FEATURED", row.get("action"));
        assertEquals("系列精选", row.get("reason"));
        assertEquals("feature-designation", row.get("request_id"));
        mvc.perform(feature(id, true, "\"v3\"", admin)).andExpect(header().string("ETag", "\"v3\""));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM admin_audit_logs WHERE target_id=?", Integer.class, id));
        mvc.perform(feature(id, false, "\"v3\"", admin)).andExpect(jsonPath("$.data.featured").value(false))
                .andExpect(header().string("ETag", "\"v4\""));
        mvc.perform(get("/api/v1/admin/audit-logs").header("Authorization", admin).param("action", "WORK_UNFEATURED"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items[0].targetId").value(id));
    }

    @Test
    void validatesVersionAndDoesNotAllowAuthorToInjectFlag() throws Exception {
        var owner = account("USER");
        String id = work(owner, true), admin = bearer(account("ADMIN"));
        mvc.perform(feature(id, true, null, admin)).andExpect(status().is(428));
        mvc.perform(feature(id, true, "broken", admin)).andExpect(status().isBadRequest());
        mvc.perform(feature(id, true, "\"v1\"", admin)).andExpect(status().isPreconditionFailed());
        assertFalse(jdbc.queryForObject("SELECT featured FROM works WHERE id=?", Boolean.class, id));
        var input = Values.map("kind", "TEXT", "title", "不能自荐", "body", "正文", "mediaAssetIds", List.of(),
                "coverAssetId", null, "musicLinkId", null, "featured", true);
        mvc.perform(post("/api/v1/works").header("Authorization", bearer(owner))
                        .header("Idempotency-Key", Values.id()).contentType("application/json").content(json.write(input)))
                .andExpect(status().isUnprocessableEntity());
        var downgraded = account("ADMIN");
        String token = bearer(downgraded);
        jdbc.update("UPDATE users SET role='USER' WHERE id=?", downgraded.getId());
        mvc.perform(feature(id, true, "\"v2\"", token)).andExpect(status().isForbidden());
    }

    @Test
    @SuppressWarnings("unchecked")
    void filtersSnapshotsAndBindsCursorToFilter() throws Exception {
        var owner = account("USER");
        String first = work(owner, true), second = work(owner, true), ordinary = work(owner, true);
        jdbc.update("UPDATE works SET featured=TRUE,published_at=? WHERE id=?", 1000L, first);
        jdbc.update("UPDATE works SET featured=TRUE,published_at=? WHERE id=?", 2000L, second);
        jdbc.update("UPDATE works SET published_at=? WHERE id=?", 3000L, ordinary);
        var response = mvc.perform(get("/api/v1/feed").param("featured", "true").param("limit", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items[0].id").value(second))
                .andExpect(jsonPath("$.data.items[0].featured").value(true))
                .andExpect(jsonPath("$.data.hasMore").value(true)).andReturn().getResponse();
        String cursor = (String) data(response.getContentAsString()).get("nextCursor");
        mvc.perform(get("/api/v1/feed").param("cursor", cursor)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_CURSOR"));
        // New designations enter a new snapshot; removed designations are skipped immediately.
        jdbc.update("UPDATE works SET featured=TRUE WHERE id=?", ordinary);
        jdbc.update("UPDATE works SET featured=FALSE WHERE id=?", first);
        mvc.perform(get("/api/v1/feed").param("featured", "true").param("cursor", cursor))
                .andExpect(jsonPath("$.data.items.length()").value(0)).andExpect(jsonPath("$.data.hasMore").value(false));
        mvc.perform(get("/api/v1/feed").param("featured", "true"))
                .andExpect(jsonPath("$.data.items.length()").value(2))
                .andExpect(jsonPath("$.data.items[0].id").value(ordinary));
        mvc.perform(get("/api/v1/feed")).andExpect(status().isOk());
        mvc.perform(get("/api/v1/feed").param("featured", "invalid")).andExpect(status().isBadRequest());
    }
}
