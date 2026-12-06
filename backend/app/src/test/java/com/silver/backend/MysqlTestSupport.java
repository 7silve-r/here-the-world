package com.silver.backend;

import com.silver.backend.common.Values;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;

import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.*;

@EnabledIfSystemProperty(named = "htw.mysql-tests", matches = "true")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
abstract class MysqlTestSupport {
    protected ConfigurableApplicationContext first, second;
    protected JdbcTemplate jdbc;

    @BeforeAll
    void startNodes() {
        String url = System.getenv("TEST_DB_URL");
        // Fixture deletion is allowed only in a deliberately named, isolated test database.
        if (url == null || !url.matches("jdbc:mysql://(127\\.0\\.0\\.1|localhost):[0-9]+/htw_test_[A-Za-z0-9_]+(?:\\?.*)?")
                || !"htw_test".equals(System.getenv("TEST_DB_USERNAME"))) {
            throw new IllegalArgumentException("Use a localhost htw_test_* database and the htw_test account");
        }
        String root = Path.of("target", "mysql-" + Values.id()).toAbsolutePath().toString();
        first = start(root);
        try {
            second = start(root);
            jdbc = first.getBean(JdbcTemplate.class);
            assertTrue(jdbc.queryForObject("SELECT VERSION()", String.class).startsWith("8."));
            assertTrue(jdbc.queryForObject("SELECT CURRENT_USER()", String.class).startsWith("htw_test@"));
            assertTrue(jdbc.queryForObject("SELECT DATABASE()", String.class).startsWith("htw_test_"));
            assertNotSame(first.getBean(com.silver.backend.infrastructure.TransactionHelper.class),
                    second.getBean(com.silver.backend.infrastructure.TransactionHelper.class));
        } catch (RuntimeException | Error failure) {
            first.close();
            throw failure;
        }
    }

    private ConfigurableApplicationContext start(String root) {
        return new SpringApplicationBuilder(BackendApplication.class).profiles("test", "mysql-test")
                .run("--server.port=0", "--server.address=127.0.0.1", "--htw.storage-root=" + root);
    }

    @BeforeEach
    void cleanDatabase() {
        for (String table : List.of("gomoku_moves", "gomoku_rooms", "notifications", "reports", "daily_visits", "admin_audit_logs", "background_tasks", "feed_items", "feed_sessions", "comments", "bookmarks",
                "work_likes", "work_assets", "works", "uploads", "assets", "music_links", "sessions",
                "verification_codes", "password_resets", "users", "idempotency", "rate_limits", "resource_locks")) {
            jdbc.update("DELETE FROM " + table);
        }
    }

    @AfterAll
    void stopNodes() {
        if (second != null) second.close();
        if (first != null) first.close();
    }

    protected <T> List<T> race(Callable<T> a, Callable<T> b) throws Exception {
        var pool = Executors.newFixedThreadPool(2);
        var barrier = new CyclicBarrier(2);
        try {
            var left = pool.submit(() -> { barrier.await(10, TimeUnit.SECONDS); return a.call(); });
            var right = pool.submit(() -> { barrier.await(10, TimeUnit.SECONDS); return b.call(); });
            return List.of(left.get(30, TimeUnit.SECONDS), right.get(30, TimeUnit.SECONDS));
        } finally {
            pool.shutdownNow();
            assertTrue(pool.awaitTermination(5, TimeUnit.SECONDS));
        }
    }

    protected String user() {
        String id = Values.id();
        jdbc.update("""
                INSERT INTO users(id,email,username,password_hash,display_name,bio,email_verified,
                  theme,motion,auto_play_media,created_at)
                VALUES(?,?,?,'unused','并发作者','',TRUE,'SYSTEM','SYSTEM',TRUE,?)
                """, id, id + "@example.test", "mysql_" + id.substring(0, 12), Values.now());
        return id;
    }
}
