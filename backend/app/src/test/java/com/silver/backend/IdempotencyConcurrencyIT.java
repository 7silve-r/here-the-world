package com.silver.backend;

import com.silver.backend.business.system.RequestControl;
import com.silver.backend.common.*;
import org.junit.jupiter.api.Test;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;
import static org.junit.jupiter.api.Assertions.*;

class IdempotencyConcurrencyIT extends MysqlTestSupport {
    @Test
    void executesOnce() throws Exception {
        String user = user(), key = Values.id(), counter = Values.id();
        var calls = new AtomicInteger();
        Supplier<Reply> action = () -> {
            calls.incrementAndGet();
            jdbc.update("INSERT INTO rate_limits VALUES(?,1,?)", counter, Values.now() + 600_000);
            return Reply.ok(Map.of("id", counter));
        };
        var result = race(() -> invoke(first.getBean(RequestControl.class), user, key, action),
                () -> invoke(second.getBean(RequestControl.class), user, key, action));
        assertTrue(result.contains("OK"));
        assertTrue(result.stream().allMatch(s -> s.equals("OK") || s.equals("REQUEST_IN_PROGRESS")));
        Reply replay = second.getBean(RequestControl.class).idempotency(user, "/test", key, Map.of("value", 1), action);
        assertEquals(Map.of("id", counter), replay.data());
        assertEquals(1, calls.get());
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM rate_limits", Integer.class));
    }

    @Test
    void rejectsConflict() {
        String user = user(), key = Values.id();
        first.getBean(RequestControl.class).idempotency(user, "/test", key, Map.of("value", 1), () -> Reply.ok("first"));
        ApiException error = assertThrows(ApiException.class, () -> second.getBean(RequestControl.class)
                .idempotency(user, "/test", key, Map.of("value", 2), () -> Reply.ok("second")));
        assertEquals("IDEMPOTENCY_CONFLICT", error.code);
    }

    @Test
    void rollsBackBusiness() {
        String user = user(), key = Values.id(), id = Values.id();
        assertThrows(IllegalStateException.class, () -> first.getBean(RequestControl.class)
                .idempotency(user, "/test", key, Map.of(), () -> {
                    jdbc.update("INSERT INTO rate_limits VALUES(?,1,1)", id);
                    throw new IllegalStateException("fixture failure");
                }));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM rate_limits", Integer.class));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM idempotency", Integer.class));
        assertEquals(200, second.getBean(RequestControl.class)
                .idempotency(user, "/test", key, Map.of(), () -> Reply.ok("retry")).status());
    }

    private String invoke(RequestControl control, String user, String key, Supplier<Reply> action) {
        try { control.idempotency(user, "/test", key, Map.of("value", 1), action); return "OK"; }
        catch (ApiException error) { return error.code; }
    }
}
