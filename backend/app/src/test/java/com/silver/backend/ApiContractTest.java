package com.silver.backend;

import com.silver.backend.infrastructure.Crypto;
import com.silver.backend.infrastructure.JsonCodec;
import com.silver.backend.common.Values;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.Pattern;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import javax.imageio.ImageIO;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

@AutoConfigureMockMvc
@SuppressWarnings("unchecked")
class ApiContractTest extends BackendTestSupport {
    @Autowired private MockMvc mvc;
    @Autowired private JsonCodec json;
    @Autowired private Crypto crypto;
    @Autowired private JdbcTemplate jdbc;
    private final Map<String, Cookie> cookies = new HashMap<>();
    private final List<Map<String, Object>> responses = new ArrayList<>();
    private String csrf, access;
    private MockHttpServletResponse last;

    @DynamicPropertySource
    static void storage(DynamicPropertyRegistry registry) {
        registry.add("htw.storage-root", () -> "./target/contract-media");
    }

    @Test
    void sameContract() throws Exception {
        String shared = Files.readString(Path.of("../../docs/api/openapi.json"), StandardCharsets.UTF_8);
        String packaged;
        try (var stream = getClass().getResourceAsStream("/openapi.json")) {
            assertNotNull(stream);
            packaged = new String(stream.readAllBytes(), StandardCharsets.UTF_8);
        }
        assertEquals(shared.replace("\r\n", "\n"), packaged.replace("\r\n", "\n"));
    }

