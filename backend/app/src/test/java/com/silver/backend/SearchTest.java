package com.silver.backend;

import com.silver.backend.business.persistence.UserRow;
import com.silver.backend.business.persistence.WorkRow;
import com.silver.backend.business.persistence.mapper.WorkMapper;
import com.silver.backend.common.Values;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

class SearchTest extends AdminTestSupport {
    @Autowired private WorkMapper works;

    @Test
    void onlyPublicAndLiteralText() throws Exception {
        UserRow owner = account("USER");
        String term = "find_" + Values.id().substring(0, 8) + "%_'摄影";
        String published = insert(owner, term, "IMAGE", "PUBLISHED", 3000);
        insert(owner, term, "TEXT", "DRAFT", 5000);
        insert(owner, term, "TEXT", "PROCESSING", 6000);
        insert(owner, term, "TEXT", "FAILED", 7000);
        String other = insert(owner, "ordinary", "TEXT", "PUBLISHED", 4000);
        jdbc.update("UPDATE works SET body=? WHERE id=?", term.toUpperCase(), other);
        var result = search(get("/api/v1/works").param("q", " " + term + " "), 200);
        assertEquals(List.of(other, published), ids(result));
        assertEquals(List.of(published), ids(search(get("/api/v1/works").param("q", term).param("kind", "IMAGE"), 200)));
        assertTrue(ids(search(get("/api/v1/works").param("q", "' OR 1=1 --"), 200)).isEmpty());
    }

    @Test
    void stablePaginationAndBoundFilter() throws Exception {
        UserRow owner = account("USER");
        String term = "page_" + Values.id();
        var expected = new ArrayList<String>();
        for (int i = 0; i < 5; i++) expected.add(insert(owner, term, "TEXT", "PUBLISHED", 1000));
        expected.sort(java.util.Comparator.reverseOrder());
        var actual = new ArrayList<String>();
        String cursor = null;
        do {
            var request = get("/api/v1/works").param("q", term).param("kind", "TEXT").param("limit", "2");
            if (cursor != null) request.param("cursor", cursor);
            var page = search(request, 200);
            actual.addAll(ids(page));
            cursor = (String) page.get("nextCursor");
            assertEquals(cursor != null, page.get("hasMore"));
            if (cursor != null) {
                search(get("/api/v1/works").param("q", "different").param("kind", "TEXT").param("cursor", cursor), 400);
                search(get("/api/v1/works").param("q", term).param("kind", "IMAGE").param("cursor", cursor), 400);
            }
        } while (cursor != null);
        assertEquals(expected, actual);
    }

    @Test
    void validatesQueryAndLimit() throws Exception {
        search(get("/api/v1/works").param("q", "🌟".repeat(100)), 200);
        search(get("/api/v1/works").param("q", "🌟".repeat(101)), 400);
        for (String kind : List.of("INVALID", "text", " PUBLISHED ")) search(get("/api/v1/works").param("kind", kind), 400);
        for (String limit : List.of("0", "51", "abc")) search(get("/api/v1/works").param("limit", limit), 400);
        search(get("/api/v1/works").param("cursor", "changed"), 400);
    }

    @Test
    @SuppressWarnings("unchecked")
    void currentViewerState() throws Exception {
        UserRow owner = account("USER"), reader = account("USER");
        String term = "viewer_" + Values.id();
        String id = insert(owner, term, "TEXT", "PUBLISHED", 5000);
        mvc.perform(put("/api/v1/works/" + id + "/like").header("Authorization", bearer(reader)));
        var guest = (Map<String, Object>) ((List<Map<String, Object>>) search(get("/api/v1/works").param("q", term), 200).get("items")).get(0).get("viewer");
        assertEquals(false, guest.get("liked"));
        var mine = (Map<String, Object>) ((List<Map<String, Object>>) search(get("/api/v1/works").param("q", term).header("Authorization", bearer(reader)), 200).get("items")).get(0).get("viewer");
        assertEquals(true, mine.get("liked"));
    }

    private String insert(UserRow owner, String title, String kind, String status, long time) {
        var row = new WorkRow();
        row.setId(Values.id()); row.setOwnerId(owner.getId()); row.setKind(kind); row.setStatus(status);
        row.setVersion(1); row.setTitle(title); row.setBody("正文"); row.setCreatedAt(time); row.setUpdatedAt(time);
        if ("PUBLISHED".equals(status)) row.setPublishedAt(time);
        works.insert(row);
        return row.getId();
    }

    private Map<String, Object> search(MockHttpServletRequestBuilder request, int status) throws Exception {
        var response = mvc.perform(request).andReturn().getResponse();
        assertEquals(status, response.getStatus(), response.getContentAsString());
        return status == 200 ? data(response.getContentAsString()) : Map.of();
    }

    @SuppressWarnings("unchecked")
    private List<String> ids(Map<String, Object> page) {
        return ((List<Map<String, Object>>) page.get("items")).stream().map(row -> (String) row.get("id")).toList();
    }
}
