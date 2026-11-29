package com.silver.backend;

import com.silver.backend.business.dto.WorkInput;
import com.silver.backend.business.dto.UploadInput;
import com.silver.backend.business.dto.UploadCompleteInput;
import com.silver.backend.business.media.MediaService;
import com.silver.backend.business.persistence.AssetRow;
import com.silver.backend.business.persistence.mapper.AssetMapper;
import com.silver.backend.business.interaction.InteractionService;
import com.silver.backend.business.persistence.WorkRow;
import com.silver.backend.business.persistence.mapper.WorkMapper;
import com.silver.backend.business.work.WorkService;
import com.silver.backend.common.*;
import com.silver.backend.infrastructure.*;
import org.junit.jupiter.api.Test;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import org.springframework.test.util.ReflectionTestUtils;
import java.nio.file.Files;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;

class ResourceConcurrencyIT extends MysqlTestSupport {
    @Test
    void fencesMediaOutput() throws Exception {
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(8, 8, BufferedImage.TYPE_INT_RGB), "png", bytes);
        byte[] png = bytes.toByteArray();
        var viewer = new Viewer(user(), null);
        MediaService media = first.getBean(MediaService.class);
        var upload = media.create(viewer, new UploadInput("WORK_COVER", "image.png", "image/png", (long) png.length));
        media.transfer(upload.uploadUrl().split("ticket=")[1], new ByteArrayInputStream(png));
        media.complete(upload.uploadId(), viewer, new UploadCompleteInput((long) png.length));
        String task = jdbc.queryForObject("SELECT id FROM background_tasks", String.class);
        MediaEngine original = first.getBean(MediaEngine.class), engine = spy(original);
        var output = new AtomicReference<MediaEngine.Output>();
        var produced = new CountDownLatch(1); var release = new CountDownLatch(1);
        doAnswer(call -> {
            var result = (MediaEngine.Output) call.callRealMethod();
            output.set(result); produced.countDown(); await(release); return result;
        }).when(engine).process(anyString(), anyString(), any(MediaEngine.Info.class));
        ReflectionTestUtils.setField(media, "engine", engine);
        var pool = Executors.newSingleThreadExecutor();
        try {
            var old = pool.submit(first.getBean(TaskQueue.class)::tick);
            await(produced);
            jdbc.update("UPDATE background_tasks SET lease_until=0 WHERE id=?", task);
            second.getBean(TaskQueue.class).tick();
            var accepted = second.getBean(AssetMapper.class).asset(upload.assetId());
            assertEquals("READY", accepted.getStatus());
            release.countDown(); old.get(10, TimeUnit.SECONDS);
            assertEquals(accepted, first.getBean(AssetMapper.class).asset(upload.assetId()));
            FileStorage storage = first.getBean(FileStorage.class);
            assertTrue(Files.exists(storage.path(accepted.getThumbnailKey())));
            assertFalse(Files.exists(storage.path(output.get().thumbnail())));
            assertEquals("DONE", leftTask(task).state);
        } finally {
            release.countDown(); pool.shutdownNow(); ReflectionTestUtils.setField(media, "engine", original);
        }
    }

    @Test
    void publishDeleteRace() throws Exception {
        String user = user(), id = work(user, "DRAFT");
        race(() -> publish(first.getBean(WorkService.class), user, id), () -> {
            try { second.getBean(WorkService.class).delete(new Viewer(user, null), id, "\"v1\""); return "OK"; }
            catch (ApiException error) { assertEquals("VERSION_CONFLICT", error.code); return error.code; }
        });
        WorkRow row = first.getBean(WorkMapper.class).get(id);
        if (row != null) { assertEquals("PUBLISHED", row.getStatus()); assertEquals(2, row.getVersion()); }
    }
    @Test
    void uploadCancelRace() throws Exception {
        var out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(8, 8, BufferedImage.TYPE_INT_RGB), "png", out);
        byte[] bytes = out.toByteArray();
        String user = user();
        var viewer = new Viewer(user, null);
        MediaService a = first.getBean(MediaService.class), b = second.getBean(MediaService.class);
        var ticket = a.create(viewer, new UploadInput("WORK_COVER", "cover.png", "image/png", (long) bytes.length));
        a.transfer(ticket.uploadUrl().split("ticket=")[1], new ByteArrayInputStream(bytes));
        race(() -> {
            try { a.complete(ticket.uploadId(), viewer, new UploadCompleteInput((long) bytes.length)); return "OK"; }
            catch (ApiException error) { assertEquals("UPLOAD_EXPIRED", error.code); return error.code; }
        }, () -> {
            try { b.cancel(ticket.uploadId(), viewer); return "OK"; }
            catch (ApiException error) { assertEquals("UPLOAD_ALREADY_COMPLETED", error.code); return error.code; }
        });
        var upload = first.getBean(AssetMapper.class).upload(ticket.uploadId());
        boolean completed = "COMPLETED".equals(upload.getState());
        assertTrue(completed || "CANCELLED".equals(upload.getState()));
        assertEquals(completed ? 1 : 0, jdbc.queryForObject("SELECT COUNT(*) FROM background_tasks", Integer.class));
        assertEquals(completed ? "PROCESSING" : "FAILED", first.getBean(AssetMapper.class).asset(ticket.assetId()).getStatus());
    }

    @Test
    void cleanupWaitsForBind() throws Exception {
        String user = user(), id = work(user, "DRAFT");
        var asset = new AssetRow();
        asset.setId(Values.id()); asset.setOwnerId(user); asset.setPurpose("WORK_COVER");
        asset.setMediaType("IMAGE"); asset.setStatus("READY"); asset.setMimeType("image/jpeg");
        asset.setSizeBytes(1); asset.setCreatedAt(Values.now() - 2L * 86_400_000);
        asset.setStorageKey("originals/" + asset.getId());
        first.getBean(AssetMapper.class).insertAsset(asset);
        FileStorage storage = first.getBean(FileStorage.class);
        Files.write(storage.output(asset.getStorageKey()), new byte[]{1});
        var bound = new CountDownLatch(1); var selected = new CountDownLatch(1); var release = new CountDownLatch(1);
        MediaService cleanup = second.getBean(MediaService.class);
        AssetMapper original = second.getBean(AssetMapper.class), probe = spy(original);
        doAnswer(call -> {
            var rows = original.orphanAssets(call.getArgument(0), call.getArgument(1), call.getArgument(2));
            selected.countDown(); return rows;
        }).when(probe).orphanAssets(anyLong(), anyLong(), anyInt());
        ReflectionTestUtils.setField(cleanup, "mapper", probe);
        var pool = Executors.newFixedThreadPool(2);
        try {
            var writer = pool.submit(() -> first.getBean(TransactionHelper.class)
                    .run(List.of("20:work:" + id, "30:asset:" + asset.getId()), () -> {
                        first.getBean(WorkService.class).save(new Viewer(user, null), id, "\"v1\"",
                                new WorkInput("TEXT", "保留", "正文", List.of(), asset.getId(), null));
                        bound.countDown(); await(release);
                    }));
            await(bound);
            var maintenance = pool.submit(cleanup::cleanup);
            await(selected);
            assertThrows(TimeoutException.class, () -> maintenance.get(150, TimeUnit.MILLISECONDS));
            release.countDown(); writer.get(10, TimeUnit.SECONDS); maintenance.get(10, TimeUnit.SECONDS);
            assertNull(original.asset(asset.getId()).getCleanedAt());
            assertTrue(Files.exists(storage.path(asset.getStorageKey())));
        } finally {
            release.countDown(); pool.shutdownNow(); ReflectionTestUtils.setField(cleanup, "mapper", original);
        }
    }

    @Test
    void savesOneVersion() throws Exception {
        String user = user(), id = work(user, "DRAFT");
        var input = new WorkInput("TEXT", "新标题", "正文", List.of(), null, null);
        var result = race(() -> save(first.getBean(WorkService.class), user, id, input),
                () -> save(second.getBean(WorkService.class), user, id, input));
        assertEquals(1, result.stream().filter("OK"::equals).count());
        assertEquals(1, result.stream().filter("VERSION_CONFLICT"::equals).count());
        assertEquals(2, first.getBean(WorkMapper.class).get(id).getVersion());
    }

    @Test
    void publishesOnce() throws Exception {
        String user = user(), id = work(user, "DRAFT");
        var result = race(() -> publish(first.getBean(WorkService.class), user, id),
                () -> publish(second.getBean(WorkService.class), user, id));
        assertEquals(1, result.stream().filter("OK"::equals).count());
        assertEquals(1, result.stream().filter("VERSION_CONFLICT"::equals).count());
        assertEquals("PUBLISHED", first.getBean(WorkMapper.class).get(id).getStatus());
    }

    @Test
    void keepsUniqueRelations() throws Exception {
        String user = user(), id = work(user, "PUBLISHED");
        var viewer = new Viewer(user, null);
        race(() -> first.getBean(InteractionService.class).like(viewer, id, true),
                () -> second.getBean(InteractionService.class).like(viewer, id, true));
        race(() -> first.getBean(InteractionService.class).bookmark(viewer, id, true),
                () -> second.getBean(InteractionService.class).bookmark(viewer, id, true));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM work_likes", Integer.class));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM bookmarks", Integer.class));
    }

    @Test
    void sharesRateLimit() throws Exception {
        String identity = Values.id();
        var result = race(() -> limit(first.getBean(com.silver.backend.business.system.RequestControl.class), identity),
                () -> limit(second.getBean(com.silver.backend.business.system.RequestControl.class), identity));
        assertEquals(1, result.stream().filter("OK"::equals).count());
        assertEquals(1, result.stream().filter("RATE_LIMITED"::equals).count());
    }

    @Test
    void fencesOldWorker() throws Exception {
        String user = user(), work = work(user, "PROCESSING"), job = Values.id();
        jdbc.update("UPDATE works SET publish_task_id=? WHERE id=?", job, work);
        TaskQueue left = first.getBean(TaskQueue.class), right = second.getBean(TaskQueue.class);
        var started = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var count = new AtomicInteger();
        left.register(handler("TEST_PUBLISH", p -> {
            started.countDown();
            await(release);
            first.getBean(WorkService.class).finishPublish(p);
            count.incrementAndGet();
        }));
        right.register(handler("TEST_PUBLISH", p -> {
            second.getBean(WorkService.class).finishPublish(p);
            count.incrementAndGet();
        }));
        String task = left.enqueue("TEST_PUBLISH", Values.map("work", work, "job", job));
        var pool = Executors.newSingleThreadExecutor();
        try {
            var old = pool.submit(left::tick);
            await(started);
            jdbc.update("UPDATE background_tasks SET lease_until=0 WHERE id=?", task);
            right.tick();
            release.countDown();
            old.get(10, TimeUnit.SECONDS);
            assertEquals(2, count.get());
            WorkRow result = first.getBean(WorkMapper.class).get(work);
            assertEquals("PUBLISHED", result.getStatus());
            assertEquals(2, result.getVersion());
            assertEquals("DONE", leftTask(task).state);
        } finally {
            release.countDown(); pool.shutdownNow();
        }
    }

    private TaskQueue.Task leftTask(String id) { return first.getBean(TaskQueue.TaskMapper.class).get(id); }

    private TaskQueue.Handler handler(String kind, java.util.function.Consumer<Map<String, Object>> action) {
        return new TaskQueue.Handler() {
            public String kind() { return kind; }
            public void execute(Map<String, Object> payload) { action.accept(payload); }
        };
    }

    private String work(String user, String state) {
        var row = new WorkRow();
        row.setId(Values.id()); row.setOwnerId(user); row.setKind("TEXT"); row.setStatus(state);
        row.setVersion(1); row.setTitle("并发作品"); row.setBody("正文");
        row.setCreatedAt(Values.now()); row.setUpdatedAt(Values.now());
        if ("PUBLISHED".equals(state)) row.setPublishedAt(Values.now());
        first.getBean(WorkMapper.class).insert(row);
        return row.getId();
    }

    private String save(WorkService service, String user, String id, WorkInput input) {
        try { service.save(new Viewer(user, null), id, "\"v1\"", input); return "OK"; }
        catch (ApiException error) { return error.code; }
    }

    private String publish(WorkService service, String user, String id) {
        try { service.publish(new Viewer(user, null), id, "\"v1\""); return "OK"; }
        catch (ApiException error) { return error.code; }
    }

    private String limit(com.silver.backend.business.system.RequestControl service, String identity) {
        try { service.limit("mysql", identity, 1, 60); return "OK"; }
        catch (ApiException error) { return error.code; }
    }

    private static void await(CountDownLatch latch) {
        try { assertTrue(latch.await(10, TimeUnit.SECONDS)); }
        catch (InterruptedException error) { Thread.currentThread().interrupt(); throw new AssertionError(error); }
    }
}
