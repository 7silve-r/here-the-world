package com.silver.backend;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.silver.backend.business.dto.WorkInput;
import com.silver.backend.business.media.MediaService;
import com.silver.backend.business.persistence.AssetRow;
import com.silver.backend.business.persistence.WorkRow;
import com.silver.backend.business.persistence.mapper.AssetMapper;
import com.silver.backend.business.persistence.mapper.WorkMapper;
import com.silver.backend.business.work.WorkService;
import com.silver.backend.common.Values;
import com.silver.backend.common.Viewer;
import com.silver.backend.infrastructure.Crypto;
import com.silver.backend.infrastructure.JsonCodec;
import com.silver.backend.infrastructure.TaskQueue;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.invocation.InvocationOnMock;
import org.mybatis.spring.SqlSessionTemplate;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class AsyncPublishTest extends BackendTestSupport {
    @Autowired private TaskQueue queue;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private Crypto crypto;
    @Autowired private JsonCodec json;
    @Autowired private PlatformTransactionManager manager;
    @Autowired private SqlSessionTemplate sql;
    @MockitoSpyBean private WorkService service;
    @MockitoSpyBean private WorkMapper works;
    @MockitoSpyBean private TaskQueue.TaskMapper tasks;
    @MockitoSpyBean private MediaService media;
    @MockitoSpyBean private AssetMapper assets;

    private final List<String> users = new ArrayList<>();

    @BeforeEach
    void clearTasks() {
        jdbc.update("DELETE FROM background_tasks");
    }

    @AfterEach
    void cleanFixtures() {
        jdbc.update("DELETE FROM background_tasks");
        for (String user : users) {
            jdbc.update("DELETE FROM works WHERE owner_id=?", user);
            jdbc.update("DELETE FROM assets WHERE owner_id=?", user);
            jdbc.update("DELETE FROM users WHERE id=?", user);
        }
    }

    @Test
    void retriesThenPublishes() {
        Fixture fixture = fixture();
        WorkRow before = works.get(fixture.work());
        var first = new AtomicBoolean(true);
        doAnswer(call -> {
            int result = sql.getMapper(WorkMapper.class).update(call.getArgument(0), call.getArgument(1));
            if (first.getAndSet(false)) throw new DataAccessResourceFailureException("temporary write failure");
            return result;
        }).when(works).update(any(WorkRow.class), anyLong());

        queue.tick();

        assertEquals(before, works.get(fixture.work()));
        pending(fixture, 1);
        verify(service, never()).failPublish(anyMap());
        due(fixture.task());
        queue.tick();

        WorkRow published = works.get(fixture.work());
        assertEquals("PUBLISHED", published.getStatus());
        assertEquals(3L, published.getVersion());
        assertNotNull(published.getPublishedAt());
        assertNull(published.getFailureCode());
        TaskQueue.Task done = tasks.get(fixture.task());
        assertEquals("DONE", done.state);
        assertEquals(1, done.attempts);
        assertEquals("", done.payload);
        assertNull(done.lastError);
        verify(service, times(2)).finishPublish(anyMap());
    }

    @Test
    void failsAfterLimit() {
        Fixture fixture = fixture();
        exhaust(fixture);

        queue.tick();

        failed(fixture, 8);
        WorkRow after = works.get(fixture.work());
        queue.tick();
        assertEquals(after, works.get(fixture.work()));
        verify(service).finishPublish(anyMap());
        verify(service).failPublish(payload(fixture));
        assertThrows(IllegalStateException.class, queue::executionId);
    }

    @Test
    void retriesWorkRecovery() {
        Fixture fixture = fixture();
        WorkRow before = works.get(fixture.work());
        exhaust(fixture);
        doAnswer(call -> {
            sql.getMapper(WorkMapper.class).update(call.getArgument(0), call.getArgument(1));
            throw new DataAccessResourceFailureException("failure update unavailable");
        }).when(works).update(any(WorkRow.class), anyLong());

        long start = Values.now();
        queue.tick();

        assertEquals(before, works.get(fixture.work()));
        pending(fixture, 8);
        assertTrue(tasks.get(fixture.task()).availableAt >= start + 30_000);
        queue.tick();
        verify(service).failPublish(anyMap());
        realUpdate();
        due(fixture.task());
        queue.tick();

        failed(fixture, 8);
        verify(service).finishPublish(anyMap());
        verify(service, times(2)).failPublish(anyMap());
    }

    @Test
    void retriesTaskRecovery() {
        Fixture fixture = fixture();
        WorkRow before = works.get(fixture.work());
        exhaust(fixture);
        doAnswer(call -> {
            int result = finish(call);
            if ("FAILED".equals(call.getArgument(2))) {
                throw new DataAccessResourceFailureException("task finish unavailable");
            }
            return result;
        }).when(tasks).finish(anyString(), anyString(), anyString(), anyLong(),
                nullable(String.class), anyInt(), anyLong());

        try (Events events = new Events()) {
            queue.tick();
            assertTrue(events.list().isEmpty());
            assertEquals(before, works.get(fixture.work()));
            pending(fixture, 8);
            queue.cleanup();
            assertNotNull(tasks.get(fixture.task()));

            realFinish();
            due(fixture.task());
            queue.tick();

            failed(fixture, 8);
            assertEquals(1, events.list().size());
            assertTrue(events.list().get(0).getFormattedMessage().contains("failureCode=PUBLISH_FAILED"));
            assertTrue(events.list().get(0).getFormattedMessage().contains("workId=" + fixture.work()));
        }
        verify(service).finishPublish(anyMap());
    }

    @Test
    void recoversAfterDatabase() {
        Fixture fixture = fixture();
        WorkRow before = works.get(fixture.work());
        recovering(fixture, "PENDING", 8);
        doThrow(new DataAccessResourceFailureException("work recovery unavailable"))
                .when(works).update(any(WorkRow.class), anyLong());
        doThrow(new DataAccessResourceFailureException("task recovery unavailable"))
                .when(tasks).finish(anyString(), anyString(), eq("PENDING"), anyLong(),
                        nullable(String.class), anyInt(), anyLong());

        var error = assertThrows(DataAccessResourceFailureException.class, queue::tick);

        assertEquals("task recovery unavailable", error.getMessage());
        assertEquals("work recovery unavailable", error.getSuppressed()[0].getMessage());
        assertEquals(before, works.get(fixture.work()));
        assertEquals("RUNNING", tasks.get(fixture.task()).state);
        assertEquals(8, tasks.get(fixture.task()).attempts);
        assertThrows(IllegalStateException.class, queue::executionId);
        realUpdate();
        realFinish();
        expire(fixture.task());
        queue.tick();

        failed(fixture, 8);
        verify(service, never()).finishPublish(anyMap());
    }

    @ParameterizedTest
    @CsvSource({"PENDING,8", "RUNNING,8", "PENDING,9", "RUNNING,9"})
    void recoversPersisted(String state, int attempts) {
        Fixture fixture = fixture();
        recovering(fixture, state, attempts);
        doThrow(new AssertionError("Exhausted tasks must only recover"))
                .when(service).finishPublish(anyMap());

        queue.tick();

        failed(fixture, attempts);
        verify(service, never()).finishPublish(anyMap());
        verify(service).failPublish(payload(fixture));
    }

    @ParameterizedTest
    @ValueSource(strings = {"job", "DRAFT", "PUBLISHED", "FAILED", "deleted"})
    void obsoleteRecovery(String change) {
        Fixture fixture = fixture();
        recovering(fixture, "PENDING", 8);
        if ("job".equals(change)) {
            jdbc.update("UPDATE works SET publish_task_id=? WHERE id=?", Values.id(), fixture.work());
        } else if ("deleted".equals(change)) {
            jdbc.update("DELETE FROM works WHERE id=?", fixture.work());
        } else {
            jdbc.update("UPDATE works SET status=? WHERE id=?", change, fixture.work());
        }
        WorkRow before = works.get(fixture.work());

        try (Events events = new Events()) {
            queue.tick();
            assertTrue(events.list().isEmpty());
        }

        assertEquals(before, works.get(fixture.work()));
        failedTask(fixture, 8);
    }

    @Test
    void needsExecution() {
        Fixture fixture = fixture();
        WorkRow before = works.get(fixture.work());

        service.failPublish(payload(fixture));

        assertEquals(before, works.get(fixture.work()));
        assertEquals("PENDING", tasks.get(fixture.task()).state);
        queue.tick();
        assertEquals("PUBLISHED", works.get(fixture.work()).getStatus());
    }

    @Test
    void fencesOldRecovery() {
        Fixture fixture = fixture();
        recovering(fixture, "PENDING", 8);
        WorkRow before = works.get(fixture.work());
        var replacement = new AtomicReference<String>();
        doAnswer(call -> {
            // Commit the replacement independently of the old result transaction.
            var replacementTx = new TransactionTemplate(manager);
            replacementTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
            replacementTx.executeWithoutResult(status -> replacement.set(takeover(fixture.task())));
            return call.callRealMethod();
        }).when(service).failPublish(anyMap());

        queue.tick();

        assertEquals(before, works.get(fixture.work()));
        TaskQueue.Task current = tasks.get(fixture.task());
        assertEquals("RUNNING", current.state);
        assertEquals(replacement.get(), current.leaseToken);
        assertEquals(8, current.attempts);
        assertNull(current.finishedAt);
        doCallRealMethod().when(service).failPublish(anyMap());
        expire(fixture.task());
        queue.tick();

        failed(fixture, 8);
    }

    @Test
    void fencesOldFailure() {
        Fixture fixture = fixture();
        jdbc.update("UPDATE background_tasks SET attempts=7 WHERE id=?", fixture.task());
        WorkRow before = works.get(fixture.work());
        var replacement = new AtomicReference<String>();
        doAnswer(call -> {
            replacement.set(takeover(fixture.task()));
            throw new IllegalStateException("obsolete worker failed");
        }).when(service).finishPublish(anyMap());

        queue.tick();

        assertEquals(before, works.get(fixture.work()));
        TaskQueue.Task current = tasks.get(fixture.task());
        assertEquals("RUNNING", current.state);
        assertEquals(replacement.get(), current.leaseToken);
        assertEquals(7, current.attempts);
        assertNull(current.lastError);
        verify(service, never()).failPublish(anyMap());
        doCallRealMethod().when(service).finishPublish(anyMap());
        expire(fixture.task());
        queue.tick();

        assertEquals("PUBLISHED", works.get(fixture.work()).getStatus());
        assertEquals("DONE", tasks.get(fixture.task()).state);
    }

    @Test
    void rollsBackLostFinish() {
        Fixture fixture = fixture();
        recovering(fixture, "PENDING", 8);
        WorkRow before = works.get(fixture.work());
        doReturn(0).when(tasks).finish(anyString(), anyString(), eq("FAILED"), anyLong(),
                nullable(String.class), anyInt(), anyLong());

        try (Events events = new Events()) {
            queue.tick();
            assertTrue(events.list().isEmpty());
        }

        assertEquals(before, works.get(fixture.work()));
        assertEquals("RUNNING", tasks.get(fixture.task()).state);
        realFinish();
        expire(fixture.task());
        queue.tick();

        failed(fixture, 8);
    }

    @Test
    void keepsCommittedResult() {
        Fixture fixture = fixture();
        jdbc.update("UPDATE background_tasks SET attempts=7 WHERE id=?", fixture.task());
        doAnswer(call -> {
            call.callRealMethod();
            throw new DataAccessResourceFailureException("failure after committed result");
        }).when(service).finishPublish(anyMap());

        queue.tick();

        WorkRow published = works.get(fixture.work());
        assertEquals("PUBLISHED", published.getStatus());
        assertEquals(3L, published.getVersion());
        assertNotNull(published.getPublishedAt());
        assertNull(published.getFailureCode());
        failedTask(fixture, 8);
    }

    @Test
    void editsAfterFailure() {
        Fixture fixture = fixture();
        exhaust(fixture);
        queue.tick();
        failed(fixture, 8);

        service.save(new Viewer(fixture.user(), null), fixture.work(), "\"v3\"",
                new WorkInput("TEXT", "重新保存", "更正后的正文", List.of(), null, null));

        WorkRow draft = works.get(fixture.work());
        assertEquals("DRAFT", draft.getStatus());
        assertEquals(4L, draft.getVersion());
        assertNull(draft.getFailureCode());
        assertNull(draft.getPublishTaskId());
        assertEquals(200, service.publish(new Viewer(fixture.user(), null), fixture.work(), "\"v4\"").status());
        queue.tick();
        assertEquals("PUBLISHED", works.get(fixture.work()).getStatus());
        assertEquals(5L, works.get(fixture.work()).getVersion());
    }

    @Test
    void assetFailureUnblocks() {
        Fixture fixture = fixture();
        String asset = works.get(fixture.work()).getCoverAssetId();
        String assetTask = processingAsset(fixture, asset, 7);
        doThrow(new DataAccessResourceFailureException("asset result unavailable"))
                .when(media).process(anyMap());

        queue.tick();

        assertEquals("FAILED", assets.asset(asset).getStatus());
        assertEquals("MEDIA_PROCESSING_FAILED", assets.asset(asset).getFailureCode());
        assertEquals("FAILED", tasks.get(assetTask).state);
        assertEquals(8, tasks.get(assetTask).attempts);
        assertEquals("PROCESSING", works.get(fixture.work()).getStatus());
        due(fixture.task());
        queue.tick();

        assertEquals("FAILED", works.get(fixture.work()).getStatus());
        assertEquals("MEDIA_PROCESSING_FAILED", works.get(fixture.work()).getFailureCode());
        assertEquals(3L, works.get(fixture.work()).getVersion());
        assertEquals("DONE", tasks.get(fixture.task()).state);
    }

    @Test
    void retriesAssetRecovery() {
        Fixture fixture = fixture();
        String asset = works.get(fixture.work()).getCoverAssetId();
        String assetTask = processingAsset(fixture, asset, 8);
        doAnswer(call -> {
            sql.getMapper(AssetMapper.class).updateAsset(call.getArgument(0));
            throw new DataAccessResourceFailureException("asset failure update unavailable");
        }).when(assets).updateAsset(any(AssetRow.class));

        queue.tick();

        assertEquals("PROCESSING", assets.asset(asset).getStatus());
        assertEquals("PENDING", tasks.get(assetTask).state);
        assertEquals(8, tasks.get(assetTask).attempts);
        due(fixture.task());
        queue.tick();
        assertEquals("PROCESSING", works.get(fixture.work()).getStatus());
        assertEquals(0, tasks.get(fixture.task()).attempts);
        jdbc.update("UPDATE background_tasks SET available_at=? WHERE id=?", Values.now() + 3_600_000, fixture.task());
        doAnswer(call -> {
            sql.getMapper(AssetMapper.class).updateAsset(call.getArgument(0));
            return null;
        }).when(assets).updateAsset(any(AssetRow.class));
        due(assetTask);
        queue.tick();
        due(fixture.task());
        queue.tick();

        assertEquals("FAILED", assets.asset(asset).getStatus());
        assertEquals("FAILED", tasks.get(assetTask).state);
        assertEquals("FAILED", works.get(fixture.work()).getStatus());
        assertEquals("DONE", tasks.get(fixture.task()).state);
        verify(media, never()).process(anyMap());
        verify(media, times(2)).failProcessing(Map.of("assetId", asset));
    }

    @ParameterizedTest
    @ValueSource(strings = {"READY", "FAILED"})
    void keepsAssetResult(String state) {
        Fixture fixture = fixture();
        String asset = works.get(fixture.work()).getCoverAssetId();
        String task = processingAsset(fixture, asset, 8);
        jdbc.update("UPDATE assets SET status=? WHERE id=?", state, asset);
        AssetRow before = assets.asset(asset);

        queue.tick();

        assertEquals(before, assets.asset(asset));
        assertEquals("FAILED", tasks.get(task).state);
        due(fixture.task());
        queue.tick();
        assertEquals("READY".equals(state) ? "PUBLISHED" : "FAILED", works.get(fixture.work()).getStatus());
    }

    private String processingAsset(Fixture fixture, String asset, int attempts) {
        jdbc.update("UPDATE assets SET status='PROCESSING' WHERE id=?", asset);
        jdbc.update("UPDATE background_tasks SET available_at=? WHERE id=?", Values.now() + 3_600_000, fixture.task());
        String task = queue.enqueue("ASSET", Map.of("assetId", asset));
        jdbc.update("UPDATE background_tasks SET attempts=?,last_error='DataAccessResourceFailureException' WHERE id=?",
                attempts, task);
        return task;
    }

    private Fixture fixture() {
        String user = Values.id(), asset = Values.id();
        users.add(user);
        jdbc.update("""
                INSERT INTO users(id,email,username,password_hash,display_name,bio,
                  email_verified,theme,motion,auto_play_media,created_at)
                VALUES(?,?,?,'hash','异步发布作者','',TRUE,'SYSTEM','SYSTEM',TRUE,?)
                """, user, user + "@example.test", "async_" + user.substring(0, 12), Values.now());
        jdbc.update("""
                INSERT INTO assets(id,owner_id,purpose,media_type,status,mime_type,storage_key,
                  thumbnail_key,size_bytes,created_at)
                VALUES(?,?,'WORK_COVER','IMAGE','PROCESSING','image/jpeg',?,?,128,?)
                """, asset, user, "originals/" + asset, "thumbnails/" + asset + ".jpg", Values.now());
        var row = new WorkRow();
        row.setId(Values.id());
        row.setOwnerId(user);
        row.setKind("TEXT");
        row.setStatus("DRAFT");
        row.setVersion(1);
        row.setTitle("异步发布作品");
        row.setBody("已保存的正文");
        row.setCoverAssetId(asset);
        row.setCreatedAt(Values.now());
        row.setUpdatedAt(row.getCreatedAt());
        works.insert(row);
        assertEquals(202, service.publish(new Viewer(user, null), row.getId(), "\"v1\"").status());
        jdbc.update("UPDATE assets SET status='READY' WHERE id=?", asset);
        String task = jdbc.queryForObject("SELECT id FROM background_tasks", String.class);
        return new Fixture(user, row.getId(), task, works.get(row.getId()).getPublishTaskId());
    }

    private void exhaust(Fixture fixture) {
        jdbc.update("UPDATE background_tasks SET attempts=7 WHERE id=?", fixture.task());
        doThrow(new DataAccessResourceFailureException("publication unavailable"))
                .when(service).finishPublish(anyMap());
    }

    private void recovering(Fixture fixture, String state, int attempts) {
        jdbc.update("""
                UPDATE background_tasks SET state=?,attempts=?,last_error='DataAccessResourceFailureException',
                  lease_token=?,lease_until=0,available_at=0 WHERE id=?
                """, state, attempts, Values.id(), fixture.task());
    }

    private String takeover(String task) {
        expire(task);
        String token = Values.id();
        assertEquals(1, tasks.claim(task, token, Values.now() + 600_000, Values.now()));
        return token;
    }

    private void expire(String task) {
        jdbc.update("UPDATE background_tasks SET lease_until=? WHERE id=?", Values.now() - 1, task);
    }

    private void due(String task) {
        jdbc.update("UPDATE background_tasks SET available_at=0 WHERE id=?", task);
    }

    private Map<String, Object> payload(Fixture fixture) {
        return Values.map("work", fixture.work(), "job", fixture.job());
    }

    private void pending(Fixture fixture, int attempts) {
        TaskQueue.Task task = tasks.get(fixture.task());
        assertEquals("PENDING", task.state);
        assertEquals(attempts, task.attempts);
        assertEquals("DataAccessResourceFailureException", task.lastError);
        assertNull(task.finishedAt);
        assertNull(task.leaseToken);
        assertEquals(0L, task.leaseUntil);
        assertEquals(payload(fixture), json.readMap(crypto.decrypt(task.payload)));
    }

    private void failed(Fixture fixture, int attempts) {
        WorkRow work = works.get(fixture.work());
        assertEquals("FAILED", work.getStatus());
        assertEquals("PUBLISH_FAILED", work.getFailureCode());
        assertEquals(3L, work.getVersion());
        assertEquals(fixture.job(), work.getPublishTaskId());
        assertNull(work.getPublishedAt());
        failedTask(fixture, attempts);
    }

    private void failedTask(Fixture fixture, int attempts) {
        TaskQueue.Task task = tasks.get(fixture.task());
        assertEquals("FAILED", task.state);
        assertEquals(attempts, task.attempts);
        assertEquals("DataAccessResourceFailureException", task.lastError);
        assertNotNull(task.finishedAt);
        assertNull(task.leaseToken);
        assertEquals(0L, task.leaseUntil);
        assertEquals(payload(fixture), json.readMap(crypto.decrypt(task.payload)));
    }

    private void realFinish() {
        doAnswer(this::finish).when(tasks).finish(anyString(), anyString(), anyString(), anyLong(),
                nullable(String.class), anyInt(), anyLong());
    }

    private int finish(InvocationOnMock call) {
        return sql.getMapper(TaskQueue.TaskMapper.class).finish(call.getArgument(0), call.getArgument(1),
                call.getArgument(2), call.getArgument(3), call.getArgument(4), call.getArgument(5), call.getArgument(6));
    }

    private void realUpdate() {
        doAnswer(call -> sql.getMapper(WorkMapper.class).update(call.getArgument(0), call.getArgument(1)))
                .when(works).update(any(WorkRow.class), anyLong());
    }

    private record Fixture(String user, String work, String task, String job) {}

    private static class Events implements AutoCloseable {
        private final Logger logger = (Logger) LoggerFactory.getLogger(WorkService.class);
        private final ListAppender<ILoggingEvent> appender = new ListAppender<>();

        Events() {
            appender.start();
            logger.addAppender(appender);
        }

        List<ILoggingEvent> list() {
            return appender.list;
        }

        @Override
        public void close() {
            logger.detachAppender(appender);
            appender.stop();
        }
    }
}
