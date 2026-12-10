package com.silver.backend;

import com.silver.backend.common.Values;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import static org.junit.jupiter.api.Assertions.*;

class AdminMigrationTest {
    @Test
    void upgradesExistingDatabase() {
        String url = "jdbc:h2:mem:admin_upgrade_" + Values.id()
                + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1";
        var jdbc = new JdbcTemplate(new DriverManagerDataSource(url, "sa", ""));
        try {
            Flyway.configure().dataSource(url, "sa", "").target("1").load().migrate();
            jdbc.update("""
                    INSERT INTO users(id,email,username,password_hash,display_name,bio,email_verified,
                        theme,motion,auto_play_media,created_at)
                    VALUES('old-user','old@example.test','old_user','existing-password-hash','旧用户','旧介绍',
                        TRUE,'SYSTEM','SYSTEM',TRUE,1000)
                    """);
            jdbc.update("""
                    INSERT INTO sessions(id,user_id,refresh_hash,expires_at,created_at,revoked)
                    VALUES('old-session','old-user','existing-refresh-hash',9999999999999,1000,FALSE)
                    """);
            Integer checksum = jdbc.queryForObject(
                    "SELECT checksum FROM flyway_schema_history WHERE version='1'", Integer.class);
            var flyway = Flyway.configure().dataSource(url, "sa", "").load();
            flyway.migrate();
            assertEquals("10", flyway.info().current().getVersion().getVersion());
            assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM gomoku_rooms", Integer.class));
            assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM gomoku_moves", Integer.class));
            var user = jdbc.queryForMap("SELECT * FROM users WHERE id='old-user'");
            assertEquals("USER", user.get("role"));
            assertEquals("ACTIVE", user.get("status"));
            assertEquals("existing-password-hash", user.get("password_hash"));
            assertEquals("旧介绍", user.get("bio"));
            assertEquals(checksum, jdbc.queryForObject(
                    "SELECT checksum FROM flyway_schema_history WHERE version='1'", Integer.class));
            assertEquals(false, jdbc.queryForObject(
                    "SELECT revoked FROM sessions WHERE id='old-session'", Boolean.class));
            assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM admin_audit_logs", Integer.class));
        } finally {
            jdbc.execute("SHUTDOWN");
        }
    }
}
