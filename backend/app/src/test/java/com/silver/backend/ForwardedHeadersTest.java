package com.silver.backend;

import com.silver.backend.business.auth.AuthService;
import com.silver.backend.infrastructure.Crypto;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "server.address=127.0.0.1", "server.forward-headers-strategy=native",
        "server.tomcat.remoteip.internal-proxies=127[.]0[.]0[.]1|::1"})
class ForwardedHeadersTest extends BackendTestSupport {
    @LocalServerPort private int port;
    @Autowired private AuthService auth;
    @Autowired private Crypto crypto;
    @Autowired private JdbcTemplate jdbc;

    @Test
    void limitsByClientAddress() throws Exception {
        String context = crypto.randomToken(), address = "192.0.2.25";
        String id = crypto.keyedDigest("limit", "login-source:" + address);
        var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/v1/auth/login"))
                .header("Content-Type", "application/json")
                .header("Origin", "http://localhost:5173")
                .header("X-Forwarded-For", address)
                .header("Cookie", "htw_csrf_context=" + context)
                .header("X-CSRF-Token", auth.csrf(context).csrfToken())
                .POST(HttpRequest.BodyPublishers.ofString("{\"email\":\"proxy@example.test\",\"password\":\"wrong-password-123\"}"))
                .build();
        var response = HttpClient.newHttpClient().send(request, HttpResponse.BodyHandlers.ofString());
        assertEquals(401, response.statusCode());
        assertEquals(1, jdbc.queryForObject("SELECT hits FROM rate_limits WHERE id=?", Integer.class, id));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM rate_limits WHERE id=?", Integer.class,
                crypto.keyedDigest("limit", "login-source:127.0.0.1")));
    }
}
