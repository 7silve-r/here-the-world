package com.silver.backend;

import com.silver.backend.business.persistence.mapper.SiteActivityMapper;
import com.silver.backend.business.system.SiteActivityService;
import com.silver.backend.infrastructure.Crypto;
import com.silver.backend.infrastructure.JsonCodec;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executors;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@AutoConfigureMockMvc
class SiteActivityTest extends BackendTestSupport {
    @Autowired private MockMvc mvc;
    @Autowired private SiteActivityMapper mapper;
    @Autowired private SiteActivityService service;
    @Autowired private Crypto crypto;
    @Autowired private JsonCodec json;
    @Autowired private JdbcTemplate jdbc;

    @Test
    void browserCountsOnce() throws Exception {
        String value = visit(null);
        String id = (String) crypto.open("site-visitor", value, "INVALID").get("visitor");
        String date = service.activity().today();
        String hash = crypto.keyedDigest("site-visitor", date + ":" + id);
        assertNotEquals(id, hash);
        for (int i = 0; i < 3; i++) visit(value);
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM daily_visits WHERE visit_date=? AND visitor_hash=?",
                Integer.class, date, hash));
        var response = mvc.perform(get("/api/v1/system/activity"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "private, no-store"))
                .andReturn().getResponse();
        Map<?, ?> data = (Map<?, ?>) json.readMap(response.getContentAsString()).get("data");
        assertEquals("Asia/Shanghai", data.get("timezone"));
        assertEquals(30, ((List<?>) data.get("days")).size());
        assertFalse(response.getContentAsString().contains(hash));
        assertFalse(response.getContentAsString().contains(id));
    }

    @Test
    void countsDifferentBrowsers() throws Exception {
        String first = visit(null), second = visit(null);
        assertNotEquals(crypto.open("site-visitor", first, "INVALID").get("visitor"),
                crypto.open("site-visitor", second, "INVALID").get("visitor"));
    }

    @Test
    void replacesInvalidCookies() throws Exception {
        for (String value : List.of("modified", crypto.ticket("other", Map.of(), 10000),
                crypto.ticket("site-visitor", Map.of("visitor", "not-an-id"), 10000),
                crypto.ticket("site-visitor", Map.of("visitor", crypto.randomToken()), -1))) {
            String replacement = visit(value);
            assertNotEquals(value, replacement);
            assertTrue(((String) crypto.open("site-visitor", replacement, "INVALID").get("visitor"))
                    .matches("[A-Za-z0-9_-]{43}"));
        }
    }

    @Test
    void rejectsForeignOrigins() throws Exception {
        mvc.perform(post("/api/v1/system/visits").header("Origin", "https://foreign.example"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/system/visits")).andExpect(status().isForbidden());
    }

    @Test
    void rollsOverAtBeijingMidnight() {
        var before = at("2041-05-01T15:59:59Z");
        var after = at("2041-05-01T16:00:00Z");
        String cookie = before.visit(null).cookie();
        before.visit(cookie);
        after.visit(cookie);
        assertEquals("2041-05-01", before.activity().today());
        assertEquals("2041-05-02", after.activity().today());
        assertEquals(1, before.activity().todayVisitors());
        assertEquals(1, after.activity().todayVisitors());
        assertEquals(1, after.activity().days().get(28).visitors());
        assertEquals(0, after.activity().days().get(27).visitors());
        assertEquals("2041-04-03", after.activity().days().get(0).date());
    }

    @Test
    void concurrentVisitsCountOnce() throws Exception {
        var fixed = at("2042-06-01T04:00:00Z");
        String cookie = fixed.visit(null).cookie();
        var pool = Executors.newFixedThreadPool(4);
        try {
            var results = pool.invokeAll(java.util.stream.IntStream.range(0, 12)
                    .<java.util.concurrent.Callable<String>>mapToObj(i -> () -> fixed.visit(cookie).date()).toList());
            for (var result : results) assertEquals("2042-06-01", result.get());
            assertEquals(1, fixed.activity().todayVisitors());
        } finally {
            pool.shutdownNow();
        }
    }

    private SiteActivityService at(String instant) {
        return new SiteActivityService(mapper, crypto, Clock.fixed(Instant.parse(instant), ZoneOffset.UTC));
    }

    private String visit(String cookie) throws Exception {
        var request = post("/api/v1/system/visits").header("Origin", "http://localhost:5173");
        if (cookie != null) request.cookie(new Cookie("htw_visitor", cookie));
        var response = mvc.perform(request).andExpect(status().isOk()).andReturn().getResponse();
        String header = response.getHeader("Set-Cookie");
        assertNotNull(header);
        assertTrue(header.contains("HttpOnly"));
        assertTrue(header.contains("Secure"));
        assertTrue(header.contains("SameSite=Lax"));
        assertTrue(header.contains("Path=/api/v1/system/visits"));
        assertTrue(header.contains("Max-Age=2592000"));
        return header.split(";", 2)[0].substring("htw_visitor=".length());
    }
}
