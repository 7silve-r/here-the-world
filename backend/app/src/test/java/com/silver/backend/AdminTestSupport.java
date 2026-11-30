package com.silver.backend;

import com.silver.backend.business.auth.AuthService;
import com.silver.backend.business.persistence.UserRow;
import com.silver.backend.business.persistence.mapper.AuthMapper;
import com.silver.backend.common.Values;
import com.silver.backend.infrastructure.Crypto;
import com.silver.backend.infrastructure.JsonCodec;
import jakarta.servlet.http.Cookie;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.List;
import java.util.Map;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@AutoConfigureMockMvc
abstract class AdminTestSupport extends BackendTestSupport {
    protected static final String PASSWORD = "Admin-test-password-123";
    @Autowired protected MockMvc mvc;
    @Autowired protected JdbcTemplate jdbc;
    @Autowired protected Crypto crypto;
    @Autowired protected JsonCodec json;
    @Autowired protected AuthMapper users;
    @Autowired protected AuthService auth;
    @Autowired protected PasswordEncoder passwords;

    protected UserRow account(String role) {
        String id = Values.id();
        String username = "u_" + id.replace("-", "").substring(0, 16);
        jdbc.update("""
                INSERT INTO users(id,email,username,password_hash,display_name,bio,
                    email_verified,theme,motion,auto_play_media,created_at,role)
                VALUES(?,?,?,?,?,'',TRUE,'SYSTEM','SYSTEM',TRUE,?,?)
                """, id, username + "@example.test", username, passwords.encode(PASSWORD),
                "用户" + username, Values.now(), role);
        return users.user(id);
    }

    protected String bearer(UserRow user) {
        String session = Values.id();
        jdbc.update("""
                INSERT INTO sessions(id,user_id,refresh_hash,expires_at,created_at,revoked)
                VALUES(?,?,?,?,?,FALSE)
                """, session, user.getId(), crypto.digest(session), Values.now() + 600_000, Values.now());
        return "Bearer " + crypto.jwt(user.getId(), session, 600);
    }

    protected MockHttpServletRequestBuilder authPost(String path, Object input) {
        String context = crypto.randomToken();
        return post("/api/v1/auth/" + path)
                .header("Origin", "http://localhost:5173")
                .header("X-CSRF-Token", auth.csrf(context).csrfToken())
                .cookie(new Cookie("htw_csrf_context", context))
                .contentType("application/json").content(json.write(input));
    }

    @SuppressWarnings("unchecked")
    protected Map<String, Object> data(String body) {
        return (Map<String, Object>) json.readMap(body).get("data");
    }

    protected String work(UserRow owner, boolean published) throws Exception {
        String token = bearer(owner);
        var input = Values.map("kind", "TEXT", "title", "测试作品", "body", "正文",
                "mediaAssetIds", List.of(), "coverAssetId", null, "musicLinkId", null);
        var response = mvc.perform(post("/api/v1/works")
                        .header("Authorization", token).header("Idempotency-Key", Values.id())
                        .contentType("application/json").content(json.write(input)))
                .andExpect(status().isCreated()).andReturn().getResponse();
        String id = (String) data(response.getContentAsString()).get("id");
        if (published) {
            mvc.perform(post("/api/v1/works/" + id + "/publish")
                            .header("Authorization", token).header("If-Match", "\"v1\""))
                    .andExpect(status().isOk());
        }
        return id;
    }
}