    @Test
    void recordsRealResponses() throws Exception {
        String email = "contract-" + Values.id() + "@example.test", password = "Test-password-123";
        csrf = (String) call("GET", "/auth/csrf", null, 200, null).get("csrfToken");
        call("POST", "/auth/register", Values.map("email", email, "password", password,
                "username", "contract_user", "displayName", "契约用户"), 202, null);
        call("POST", "/auth/resend-verification", Map.of("email", email), 202, null);
        String verification = mailBody("VERIFY");
        var matcher = Pattern.compile("[0-9]{6}").matcher(verification);
        assertTrue(matcher.find());
        call("POST", "/auth/verify-email", Map.of("email", email, "code", matcher.group()), 200, null);
        Map<String, Object> session = call("POST", "/auth/login", Map.of("email", email, "password", password), 200, null);
        access = (String) session.get("accessToken");
        String user = (String) ((Map<?, ?>) session.get("user")).get("id");
        session = call("POST", "/auth/refresh", null, 200, null);
        access = (String) session.get("accessToken");
        call("GET", "/me", null, 200, null);
        call("PATCH", "/me", Map.of("displayName", "修改昵称", "bio", "个人简介"), 200, null);
        call("GET", "/me/settings", null, 200, null);
        call("PATCH", "/me/settings", Map.of("theme", "SYSTEM", "motion", "SYSTEM", "autoPlayMedia", false), 200, null);
        call("GET", "/users/" + user, null, 200, null);
        call("GET", "/system/capabilities", null, 200, null);
        call("POST", "/system/visits", null, 200, null);
        call("GET", "/system/activity", null, 200, null);
        call("POST", "/music-links/resolve", Map.of("input", "https://example.test/song?id=123"), 200, null);

        Map<String, Object> input = Values.map("kind", "TEXT", "title", "契约作品", "body", "正文",
                "mediaAssetIds", List.of(), "coverAssetId", null, "musicLinkId", null);
        String work = (String) call("POST", "/works", input, 201, null).get("id");
        call("PUT", "/works/" + work, input, 200, "\"v1\"");
        call("POST", "/works/" + work + "/publish", null, 200, "\"v2\"");
        call("PUT", "/works/" + work + "/content", Map.of("title", "修订标题", "body", "修订正文"), 200, "\"v3\"");
        call("GET", "/works/" + work, null, 200, null);
        call("GET", "/works?q=契约&kind=TEXT", null, 200, null);
        call("GET", "/me/works", null, 200, null);
        call("GET", "/users/" + user + "/works", null, 200, null);
        call("GET", "/feed", null, 200, null);
        call("PUT", "/works/" + work + "/like", null, 200, null);
        call("DELETE", "/works/" + work + "/like", null, 200, null);
        call("PUT", "/works/" + work + "/bookmark", null, 200, null);
        call("GET", "/me/bookmarks", null, 200, null);
        call("DELETE", "/works/" + work + "/bookmark", null, 200, null);
        String comment = (String) call("POST", "/works/" + work + "/comments", Map.of("body", "评论"), 201, null).get("id");
        call("GET", "/works/" + work + "/comments", null, 200, null);
        call("POST", "/comments/" + comment + "/replies", Map.of("body", "回复"), 201, null);
        call("GET", "/comments/" + comment + "/replies", null, 200, null);
        call("DELETE", "/comments/" + comment, null, 200, null);

        var image = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(8, 8, BufferedImage.TYPE_INT_RGB), "png", image);
        byte[] bytes = image.toByteArray();
        Map<String, Object> uploadInput = Map.of("purpose", "WORK_COVER", "fileName", "cover.png",
                "contentType", "image/png", "sizeBytes", bytes.length);
        var upload = call("POST", "/uploads", uploadInput, 201, null);
        String uploadId = (String) upload.get("uploadId"), asset = (String) upload.get("assetId");
        String uploadUrl = ((String) upload.get("uploadUrl"));
        var raw = mvc.perform(request(HttpMethod.PUT, "/api/v1/media/upload")
                .queryParam("ticket", uploadUrl.split("ticket=")[1]).contentType("image/png").content(bytes))
                .andReturn().getResponse();
        assertEquals(200, raw.getStatus());
        assertEquals(0, raw.getContentAsByteArray().length);
        call("POST", "/uploads/" + uploadId + "/complete", Map.of("sizeBytes", bytes.length), 202, null);
        call("GET", "/assets/" + asset, null, 200, null);
        String cancel = (String) call("POST", "/uploads", uploadInput, 201, null).get("uploadId");
        call("DELETE", "/uploads/" + cancel, null, 200, null);
        call("DELETE", "/works/" + work, null, 200, "\"v4\"");
        call("GET", "/works/" + work, null, 404, null);
        call("POST", "/auth/change-password", Map.of("currentPassword", password, "newPassword", "Changed-password-123"), 200, null);
        access = null;
        call("POST", "/auth/login", Map.of("email", email, "password", "Changed-password-123"), 200, null);
        call("POST", "/auth/logout", null, 200, null);
        call("POST", "/auth/forgot-password", Map.of("email", email), 202, null);
        String reset = mailBody("RESET").split("#token=")[1].strip();
        call("POST", "/auth/reset-password", Map.of("token", reset, "newPassword", "Reset-password-123"), 200, null);
        jdbc.update("UPDATE users SET role='ADMIN' WHERE id=?", user);
        session = call("POST", "/auth/login", Map.of("email", email, "password", "Reset-password-123"), 200, null);
        access = (String) session.get("accessToken");
        call("GET", "/admin/me", null, 200, null);
        String target = Values.id();
        jdbc.update("""
                INSERT INTO users(id,email,username,password_hash,display_name,bio,email_verified,
                    theme,motion,auto_play_media,created_at)
                VALUES(?,?,?,'unused-contract-hash','管理测试用户','',TRUE,'SYSTEM','SYSTEM',TRUE,?)
                """, target, target + "@example.test", "ac_" + target.substring(0, 8), Values.now());
        call("GET", "/admin/users", null, 200, null);
        call("PATCH", "/admin/users/" + target + "/status", Map.of("status", "BANNED", "reason", "契约检查"), 200, null);
        call("PATCH", "/admin/users/" + target + "/status", Map.of("status", "ACTIVE", "reason", "检查完成"), 200, null);
        String managed = (String) call("POST", "/works", input, 201, null).get("id");
        call("POST", "/works/" + managed + "/publish", null, 200, "\"v1\"");
        String managedComment = (String) call("POST", "/works/" + managed + "/comments", Map.of("body", "管理测试评论"), 201, null).get("id");
        String report = (String) call("POST", "/reports", Map.of("targetType", "WORK", "targetId", managed, "reason", "契约举报"), 201, null).get("id");
        call("GET", "/me/reports", null, 200, null);
        call("GET", "/me/reports/" + report, null, 200, null);
        call("GET", "/admin/reports", null, 200, null);
        call("PATCH", "/admin/reports/" + report, Map.of("decision", "DISMISS", "reason", "核查无问题"), 200, null);
        var notifications = call("GET", "/notifications", null, 200, null);
        String notification = (String) ((Map<?, ?>) ((List<?>) notifications.get("items")).get(0)).get("id");
        call("GET", "/notifications/unread-count", null, 200, null);
        call("PUT", "/notifications/" + notification + "/read", null, 200, null);
        call("PUT", "/notifications/read-all", null, 200, null);
        call("GET", "/admin/works", null, 200, null);
        call("PUT", "/admin/works/" + managed + "/featured", Map.of("featured", true, "reason", "精选作品"), 200, "\"v2\"");
        call("GET", "/admin/comments", null, 200, null);
        call("POST", "/admin/comments/" + managedComment + "/delete", Map.of("reason", "清理评论"), 200, null);
        call("POST", "/admin/works/" + managed + "/delete", Map.of("reason", "清理作品"), 200, "\"v3\"");
        call("GET", "/admin/audit-logs", null, 200, null);
        call("GET", "/games/gomoku/rooms/current", null, 200, null);
        var game = call("POST", "/games/gomoku/rooms", null, 200, null);
        String gameId=(String)game.get("id"), hostAccess=access;
        call("GET", "/games/gomoku/rooms/"+gameId, null, 200, null);
        call("POST", "/games/gomoku/rooms/"+gameId+"/connection", null, 200, null);
        String otherSession=Values.id();
        jdbc.update("INSERT INTO sessions(id,user_id,refresh_hash,expires_at,created_at,revoked) VALUES(?,?,?,?,?,FALSE)",
                otherSession,target,crypto.digest(otherSession),Values.now()+600000,Values.now());
        access=crypto.jwt(target,otherSession,600);
        call("POST", "/games/gomoku/join", Map.of("code",game.get("inviteCode")), 200, null);
        access=hostAccess;
        call("POST", "/games/gomoku/rooms/"+gameId+"/moves", Map.of("row",7,"column",7,"version",2,"requestId",Values.id()), 200, null);
        call("POST", "/games/gomoku/rooms/"+gameId+"/leave", null, 200, null);
        String quickId=(String)call("POST", "/games/gomoku/quick", null, 200, null).get("id");
        call("POST", "/games/gomoku/rooms/"+quickId+"/leave", null, 200, null);
        Files.writeString(Path.of("target/contract-responses.json"), json.write(responses), StandardCharsets.UTF_8);
    }

    private String mailBody(String purpose) {
        for (String encrypted : jdbc.queryForList("SELECT payload FROM background_tasks WHERE kind='MAIL'", String.class)) {
            var payload = json.readMap(crypto.decrypt(encrypted));
            if (purpose.equals(payload.get("purpose"))) return (String) payload.get("body");
        }
        throw new AssertionError("Missing test mail");
    }

    private Map<String, Object> call(String method, String path, Map<String, ?> body, int status, String etag)
            throws Exception {
        var builder = request(HttpMethod.valueOf(method), "/api/v1" + path)
                .header("Origin", "http://localhost:5173").header("Idempotency-Key", Values.id())
                .header("X-Request-Id", "contract-" + Values.id()).contentType("application/json");
        if (csrf != null) builder.header("X-CSRF-Token", csrf);
        if (access != null && (!path.startsWith("/auth/") || path.equals("/auth/change-password"))) {
            builder.header("Authorization", "Bearer " + access);
        }
        if (etag != null) builder.header("If-Match", etag);
        for (Cookie cookie : cookies.values()) builder.cookie(cookie);
        if (body != null) builder.content(json.write(body));
        last = mvc.perform(builder).andReturn().getResponse();
        assertEquals(status, last.getStatus(), method + " " + path + " " + last.getContentAsString());
        for (String header : last.getHeaders("Set-Cookie")) {
            String[] pair = header.split(";", 2)[0].split("=", 2);
            cookies.put(pair[0], new Cookie(pair[0], pair.length > 1 ? pair[1] : ""));
        }
        var response = json.readMap(last.getContentAsString());
        assertEquals(last.getHeader("X-Request-Id"), response.get("requestId"));
        responses.add(Values.map("method", method, "path", "/api/v1" + path.split("\\?", 2)[0], "status", status,
                "body", response, "etag", last.getHeader("ETag")));
        return response.get("data") instanceof Map<?, ?> data ? (Map<String, Object>) data : Map.of();
    }
}
