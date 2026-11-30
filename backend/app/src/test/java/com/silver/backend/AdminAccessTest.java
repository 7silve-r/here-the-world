package com.silver.backend;

import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class AdminAccessTest extends AdminTestSupport {
    @Test
    void requiresAdmin() throws Exception {
        mvc.perform(get("/api/v1/admin/me")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/admin/me").header("Authorization", bearer(account("USER"))))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
        var admin = account("ADMIN");
        mvc.perform(get("/api/v1/admin/me").header("Authorization", bearer(admin)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.id").value(admin.getId()))
                .andExpect(jsonPath("$.data.role").value("ADMIN"));
    }

    @Test
    void checksCurrentRole() throws Exception {
        var user = account("USER");
        String token = bearer(user);
        mvc.perform(get("/api/v1/admin/me").header("Authorization", token))
                .andExpect(status().isForbidden());
        jdbc.update("UPDATE users SET role='ADMIN' WHERE id=?", user.getId());
        mvc.perform(get("/api/v1/admin/me").header("Authorization", token))
                .andExpect(status().isOk());
        jdbc.update("UPDATE users SET role='USER' WHERE id=?", user.getId());
        mvc.perform(get("/api/v1/admin/me").header("Authorization", token))
                .andExpect(status().isForbidden());
    }

    @Test
    void publicBadgeData() throws Exception {
        for (String role : new String[]{"USER", "ADMIN"}) {
            var user = account(role);
            mvc.perform(get("/api/v1/users/" + user.getId()))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.role").value(role))
                    .andExpect(jsonPath("$.data.email").doesNotExist())
                    .andExpect(jsonPath("$.data.passwordHash").doesNotExist());
        }
    }

    @Test
    void usesNormalFeatures() throws Exception {
        var admin = account("ADMIN");
        String token = bearer(admin);
        String work = work(admin, true);
        mvc.perform(get("/api/v1/works/" + work))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.author.role").value("ADMIN"));
        mvc.perform(put("/api/v1/works/" + work + "/like").header("Authorization", token))
                .andExpect(status().isOk());
        mvc.perform(patch("/api/v1/me").header("Authorization", token)
                        .contentType("application/json").content(json.write(Map.of("displayName", "管理员也发作品"))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.role").value("ADMIN"));
        mvc.perform(get("/api/v1/me/works").header("Authorization", token)).andExpect(status().isOk());
    }

    @Test
    void keepsDraftPrivate() throws Exception {
        var owner = account("USER");
        var admin = account("ADMIN");
        String draft = work(owner, false);
        mvc.perform(get("/api/v1/works/" + draft).header("Authorization", bearer(admin)))
                .andExpect(status().isNotFound());
    }

    @Test
    void rejectsRoleChanges() throws Exception {
        var user = account("USER");
        mvc.perform(patch("/api/v1/me").header("Authorization", bearer(user))
                        .contentType("application/json").content("{\"role\":\"ADMIN\"}"))
                .andExpect(status().isUnprocessableEntity());
        String email = "new-" + user.getEmail();
        mvc.perform(authPost("register", Map.of("email", email, "password", PASSWORD,
                        "username", "new_" + user.getUsername(), "displayName", "新用户", "role", "ADMIN")))
                .andExpect(status().isUnprocessableEntity());
        assertNull(users.email(email));
        assertEquals("USER", users.user(user.getId()).getRole());
    }

    @Test
    void registrationDefaults() throws Exception {
        var fixture = account("USER");
        String email = "new-" + fixture.getEmail();
        mvc.perform(authPost("register", Map.of("email", email, "password", PASSWORD,
                        "username", "new_" + fixture.getUsername(), "displayName", "新用户")))
                .andExpect(status().isAccepted());
        assertEquals("USER", users.email(email).getRole());
    }
}
