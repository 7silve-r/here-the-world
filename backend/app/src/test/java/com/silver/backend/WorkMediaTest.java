package com.silver.backend;

import com.silver.backend.business.dto.MusicLinkInput;
import com.silver.backend.business.music.MusicService;
import com.silver.backend.business.persistence.AssetRow;
import com.silver.backend.business.persistence.SessionRow;
import com.silver.backend.business.persistence.WorkRow;
import com.silver.backend.business.persistence.mapper.AssetMapper;
import com.silver.backend.business.persistence.mapper.AuthMapper;
import com.silver.backend.business.persistence.mapper.WorkMapper;
import com.silver.backend.common.Values;
import com.silver.backend.common.Viewer;
import com.silver.backend.infrastructure.Crypto;
import com.silver.backend.infrastructure.FileStorage;
import com.silver.backend.infrastructure.JsonCodec;
import com.silver.backend.infrastructure.TaskQueue;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.junit.jupiter.params.provider.Arguments;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.doAnswer;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

@AutoConfigureMockMvc
class WorkMediaTest extends BackendTestSupport {
    private static final Path ROOT = Path.of("target", "work-media-" + Values.id()).toAbsolutePath().normalize();

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("htw.storage-root", ROOT::toString);
    }

    @Autowired private MockMvc mvc;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private AuthMapper users;
    @Autowired private AssetMapper assets;
    @Autowired private MusicService music;
    @Autowired private TaskQueue queue;
    @Autowired private Crypto crypto;
    @Autowired private JsonCodec json;
    @Autowired private SqlSessionTemplate sql;
    @Autowired private FileStorage storage;
    @MockitoSpyBean private WorkMapper works;
    private final List<String> userIds = new ArrayList<>();
    private final Set<String> requestIds = new HashSet<>();

    @BeforeEach
    void clearTasks() {
        jdbc.update("DELETE FROM background_tasks");
    }

    @AfterEach
    void cleanup() throws IOException {
        jdbc.update("DELETE FROM background_tasks");
        for (String request : requestIds) jdbc.update("DELETE FROM idempotency WHERE id=?", request);
        for (String user : userIds) {
            for (String work : jdbc.queryForList("SELECT id FROM works WHERE owner_id=?", String.class, user)) {
                jdbc.update("DELETE FROM work_assets WHERE work_id=?", work);
                jdbc.update("DELETE FROM works WHERE id=?", work);
            }
            jdbc.update("DELETE FROM uploads WHERE owner_id=?", user);
            jdbc.update("DELETE FROM assets WHERE owner_id=?", user);
            jdbc.update("DELETE FROM music_links WHERE owner_id=?", user);
            jdbc.update("DELETE FROM sessions WHERE user_id=?", user);
            jdbc.update("DELETE FROM users WHERE id=?", user);
        }
        clearFiles(false);
    }

    @AfterAll
    static void removeRoot() throws IOException {
        clearFiles(true);
    }

    private static void clearFiles(boolean includeRoot) throws IOException {
        assertEquals(Path.of("target").toAbsolutePath().normalize(), ROOT.getParent());
        if (!Files.exists(ROOT)) return;
        try (var paths = Files.walk(ROOT)) {
            for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) {
                if (includeRoot || !path.equals(ROOT)) Files.deleteIfExists(path);
            }
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"TEXT", "IMAGE", "VIDEO", "AUDIO", "MUSIC_LINK"})
    void publishes(String kind) throws Exception {
        Account owner = account();
        Map<String, Object> input = valid(owner, kind);
        Map<String, Object> draft = data(create(owner, input), 201, 1);
        String id = (String) draft.get("id");
        assertEquals("DRAFT", draft.get("status"));
        assertEquals(kind, draft.get("kind"));
        assertEquals(input.get("mediaAssetIds"), works.assets(id));
        error(read(id, null), 404, "WORK_NOT_FOUND");

        Map<String, Object> published = data(publish(owner, id, 1), 200, 2);
        assertEquals("PUBLISHED", published.get("status"));
        assertNotNull(published.get("publishedAt"));
        assertEquals("PUBLISHED", data(read(id, null), 200, 2).get("status"));
        assertEquals(0, taskCount());
        List<?> shown = (List<?>) published.get("assets");
        assertEquals(((List<?>) input.get("mediaAssetIds")).size(), shown.size());
        if (!shown.isEmpty()) {
            assertTrue(object(shown.get(0)).get("url").toString().contains("/media/public/"));
        }
        if ("MUSIC_LINK".equals(kind)) {
            Map<String, Object> link = object(published.get("musicLink"));
            assertEquals(input.get("musicLinkId"), link.get("id"));
            assertEquals("PARTIAL", link.get("metadataStatus"));
            assertEquals("EXTERNAL", object(link.get("playback")).get("mode"));
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"TEXT", "IMAGE", "VIDEO", "AUDIO", "MUSIC_LINK"})
    void incompleteDraft(String kind) throws Exception {
        Account owner = account();
        Map<String, Object> input = body(kind, List.of(), null, null);
        input.put("body", "");
        String id = (String) data(create(owner, input), 201, 1).get("id");
        error(publish(owner, id, 1), 422, "VALIDATION_FAILED");
        assertEquals("DRAFT", works.get(id).getStatus());
        assertEquals(1, works.get(id).getVersion());
        assertEquals(0, taskCount());
    }

    @ParameterizedTest
    @ValueSource(strings = {"TEXT", "IMAGE", "VIDEO", "AUDIO", "MUSIC_LINK"})
    void mediaCount(String kind) throws Exception {
        Account owner = account();
        int count = "IMAGE".equals(kind) ? 10 : Set.of("VIDEO", "AUDIO").contains(kind) ? 2 : 1;
        String type = Set.of("VIDEO", "AUDIO").contains(kind) ? kind : "IMAGE";
        List<String> refs = new ArrayList<>();
        for (int i = 0; i < count; i++) refs.add(asset(owner, "WORK_MEDIA", type, "READY"));
        error(create(owner, body(kind, refs, null, null)), 422, "VALIDATION_FAILED");
        assertEquals(0, workCount(owner));
    }

    @Test
    void imageLimit() throws Exception {
        Account owner = account();
        List<String> refs = new ArrayList<>();
        for (int i = 0; i < 9; i++) refs.add(asset(owner, "WORK_MEDIA", "IMAGE", "READY"));
        String id = (String) data(create(owner, body("IMAGE", refs, null, null)), 201, 1).get("id");
        assertEquals(refs, works.assets(id));
        assertEquals("PUBLISHED", data(publish(owner, id, 1), 200, 2).get("status"));
    }

    @Test
    void duplicateImage() throws Exception {
        Account owner = account();
        String asset = asset(owner, "WORK_MEDIA", "IMAGE", "READY");
        error(create(owner, body("IMAGE", List.of(asset, asset), null, null)), 422, "VALIDATION_FAILED");
        assertEquals(0, workCount(owner));
    }

    @ParameterizedTest
    @MethodSource("assetCases")
    void assetRules(String kind, String problem) throws Exception {
        Account owner = account();
        String asset = asset("foreign".equals(problem) ? account() : owner, "WORK_MEDIA", kind, "READY");
        String code = "ASSET_TYPE_MISMATCH";
        switch (problem) {
            case "missing" -> { asset = Values.id(); code = "ASSET_OWNERSHIP_INVALID"; }
            case "foreign" -> code = "ASSET_OWNERSHIP_INVALID";
            case "avatar" -> jdbc.update("UPDATE assets SET purpose='AVATAR' WHERE id=?", asset);
            case "cover" -> jdbc.update("UPDATE assets SET purpose='WORK_COVER' WHERE id=?", asset);
            case "type" -> jdbc.update("UPDATE assets SET media_type=? WHERE id=?", "IMAGE".equals(kind) ? "VIDEO" : "IMAGE", asset);
            case "cleaned" -> { jdbc.update("UPDATE assets SET cleaned_at=? WHERE id=?", Values.now(), asset); code = "ASSET_NOT_READY"; }
            case "storage" -> { jdbc.update("UPDATE assets SET storage_key=NULL WHERE id=?", asset); code = "ASSET_NOT_READY"; }
            default -> throw new IllegalArgumentException(problem);
        }
        error(create(owner, body(kind, List.of(asset), null, null)), 422, code);
        assertEquals(0, workCount(owner));
    }

    static Stream<Arguments> assetCases() {
        return Stream.of("IMAGE", "VIDEO", "AUDIO").flatMap(kind ->
                Stream.of("missing", "foreign", "avatar", "cover", "type", "cleaned", "storage")
                        .map(problem -> Arguments.of(kind, problem)));
    }

    @ParameterizedTest
    @ValueSource(strings = {"missing", "foreign", "avatar", "media", "type", "cleaned", "storage"})
    void coverRules(String problem) throws Exception {
        Account owner = account();
        Map<String, Object> input = valid(owner, "AUDIO");
        String cover = asset("foreign".equals(problem) ? account() : owner, "WORK_COVER", "IMAGE", "READY");
        String code = "ASSET_TYPE_MISMATCH";
        switch (problem) {
            case "missing" -> { cover = Values.id(); code = "ASSET_OWNERSHIP_INVALID"; }
            case "foreign" -> code = "ASSET_OWNERSHIP_INVALID";
            case "avatar" -> jdbc.update("UPDATE assets SET purpose='AVATAR' WHERE id=?", cover);
            case "media" -> jdbc.update("UPDATE assets SET purpose='WORK_MEDIA' WHERE id=?", cover);
            case "type" -> jdbc.update("UPDATE assets SET media_type='VIDEO' WHERE id=?", cover);
            case "cleaned" -> { jdbc.update("UPDATE assets SET cleaned_at=? WHERE id=?", Values.now(), cover); code = "ASSET_NOT_READY"; }
            case "storage" -> { jdbc.update("UPDATE assets SET storage_key=NULL WHERE id=?", cover); code = "ASSET_NOT_READY"; }
            default -> throw new IllegalArgumentException(problem);
        }
        input.put("coverAssetId", cover);
        error(create(owner, input), 422, code);
        assertEquals(0, workCount(owner));
    }

    @ParameterizedTest
    @ValueSource(strings = {"CREATED", "UPLOADED", "PROCESSING", "READY", "FAILED"})
    void assetStates(String state) throws Exception {
        Account owner = account();
        String asset = asset(owner, "WORK_MEDIA", "IMAGE", state);
        String id = (String) data(create(owner, body("IMAGE", List.of(asset), null, null)), 201, 1).get("id");
        if ("READY".equals(state)) {
            assertEquals("PUBLISHED", data(publish(owner, id, 1), 200, 2).get("status"));
        } else if ("PROCESSING".equals(state)) {
            assertEquals("PROCESSING", data(publish(owner, id, 1), 202, 2).get("status"));
            assertEquals(1, taskCount());
            error(read(id, null), 404, "WORK_NOT_FOUND");
        } else {
            error(publish(owner, id, 1), 422, "ASSET_NOT_READY");
            assertEquals("DRAFT", works.get(id).getStatus());
            assertEquals(1, works.get(id).getVersion());
            assertEquals(0, taskCount());
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"foreign", "missing"})
    void musicOwner(String problem) throws Exception {
        Account owner = account();
        String link = "missing".equals(problem) ? Values.id() : link(account());
        error(create(owner, body("MUSIC_LINK", List.of(), null, link)), 422, "ASSET_OWNERSHIP_INVALID");
        assertEquals(0, workCount(owner));
    }

    @ParameterizedTest
    @ValueSource(strings = {"TEXT", "IMAGE", "VIDEO", "AUDIO"})
    void unexpectedMusic(String kind) throws Exception {
        Account owner = account();
        Map<String, Object> input = valid(owner, kind);
        input.put("musicLinkId", link(owner));
        error(create(owner, input), 422, "VALIDATION_FAILED");
        assertEquals(0, workCount(owner));
    }

    @ParameterizedTest
    @ValueSource(strings = {"TEXT", "IMAGE", "VIDEO", "AUDIO", "MUSIC_LINK"})
    void fixedKind(String kind) throws Exception {
        Account owner = account();
        String id = (String) data(create(owner, valid(owner, kind)), 201, 1).get("id");
        WorkRow before = works.get(id);
        List<String> refs = works.assets(id);
        String changed = "TEXT".equals(kind) ? "IMAGE" : "TEXT";
        error(save(owner, id, 1, valid(owner, changed)), 409, "WORK_KIND_IMMUTABLE");
        assertEquals(before, works.get(id));
        assertEquals(refs, works.assets(id));
    }

    @ParameterizedTest
    @ValueSource(strings = {"TEXT", "IMAGE", "VIDEO", "AUDIO", "MUSIC_LINK"})
    void savesKinds(String kind) throws Exception {
        Account owner = account();
        String id = (String) data(create(owner, valid(owner, kind)), 201, 1).get("id");
        Map<String, Object> replacement = valid(owner, kind);
        String cover = asset(owner, "WORK_COVER", "IMAGE", "READY");
        replacement.put("coverAssetId", cover);
        replacement.put("title", "替换后的标题");
        replacement.put("body", "替换后的正文");
        Map<String, Object> result = data(save(owner, id, 1, replacement), 200, 2);
        assertEquals("DRAFT", result.get("status"));
        assertEquals("替换后的标题", result.get("title"));
        assertEquals(replacement.get("mediaAssetIds"), works.assets(id));
        assertEquals(replacement.get("musicLinkId"), works.get(id).getMusicLinkId());
        assertEquals(cover, works.get(id).getCoverAssetId());
    }

    @ParameterizedTest
    @ValueSource(strings = {"IMAGE", "VIDEO", "AUDIO", "MUSIC_LINK"})
    void foreignSave(String kind) throws Exception {
        Account owner = account();
        String id = (String) data(create(owner, valid(owner, kind)), 201, 1).get("id");
        WorkRow before = works.get(id);
        List<String> refs = works.assets(id);
        error(save(owner, id, 1, valid(account(), kind)), 422, "ASSET_OWNERSHIP_INVALID");
        assertEquals(before, works.get(id));
        assertEquals(refs, works.assets(id));
    }

    @Test
    void replacesOrder() throws Exception {
        Account owner = account();
        Map<String, Object> input = valid(owner, "IMAGE");
        String cover = asset(owner, "WORK_COVER", "IMAGE", "READY");
        input.put("coverAssetId", cover);
        String id = (String) data(create(owner, input), 201, 1).get("id");
        List<String> old = works.assets(id);
        List<String> replacement = List.of(old.get(1), asset(owner, "WORK_MEDIA", "IMAGE", "READY"));
        String newCover = asset(owner, "WORK_COVER", "IMAGE", "READY");
        input.put("mediaAssetIds", replacement);
        input.put("coverAssetId", newCover);
        Map<String, Object> saved = data(save(owner, id, 1, input), 200, 2);
        assertEquals(replacement, works.assets(id));
        assertEquals(List.of(0, 1), jdbc.queryForList(
                "SELECT position FROM work_assets WHERE work_id=? ORDER BY position", Integer.class, id));
        assertEquals(newCover, works.get(id).getCoverAssetId());
        assertEquals(replacement, ((List<?>) saved.get("assets")).stream().map(a -> object(a).get("id")).toList());
        assertNotNull(assets.asset(old.get(0)));
        assertNotNull(assets.asset(cover));
        error(save(owner, id, 1, input), 412, "VERSION_CONFLICT");
        assertEquals(replacement, works.assets(id));
    }

    @Test
    void clearsReferences() throws Exception {
        Account owner = account();
        String music = link(owner);
        String cover = asset(owner, "WORK_COVER", "IMAGE", "READY");
        String id = (String) data(create(owner, body("MUSIC_LINK", List.of(), cover, music)), 201, 1).get("id");
        Map<String, Object> saved = data(save(owner, id, 1, body("MUSIC_LINK", List.of(), null, null)), 200, 2);
        assertNull(works.get(id).getMusicLinkId());
        assertNull(works.get(id).getCoverAssetId());
        assertNull(saved.get("musicLink"));
        assertNull(saved.get("coverAsset"));
        assertNotNull(assets.asset(cover));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM music_links WHERE id=?", Integer.class, music));
        error(publish(owner, id, 2), 422, "VALIDATION_FAILED");
    }

    @Test
    void replacesMusic() throws Exception {
        Account owner = account();
        String first = link(owner);
        String id = (String) data(create(owner, body("MUSIC_LINK", List.of(), null, first)), 201, 1).get("id");
        String second = link(owner);
        Map<String, Object> saved = data(save(owner, id, 1, body("MUSIC_LINK", List.of(), null, second)), 200, 2);
        assertEquals(second, works.get(id).getMusicLinkId());
        assertEquals(second, object(saved.get("musicLink")).get("id"));
        assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM music_links WHERE owner_id=?", Integer.class, owner.user()));
    }

    @ParameterizedTest
    @ValueSource(strings = {"update", "bind"})
    void saveRollback(String failure) throws Exception {
        Account owner = account();
        String id = (String) data(create(owner, valid(owner, "IMAGE")), 201, 1).get("id");
        WorkRow before = works.get(id);
        List<String> old = works.assets(id);
        WorkMapper actual = sql.getMapper(WorkMapper.class);
        if ("update".equals(failure)) {
            doAnswer(call -> {
                actual.update(call.getArgument(0), call.getArgument(1));
                throw new DataAccessResourceFailureException("update failed");
            }).when(works).update(any(WorkRow.class), anyLong());
        } else {
            doAnswer(call -> {
                actual.bind(call.getArgument(0), call.getArgument(1), call.getArgument(2));
                throw new DataAccessResourceFailureException("bind failed");
            }).when(works).bind(eq(id), anyString(), anyInt());
        }
        Map<String, Object> replacement = valid(owner, "IMAGE");
        replacement.put("coverAssetId", asset(owner, "WORK_COVER", "IMAGE", "READY"));
        replacement.put("title", "替换标题");
        error(save(owner, id, 1, replacement), 503, "SERVICE_UNAVAILABLE");
        assertEquals(before, works.get(id));
        assertEquals(old, works.assets(id));
    }

    @Test
    void createRollback() throws Exception {
        Account owner = account();
        WorkMapper actual = sql.getMapper(WorkMapper.class);
        doAnswer(call -> {
            actual.bind(call.getArgument(0), call.getArgument(1), call.getArgument(2));
            throw new DataAccessResourceFailureException("bind failed");
        }).when(works).bind(anyString(), anyString(), anyInt());
        error(create(owner, valid(owner, "IMAGE")), 503, "SERVICE_UNAVAILABLE");
        assertEquals(0, workCount(owner));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM work_assets", Integer.class));
        for (String request : requestIds) {
            assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM idempotency WHERE id=?", Integer.class, request));
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"TEXT", "IMAGE", "VIDEO", "AUDIO", "MUSIC_LINK"})
    void customCover(String kind) throws Exception {
        Account owner = account();
        Map<String, Object> input = valid(owner, kind);
        String cover = asset(owner, "WORK_COVER", "IMAGE", "READY");
        input.put("coverAssetId", cover);
        Map<String, Object> draft = data(create(owner, input), 201, 1);
        String id = (String) draft.get("id");
        assertTrue(object(draft.get("cover")).get("url").toString().contains("/media/private/"));
        Map<String, Object> published = data(publish(owner, id, 1), 200, 2);
        assertEquals(cover, object(published.get("coverAsset")).get("id"));
        assertTrue(object(published.get("cover")).get("url").toString().contains("/media/public/"));
        assertTrue(works.assets(id).stream().noneMatch(cover::equals));
    }

    @Test
    void musicJourney() throws Exception {
        Account owner = account();
        Map<String, Object> link = envelope(perform(auth(post("/api/v1/music-links/resolve"), owner)
                .contentType(MediaType.APPLICATION_JSON).content(json.write(Map.of(
                        "input", "分享：https://music.163.com/#/song?id=123")))), 200);
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        assertTrue(ImageIO.write(new BufferedImage(16, 12, BufferedImage.TYPE_INT_RGB), "png", bytes));
        byte[] png = bytes.toByteArray();
        Map<String, Object> ticket = envelope(createAt(owner, "/uploads", Values.map(
                "purpose", "WORK_COVER", "fileName", "cover.png", "contentType", "image/png", "sizeBytes", png.length)), 201);
        String uploadId = (String) ticket.get("uploadId");
        String assetId = (String) ticket.get("assetId");
        String token = URLDecoder.decode(URI.create((String) ticket.get("uploadUrl")).getRawQuery().substring(7),
                StandardCharsets.UTF_8);
        assertEquals(200, perform(put("/api/v1/media/upload").param("ticket", token).content(png)).getStatus());
        assertEquals("PROCESSING", envelope(perform(auth(post("/api/v1/uploads/" + uploadId + "/complete"), owner)
                .contentType(MediaType.APPLICATION_JSON).content(json.write(Map.of("sizeBytes", png.length)))), 202).get("status"));
        String id = (String) data(create(owner, body("MUSIC_LINK", List.of(), assetId, (String) link.get("id"))), 201, 1).get("id");
        assertEquals("PROCESSING", data(publish(owner, id, 1), 202, 2).get("status"));
        error(read(id, null), 404, "WORK_NOT_FOUND");
        for (int i = 0; i < 4 && !"PUBLISHED".equals(works.get(id).getStatus()); i++) {
            if ("READY".equals(assets.asset(assetId).getStatus())) {
                jdbc.update("UPDATE background_tasks SET available_at=0 WHERE kind='PUBLISH' AND state='PENDING'");
            }
            queue.tick();
        }
        Map<String, Object> shown = data(read(id, null), 200, 3);
        assertEquals("PUBLISHED", shown.get("status"));
        assertEquals("PARTIAL", object(shown.get("musicLink")).get("metadataStatus"));
        assertEquals("READY", assets.asset(assetId).getStatus());
        assertEquals("COMPLETED", assets.upload(uploadId).getState());
        assertEquals(List.of("ASSET", "PUBLISH"), jdbc.queryForList("SELECT kind FROM background_tasks ORDER BY kind", String.class));
        assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM background_tasks WHERE state='DONE'", Integer.class));
        assertTrue(Files.exists(storage.path(assets.asset(assetId).getThumbnailKey())));
        String publicPath = URI.create(object(shown.get("cover")).get("url").toString()).getPath();
        MockHttpServletResponse cover = perform(get(publicPath));
        assertEquals(200, cover.getStatus());
        assertEquals("image/jpeg", cover.getContentType());
        assertTrue(cover.getContentAsByteArray().length > 0);
    }

    private Map<String, Object> valid(Account owner, String kind) {
        List<String> refs = new ArrayList<>();
        if ("IMAGE".equals(kind)) {
            refs.add(asset(owner, "WORK_MEDIA", "IMAGE", "READY"));
            refs.add(asset(owner, "WORK_MEDIA", "IMAGE", "READY"));
        } else if (Set.of("VIDEO", "AUDIO").contains(kind)) {
            refs.add(asset(owner, "WORK_MEDIA", kind, "READY"));
        }
        return body(kind, refs, null, "MUSIC_LINK".equals(kind) ? link(owner) : null);
    }

    private Map<String, Object> body(String kind, List<String> refs, String cover, String music) {
        return Values.map("kind", kind, "title", "媒体作品", "body", "作品正文",
                "mediaAssetIds", refs, "coverAssetId", cover, "musicLinkId", music);
    }

    private String asset(Account owner, String purpose, String type, String state) {
        AssetRow a = new AssetRow();
        a.setId(Values.id());
        a.setOwnerId(owner.user());
        a.setPurpose(purpose);
        a.setMediaType(type);
        a.setStatus(state);
        a.setMimeType("IMAGE".equals(type) ? "image/png" : "VIDEO".equals(type) ? "video/mp4" : "audio/mpeg");
        a.setStorageKey("originals/" + a.getId());
        if ("IMAGE".equals(type) || "VIDEO".equals(type)) {
            a.setWidth(32);
            a.setHeight(24);
            a.setThumbnailKey("thumbnails/" + a.getId() + ".jpg");
        }
        if (!"IMAGE".equals(type)) {
            a.setDurationMs(1000L);
            a.setPlaybackKey("processed/" + a.getId() + ("VIDEO".equals(type) ? ".mp4" : ".mp3"));
        }
        a.setSizeBytes(100);
        a.setCreatedAt(Values.now());
        assets.insertAsset(a);
        return a.getId();
    }

    private String link(Account owner) {
        return music.resolve(new Viewer(owner.user(), owner.session()),
                new MusicLinkInput("https://example.test/song?id=" + Values.id())).id();
    }

    private Account account() {
        String user = Values.id();
        jdbc.update("""
                INSERT INTO users(id,email,username,password_hash,display_name,bio,email_verified,theme,motion,auto_play_media,created_at)
                VALUES(?,?,?,'private-password-hash','媒体作者','',TRUE,'SYSTEM','SYSTEM',TRUE,?)
                """, user, user + "@example.test", "wm_" + user.replace("-", "").substring(0, 12), Values.now());
        userIds.add(user);
        SessionRow session = new SessionRow();
        session.setId(Values.id());
        session.setUserId(user);
        session.setRefreshHash(crypto.digest(crypto.randomToken()));
        session.setCreatedAt(Values.now());
        session.setExpiresAt(Values.now() + 86_400_000);
        users.insertSession(session);
        return new Account(user, session.getId(), crypto.jwt(user, session.getId(), 900));
    }

    private MockHttpServletResponse create(Account owner, Map<String, Object> input) throws Exception {
        return createAt(owner, "/works", input);
    }

    private MockHttpServletResponse createAt(Account owner, String route, Map<String, Object> input) throws Exception {
        String key = Values.id();
        requestIds.add(crypto.digest(owner.user() + "\nPOST\n" + route + "\n" + key));
        return perform(auth(post("/api/v1" + route), owner).header("Idempotency-Key", key)
                .contentType(MediaType.APPLICATION_JSON).content(json.write(input)));
    }

    private MockHttpServletResponse save(Account owner, String id, long version, Map<String, Object> input) throws Exception {
        return perform(auth(put("/api/v1/works/" + id), owner).header(HttpHeaders.IF_MATCH, "\"v" + version + "\"")
                .contentType(MediaType.APPLICATION_JSON).content(json.write(input)));
    }

    private MockHttpServletResponse publish(Account owner, String id, long version) throws Exception {
        return perform(auth(post("/api/v1/works/" + id + "/publish"), owner)
                .header(HttpHeaders.IF_MATCH, "\"v" + version + "\""));
    }

    private MockHttpServletResponse read(String id, Account owner) throws Exception {
        var request = get("/api/v1/works/" + id);
        return perform(owner == null ? request : auth(request, owner));
    }

    private MockHttpServletRequestBuilder auth(MockHttpServletRequestBuilder request, Account owner) {
        return request.header(HttpHeaders.AUTHORIZATION, "Bearer " + owner.access());
    }

    private MockHttpServletResponse perform(MockHttpServletRequestBuilder request) throws Exception {
        return mvc.perform(request.header("X-Request-ID", "work-media-" + Values.id())).andReturn().getResponse();
    }

    private Map<String, Object> data(MockHttpServletResponse response, int status, long version) throws Exception {
        Map<String, Object> result = envelope(response, status);
        assertEquals("\"v" + version + "\"", response.getHeader(HttpHeaders.ETAG));
        assertEquals(version, ((Number) result.get("version")).longValue());
        return result;
    }

    private Map<String, Object> envelope(MockHttpServletResponse response, int status) throws Exception {
        assertEquals(status, response.getStatus(), response.getContentAsString());
        Map<String, Object> body = json.readMap(response.getContentAsString());
        assertEquals(response.getHeader("X-Request-ID"), body.get("requestId"));
        return object(body.get("data"));
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> object(Object value) {
        assertInstanceOf(Map.class, value);
        return (Map<String, Object>) value;
    }

    private void error(MockHttpServletResponse response, int status, String code) throws Exception {
        assertEquals(status, response.getStatus(), response.getContentAsString());
        Map<String, Object> body = json.readMap(response.getContentAsString());
        assertEquals(code, body.get("code"));
        assertFalse(body.containsKey("data"));
        assertNull(response.getHeader(HttpHeaders.ETAG));
    }

    private int workCount(Account owner) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM works WHERE owner_id=?", Integer.class, owner.user());
    }

    private int taskCount() {
        return jdbc.queryForObject("SELECT COUNT(*) FROM background_tasks", Integer.class);
    }

    private record Account(String user, String session, String access) {}
}
