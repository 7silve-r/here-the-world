package com.silver.backend;

import com.silver.backend.bootstrap.TaskConfiguration;
import com.silver.backend.business.auth.AuthService;
import com.silver.backend.business.feed.QueryService;
import com.silver.backend.business.media.MediaService;
import com.silver.backend.business.persistence.AssetRow;
import com.silver.backend.business.persistence.WorkRow;
import com.silver.backend.business.persistence.mapper.*;
import com.silver.backend.business.system.RequestControl;
import com.silver.backend.business.work.WorkService;
import com.silver.backend.common.Values;
import com.silver.backend.infrastructure.*;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class RetentionTest extends BackendTestSupport {
    private static final long DAY = 86_400_000L;
    private static final Path ROOT = Path.of("target", "retention-" + Values.id()).toAbsolutePath().normalize();
    @Autowired private JdbcTemplate jdbc;
    @Autowired private SqlSessionTemplate sql;
    @Autowired private AuthService auth;
    @Autowired private QueryService queries;
    @Autowired private MediaService media;
    @Autowired private RequestControl control;
    @Autowired private TaskQueue queue;
    @Autowired private TransactionHelper tx;
    @Autowired private WorkMapper works;
    @MockitoSpyBean private AssetMapper assets;
    @MockitoSpyBean private AuthMapper users;
    @MockitoSpyBean private FeedMapper feed;
    @MockitoSpyBean private ControlMapper controls;
    @MockitoSpyBean private FileStorage storage;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("htw.storage-root", ROOT::toString);
        registry.add("htw.cleanup.batch-size", () -> 2);
        registry.add("htw.cleanup.upload-days", () -> 7);
        registry.add("htw.cleanup.asset-days", () -> 7);
    }

    @BeforeEach
    void clearFixtures() {
        // This class has its own test database and storage root.
        for (String table : List.of("background_tasks", "feed_items", "feed_sessions", "work_assets", "works",
                "uploads", "assets", "sessions", "verification_codes", "password_resets", "users",
                "rate_limits", "idempotency", "resource_locks")) {
            jdbc.update("DELETE FROM " + table);
        }
    }

    @AfterAll
    static void removeFiles() throws IOException {
        if (!ROOT.getParent().equals(Path.of("target").toAbsolutePath().normalize())) {
            throw new IOException("Unexpected test storage root");
        }
        if (Files.exists(ROOT)) {
            try (var paths = Files.walk(ROOT)) {
                for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) Files.deleteIfExists(path);
            }
        }
    }

    @Test
    void cleansAuth() {
        String owner = user();
        String oldSession = session(owner, Values.now() - 8 * DAY);
        String recentSession = session(owner, Values.now() - 60_000);
        String activeSession = session(owner, Values.now() + DAY);
        code(owner, Values.now() - 2 * DAY);
        String oldReset = reset(owner, Values.now() - 2 * DAY, false);
        String activeReset = reset(owner, Values.now() + DAY, true);

        auth.cleanup();

        assertNull(users.session(oldSession));
        assertNotNull(users.session(recentSession));
        assertNotNull(users.session(activeSession));
        assertNull(users.code(owner));
        assertNull(users.reset(oldReset));
        assertNotNull(users.reset(activeReset));
        assertNotNull(users.user(owner));
    }

    @Test
    void keepsFreshProofs() {
        String owner = user();
        code(owner, Values.now() - 60_000);
        String token = reset(owner, Values.now() - 60_000, false);
        auth.cleanup();
        assertNotNull(users.code(owner));
        assertNotNull(users.reset(token));
    }

    @Test
    void boundsAuth() {
        for (int i = 0; i < 3; i++) {
            String owner = user();
            session(owner, Values.now() - 8 * DAY);
            code(owner, Values.now() - 2 * DAY);
            reset(owner, Values.now() - 2 * DAY, true);
        }
        auth.cleanup();
        assertEquals(1, count("sessions"));
        assertEquals(1, count("verification_codes"));
        assertEquals(1, count("password_resets"));
        auth.cleanup();
        assertEquals(0, count("sessions"));
        assertEquals(0, count("verification_codes"));
        assertEquals(0, count("password_resets"));
        assertEquals(3, count("users"));
    }

    @Test
    void keepsReplacedCode() {
        String owner = user();
        code(owner, Values.now() - 2 * DAY);
        doAnswer(call -> {
            var rows = sql.getMapper(AuthMapper.class).staleCodes(call.getArgument(0), call.getArgument(1));
            jdbc.update("UPDATE verification_codes SET code_hash='new-proof',expires_at=? WHERE user_id=?",
                    Values.now() + DAY, owner);
            return rows;
        }).when(users).staleCodes(anyLong(), anyInt());
        auth.cleanup();
        assertEquals("new-proof", users.code(owner).getCodeHash());
    }

    @Test
    void cleansFeed() {
        String expired = snapshot(Values.now() - 60_000), active = snapshot(Values.now() + DAY);
        feed.item(expired, 0, Values.id());
        feed.item(active, 0, Values.id());
        queries.cleanup();
        assertNull(feed.get(expired));
        assertNotNull(feed.get(active));
        assertEquals(1, count("feed_items"));
    }

    @Test
    void boundsFeed() {
        for (int i = 0; i < 3; i++) snapshot(Values.now() - 60_000);
        queries.cleanup();
        assertEquals(1, count("feed_sessions"));
        queries.cleanup();
        assertEquals(0, count("feed_sessions"));
    }

    @Test
    void rollsBackFeed() {
        String id = snapshot(Values.now() - 60_000);
        feed.item(id, 0, Values.id());
        doAnswer(call -> {
            sql.getMapper(FeedMapper.class).deleteExpiredSession(call.getArgument(0), call.getArgument(1));
            throw new DataAccessResourceFailureException("feed deletion failed");
        }).when(feed).deleteExpiredSession(anyString(), anyLong());
        assertThrows(DataAccessResourceFailureException.class, queries::cleanup);
        assertNotNull(feed.get(id));
        assertEquals(1, count("feed_items"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"CREATED", "RECEIVING", "UPLOADED"})
    void expiresUpload(String state) {
        AssetRow asset = asset(Values.now(), "UPLOADED".equals(state) ? "UPLOADED" : "CREATED");
        String upload = upload(asset, state, Values.now() - 60_000, null);
        long start = Values.now();
        media.cleanup();
        assertEquals("EXPIRED", assets.upload(upload).getState());
        assertTrue(assets.upload(upload).getFinishedAt() >= start);
        assertEquals("FAILED", assets.asset(asset.getId()).getStatus());
        assertEquals("UPLOAD_EXPIRED", assets.asset(asset.getId()).getFailureCode());
    }

    @ParameterizedTest
    @ValueSource(strings = {"CREATED", "RECEIVING", "UPLOADED"})
    void keepsActiveUpload(String state) throws IOException {
        AssetRow asset = asset(Values.now() - 2 * DAY, "CREATED");
        files(asset);
        String upload = upload(asset, state, Values.now() + DAY, null);
        media.cleanup();
        assertEquals(state, assets.upload(upload).getState());
        untouched(asset);
    }

    @Test
    void boundsExpired() {
        for (int i = 0; i < 3; i++) upload(asset(Values.now(), "CREATED"), "CREATED", Values.now() - 1, null);
        media.cleanup();
        assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM uploads WHERE state='EXPIRED'", Integer.class));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM uploads WHERE state='CREATED'", Integer.class));
    }

    @Test
    void keepsProcessing() throws IOException {
        AssetRow asset = asset(Values.now() - 30 * DAY, "PROCESSING");
        files(asset);
        for (String state : List.of("PENDING", "RUNNING")) {
            String task = queue.enqueue("ASSET", Map.of("assetId", asset.getId()));
            jdbc.update("UPDATE background_tasks SET state=?,attempts=8,created_at=1,finished_at=NULL WHERE id=?", state, task);
        }
        media.cleanup();
        queue.cleanup();
        untouched(asset);
        assertEquals(2, count("background_tasks"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"avatar", "DRAFT", "PROCESSING", "PUBLISHED", "FAILED", "media"})
    void keepsReferences(String reference) throws IOException {
        AssetRow asset = asset(Values.now() - 2 * DAY, "READY");
        files(asset);
        if ("avatar".equals(reference)) {
            jdbc.update("UPDATE users SET avatar_asset_id=? WHERE id=?", asset.getId(), asset.getOwnerId());
        } else if ("media".equals(reference)) {
            WorkRow work = work(asset, "DRAFT", false);
            works.bind(work.getId(), asset.getId(), 0);
        } else {
            work(asset, reference, true);
        }
        media.cleanup();
        untouched(asset);
    }

    @Test
    void reclaimsFiles() throws IOException {
        AssetRow asset = asset(Values.now() - 2 * DAY, "READY");
        files(asset);
        media.cleanup();
        reclaimed(asset);
    }

    @Test
    void keepsYoungAsset() throws IOException {
        AssetRow asset = asset(Values.now(), "READY");
        files(asset);
        media.cleanup();
        untouched(asset);
    }

    @Test
    void boundsFiles() throws IOException {
        for (int i = 0; i < 3; i++) files(asset(Values.now() - 2 * DAY, "READY"));
        media.cleanup();
        assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM assets WHERE cleaned_at IS NOT NULL", Integer.class));
        media.cleanup();
        assertEquals(3, jdbc.queryForObject("SELECT COUNT(*) FROM assets WHERE cleaned_at IS NOT NULL", Integer.class));
    }

    @Test
    void retriesFiles() throws IOException {
        AssetRow asset = asset(Values.now() - 2 * DAY, "READY");
        files(asset);
        doThrow(new IOException("disk unavailable")).when(storage).delete(asset.getPlaybackKey());
        media.cleanup();
        assertEquals(asset, assets.asset(asset.getId()));
        assertFalse(Files.exists(storage.path(asset.getStorageKey())));
        assertTrue(Files.exists(storage.path(asset.getPlaybackKey())));
        doCallRealMethod().when(storage).delete(asset.getPlaybackKey());
        media.cleanup();
        reclaimed(asset);
    }

    @Test
    void retriesFileRecord() throws IOException {
        AssetRow asset = asset(Values.now() - 2 * DAY, "READY");
        files(asset);
        doAnswer(call -> {
            sql.getMapper(AssetMapper.class).updateAsset(call.getArgument(0));
            throw new DataAccessResourceFailureException("asset record failed");
        }).when(assets).updateAsset(any(AssetRow.class));
        assertThrows(DataAccessResourceFailureException.class, media::cleanup);
        assertEquals(asset, assets.asset(asset.getId()));
        assertFalse(Files.exists(storage.path(asset.getStorageKey())));
        doAnswer(call -> {
            sql.getMapper(AssetMapper.class).updateAsset(call.getArgument(0));
            return null;
        }).when(assets).updateAsset(any(AssetRow.class));
        media.cleanup();
        reclaimed(asset);
    }

    @Test
    void seesNewReference() throws IOException {
        AssetRow asset = asset(Values.now() - 2 * DAY, "READY");
        files(asset);
        doAnswer(call -> {
            var rows = sql.getMapper(AssetMapper.class).orphanAssets(
                    call.getArgument(0), call.getArgument(1), call.getArgument(2));
            work(asset, "DRAFT", true);
            return rows;
        }).when(assets).orphanAssets(anyLong(), anyLong(), anyInt());
        media.cleanup();
        untouched(asset);
    }

    @Test
    void waitsForBinding() throws Exception {
        AssetRow asset = asset(Values.now() - 2 * DAY, "READY");
        files(asset);
        var locked = new CountDownLatch(1);
        var selected = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        doAnswer(call -> {
            var rows = sql.getMapper(AssetMapper.class).orphanAssets(
                    call.getArgument(0), call.getArgument(1), call.getArgument(2));
            selected.countDown();
            return rows;
        }).when(assets).orphanAssets(anyLong(), anyLong(), anyInt());
        var pool = Executors.newFixedThreadPool(2);
        try {
            var binding = pool.submit(() -> tx.run("30:asset:" + asset.getId(), () -> {
                work(asset, "DRAFT", true);
                locked.countDown();
                await(release);
            }));
            await(locked);
            var cleanup = pool.submit(media::cleanup);
            await(selected);
            assertThrows(TimeoutException.class, () -> cleanup.get(150, TimeUnit.MILLISECONDS));
            release.countDown();
            binding.get(10, TimeUnit.SECONDS);
            cleanup.get(10, TimeUnit.SECONDS);
            untouched(asset);
        } finally {
            release.countDown();
            pool.shutdownNow();
            assertTrue(pool.awaitTermination(5, TimeUnit.SECONDS));
        }
    }

    @Test
    void purgesInOrder() {
        AssetRow asset = cleaned(Values.now() - 8 * DAY);
        String upload = upload(asset, "COMPLETED", 1, Values.now() - 8 * DAY);
        media.cleanup();
        assertNull(assets.upload(upload));
        assertNull(assets.asset(asset.getId()));
    }

    @ParameterizedTest
    @ValueSource(strings = {"COMPLETED", "CANCELLED", "EXPIRED"})
    void keepsRecentTerminal(String state) {
        AssetRow asset = cleaned(Values.now() - 8 * DAY);
        String upload = upload(asset, state, 1, Values.now());
        media.cleanup();
        assertNotNull(assets.upload(upload));
        assertNotNull(assets.asset(asset.getId()));
    }

    @Test
    void keepsRecentCleanup() {
        AssetRow asset = cleaned(Values.now());
        media.cleanup();
        assertNotNull(assets.asset(asset.getId()));
    }

    @Test
    void keepsRemainingKey() {
        AssetRow asset = cleaned(Values.now() - 8 * DAY);
        jdbc.update("UPDATE assets SET playback_key=? WHERE id=?", "processed/keep", asset.getId());
        media.cleanup();
        assertNotNull(assets.asset(asset.getId()));
    }

    @Test
    void boundsPurge() {
        for (int i = 0; i < 3; i++) upload(cleaned(Values.now() - 8 * DAY), "COMPLETED", 1, Values.now() - 8 * DAY);
        media.cleanup();
        assertEquals(1, count("uploads"));
        assertEquals(1, count("assets"));
        media.cleanup();
        assertEquals(0, count("uploads"));
        assertEquals(0, count("assets"));
    }

    @Test
    void cleansRequests() {
        String expired = request(Values.now() - DAY, 0, "cached");
        String stale = request(Values.now() - DAY, 0, null);
        String cache = request(Values.now() + DAY, 0, "cached");
        String running = request(Values.now() - DAY, Values.now() + DAY, null);
        control.cleanup();
        assertNull(controls.idem(expired));
        assertNull(controls.idem(stale));
        assertNotNull(controls.idem(cache));
        assertNotNull(controls.idem(running));
    }

    @Test
    void boundsRates() {
        for (int i = 0; i < 3; i++) {
            jdbc.update("INSERT INTO rate_limits(id,hits,expires_at) VALUES(?,1,1)", Values.id());
        }
        String fresh = Values.id();
        jdbc.update("INSERT INTO rate_limits(id,hits,expires_at) VALUES(?,1,?)", fresh, Values.now() + DAY);
        control.cleanup();
        assertEquals(2, count("rate_limits"));
        control.cleanup();
        assertEquals(1, count("rate_limits"));
    }

    @Test
    void keepsNewWindow() {
        String id = Values.id();
        jdbc.update("INSERT INTO rate_limits(id,hits,expires_at) VALUES(?,1,1)", id);
        doAnswer(call -> {
            var ids = sql.getMapper(ControlMapper.class).expiredRates(call.getArgument(0), call.getArgument(1));
            jdbc.update("UPDATE rate_limits SET expires_at=? WHERE id=?", Values.now() + DAY, id);
            return ids;
        }).when(controls).expiredRates(anyLong(), anyInt());
        control.cleanup();
        assertEquals(1, count("rate_limits"));
    }

    @Test
    void boundsLocks() {
        for (int i = 0; i < 3; i++) {
            jdbc.update("INSERT INTO resource_locks(lock_key,touched_at) VALUES(?,1)", Values.id());
        }
        tx.cleanupLocks();
        assertEquals(1, count("resource_locks"));
        tx.cleanupLocks();
        assertEquals(0, count("resource_locks"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"auth", "feed", "control", "media", "tasks", "locks"})
    void maintenanceContinues(String failed) {
        AuthService auth = mock(AuthService.class);
        QueryService feed = mock(QueryService.class);
        RequestControl control = mock(RequestControl.class);
        MediaService media = mock(MediaService.class);
        TaskQueue tasks = mock(TaskQueue.class);
        TransactionHelper locks = mock(TransactionHelper.class);
        var error = new IllegalStateException("maintenance fixture failure");
        switch (failed) {
            case "auth" -> doThrow(error).when(auth).cleanup();
            case "feed" -> doThrow(error).when(feed).cleanup();
            case "control" -> doThrow(error).when(control).cleanup();
            case "media" -> doThrow(error).when(media).cleanup();
            case "tasks" -> doThrow(error).when(tasks).cleanup();
            case "locks" -> doThrow(error).when(locks).cleanupLocks();
        }
        new ApplicationContextRunner().withUserConfiguration(TaskConfiguration.class)
                .withPropertyValues("htw.jobs-enabled=true")
                .withInitializer(context -> {
                    var factory = context.getBeanFactory();
                    factory.registerSingleton("auth", auth);
                    factory.registerSingleton("queries", feed);
                    factory.registerSingleton("control", control);
                    factory.registerSingleton("media", media);
                    factory.registerSingleton("queue", tasks);
                    factory.registerSingleton("tx", locks);
                    factory.registerSingleton("work", mock(WorkService.class));
                    factory.registerSingleton("mail", mock(MailGateway.class));
                }).run(context -> {
                    assertNull(context.getStartupFailure());
                    context.getBean(TaskConfiguration.ScheduledJobs.class).maintenance();
                    verify(auth).cleanup();
                    verify(feed).cleanup();
                    verify(control).cleanup();
                    verify(media).cleanup();
                    verify(tasks).cleanup();
                    verify(locks).cleanupLocks();
                });
    }

    @ParameterizedTest
    @ValueSource(strings = {"batch-zero", "batch-large", "upload-zero", "asset-zero", "overflow"})
    void rejectsBadPolicy(String kind) {
        MediaService service = new MediaService();
        switch (kind) {
            case "batch-zero" -> ReflectionTestUtils.setField(service, "cleanupBatch", 0);
            case "batch-large" -> ReflectionTestUtils.setField(service, "cleanupBatch", 1001);
            case "upload-zero" -> ReflectionTestUtils.setField(service, "uploadDays", 0L);
            case "asset-zero" -> ReflectionTestUtils.setField(service, "assetDays", 0L);
            case "overflow" -> ReflectionTestUtils.setField(service, "uploadDays", Long.MAX_VALUE);
        }
        Class<? extends RuntimeException> expected = "overflow".equals(kind)
                ? ArithmeticException.class : IllegalArgumentException.class;
        assertThrows(expected, () -> ReflectionTestUtils.invokeMethod(service, "validateCleanup"));
    }

    private String user() {
        String id = Values.id();
        jdbc.update("""
                INSERT INTO users(id,email,username,password_hash,display_name,bio,email_verified,
                  theme,motion,auto_play_media,created_at)
                VALUES(?,?,?,'hash','清理测试','',TRUE,'SYSTEM','SYSTEM',TRUE,?)
                """, id, id + "@example.test", "retain_" + id.substring(0, 12), Values.now());
        return id;
    }

    private String session(String user, long expires) {
        String id = Values.id();
        jdbc.update("INSERT INTO sessions(id,user_id,refresh_hash,expires_at,created_at,revoked) VALUES(?,?,?,?,1,FALSE)",
                id, user, Values.id(), expires);
        return id;
    }

    private void code(String user, long expires) {
        jdbc.update("INSERT INTO verification_codes(user_id,code_hash,expires_at,sent_at,attempts) VALUES(?,'hash',?,1,0)",
                user, expires);
    }

    private String reset(String user, long expires, boolean consumed) {
        String hash = Values.id();
        jdbc.update("INSERT INTO password_resets(token_hash,user_id,expires_at,consumed) VALUES(?,?,?,?)",
                hash, user, expires, consumed);
        return hash;
    }

    private String snapshot(long expires) {
        String id = Values.id();
        jdbc.update("INSERT INTO feed_sessions(id,cutoff,expires_at) VALUES(?,1,?)", id, expires);
        return id;
    }

    private AssetRow asset(long created, String state) {
        var asset = new AssetRow();
        asset.setId(Values.id());
        asset.setOwnerId(user());
        asset.setPurpose("WORK_COVER");
        asset.setMediaType("IMAGE");
        asset.setStatus(state);
        asset.setMimeType("image/jpeg");
        asset.setSizeBytes(3);
        asset.setStorageKey("originals/" + asset.getId());
        asset.setPlaybackKey("processed/" + asset.getId() + ".jpg");
        asset.setThumbnailKey("thumbnails/" + asset.getId() + ".jpg");
        asset.setCreatedAt(created);
        assets.insertAsset(asset);
        return asset;
    }

    private AssetRow cleaned(long at) {
        AssetRow asset = asset(Values.now() - 30 * DAY, "FAILED");
        asset.setStorageKey(null);
        asset.setPlaybackKey(null);
        asset.setThumbnailKey(null);
        asset.setCleanedAt(at);
        assets.updateAsset(asset);
        return asset;
    }

    private String upload(AssetRow asset, String state, long expires, Long finished) {
        String id = Values.id();
        jdbc.update("""
                INSERT INTO uploads(id,asset_id,owner_id,state,expires_at,created_at,expected_size,finished_at)
                VALUES(?,?,?,?,?,1,3,?)
                """, id, asset.getId(), asset.getOwnerId(), state, expires, finished);
        return id;
    }

    private WorkRow work(AssetRow asset, String state, boolean cover) {
        var work = new WorkRow();
        work.setId(Values.id());
        work.setOwnerId(asset.getOwnerId());
        work.setKind(cover ? "TEXT" : "IMAGE");
        work.setStatus(state);
        work.setVersion(1);
        work.setTitle("保留作品");
        work.setBody("正文");
        if (cover) work.setCoverAssetId(asset.getId());
        work.setCreatedAt(Values.now());
        work.setUpdatedAt(work.getCreatedAt());
        works.insert(work);
        return work;
    }

    private String request(long expires, long lease, String response) {
        String id = Values.id();
        jdbc.update("""
                INSERT INTO idempotency(id,body_hash,response_json,expires_at,lease_until,lease_token)
                VALUES(?,'hash',?,?,?,'owner')
                """, id, response, expires, lease);
        return id;
    }

    private void files(AssetRow asset) throws IOException {
        for (String key : List.of(asset.getStorageKey(), asset.getPlaybackKey(), asset.getThumbnailKey())) {
            Files.write(storage.output(key), new byte[]{1, 2, 3});
        }
    }

    private void untouched(AssetRow asset) throws IOException {
        assertEquals(asset, assets.asset(asset.getId()));
        assertTrue(Files.exists(storage.path(asset.getStorageKey())));
        assertTrue(Files.exists(storage.path(asset.getPlaybackKey())));
        assertTrue(Files.exists(storage.path(asset.getThumbnailKey())));
    }

    private void reclaimed(AssetRow before) throws IOException {
        AssetRow after = assets.asset(before.getId());
        assertEquals("FAILED", after.getStatus());
        assertEquals("ASSET_EXPIRED", after.getFailureCode());
        assertNotNull(after.getCleanedAt());
        assertNull(after.getStorageKey());
        assertNull(after.getPlaybackKey());
        assertNull(after.getThumbnailKey());
        assertFalse(Files.exists(storage.path(before.getStorageKey())));
        assertFalse(Files.exists(storage.path(before.getPlaybackKey())));
        assertFalse(Files.exists(storage.path(before.getThumbnailKey())));
    }

    private int count(String table) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + table, Integer.class);
    }

    private static void await(CountDownLatch latch) {
        try {
            assertTrue(latch.await(5, TimeUnit.SECONDS), "等待另一个事务超时");
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw new AssertionError(error);
        }
    }
}
