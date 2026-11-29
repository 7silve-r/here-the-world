package com.silver.backend;

import com.silver.backend.business.auth.AuthService;
import com.silver.backend.business.dto.*;
import com.silver.backend.common.ApiException;
import com.silver.backend.common.Values;
import com.silver.backend.infrastructure.Crypto;
import org.junit.jupiter.api.Test;
import java.util.List;
import java.util.concurrent.Callable;
import static org.junit.jupiter.api.Assertions.*;

class AuthConcurrencyIT extends MysqlTestSupport {
    @Test
    void sameEmail() throws Exception {
        String email = Values.id() + "@example.test";
        var input = new RegisterInput(email, "Test-password-123", "race_user", "并发用户");
        var result = race(() -> outcome(() -> first.getBean(AuthService.class).register(input)),
                () -> outcome(() -> second.getBean(AuthService.class).register(input)));
        assertEquals(1, result.stream().filter("OK"::equals).count());
        assertEquals(1, result.stream().filter("EMAIL_TAKEN"::equals).count());
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM users", Integer.class));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM verification_codes", Integer.class));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM background_tasks", Integer.class));
    }

    @Test
    void countsWrongCodes() throws Exception {
        String user = user();
        jdbc.update("UPDATE users SET email_verified=FALSE WHERE id=?", user);
        String hash = first.getBean(Crypto.class).keyedDigest("verification", user + ":123456");
        jdbc.update("INSERT INTO verification_codes VALUES(?,?,?, ?,0)", user, hash, Values.now() + 600_000, Values.now());
        var input = new VerifyEmailInput(user + "@example.test", "000000");
        assertEquals(List.of("VERIFICATION_CODE_INVALID", "VERIFICATION_CODE_INVALID"),
                race(() -> outcome(() -> first.getBean(AuthService.class).verify(input)),
                        () -> outcome(() -> second.getBean(AuthService.class).verify(input))));
        assertEquals(2, jdbc.queryForObject("SELECT attempts FROM verification_codes WHERE user_id=?", Integer.class, user));
    }

    @Test
    void rotatesOnce() throws Exception {
        String user = user(), token = Values.id();
        jdbc.update("INSERT INTO sessions VALUES(?,?,?,?,?,FALSE)", Values.id(), user,
                first.getBean(Crypto.class).digest(token), Values.now() + 600_000, Values.now());
        var result = race(() -> outcome(() -> first.getBean(AuthService.class).refresh(token)),
                () -> outcome(() -> second.getBean(AuthService.class).refresh(token)));
        assertEquals(1, result.stream().filter("OK"::equals).count());
        assertEquals(1, result.stream().filter("REFRESH_INVALID"::equals).count());
    }

    @Test
    void consumesResetOnce() throws Exception {
        String user = user(), token = Values.id();
        jdbc.update("INSERT INTO password_resets VALUES(?,?,?,FALSE)", first.getBean(Crypto.class).digest(token),
                user, Values.now() + 600_000);
        jdbc.update("INSERT INTO sessions VALUES(?,?,?,?,?,FALSE)", Values.id(), user, Values.id(),
                Values.now() + 600_000, Values.now());
        var input = new ResetPasswordInput(token, "New-password-123");
        var result = race(() -> outcome(() -> first.getBean(AuthService.class).reset(input)),
                () -> outcome(() -> second.getBean(AuthService.class).reset(input)));
        assertEquals(1, result.stream().filter("OK"::equals).count());
        assertEquals(1, result.stream().filter("RESET_TOKEN_INVALID"::equals).count());
        assertTrue(jdbc.queryForObject("SELECT consumed FROM password_resets", Boolean.class));
        assertTrue(jdbc.queryForObject("SELECT revoked FROM sessions", Boolean.class));
    }

    private String outcome(Callable<?> action) throws Exception {
        try { action.call(); return "OK"; }
        catch (ApiException error) { return error.code; }
    }
}
