package com.silver.backend;

import com.silver.backend.common.Values;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;

import static org.junit.jupiter.api.Assertions.*;

class CommentReplyMigrationTest {
    @Test
    void preservesFlatComments() {
        String url = "jdbc:h2:mem:replies_upgrade_" + Values.id()
                + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1";
        var source = new SingleConnectionDataSource(url, "sa", "", true);
        var jdbc = new JdbcTemplate(source);
        try {
            Flyway.configure().dataSource(source).target("3").load().migrate();
            jdbc.update("""
                    INSERT INTO users(id,email,username,password_hash,display_name,bio,email_verified,
                        theme,motion,auto_play_media,created_at)
                    VALUES('user','old@example.test','old_user','hash','旧用户','',TRUE,'SYSTEM','SYSTEM',TRUE,1000)
                    """);
            jdbc.update("""
                    INSERT INTO works(id,owner_id,kind,status,version,title,body,created_at,updated_at,published_at)
                    VALUES('work','user','TEXT','PUBLISHED',1,'旧作品','正文',1000,1000,1000)
                    """);
            jdbc.update("INSERT INTO comments(id,work_id,user_id,body,created_at) VALUES('old','work','user','旧评论',1000)");
            var checksums = jdbc.queryForList("SELECT version,checksum FROM flyway_schema_history WHERE success=TRUE AND version IS NOT NULL ORDER BY installed_rank");
            var flyway = Flyway.configure().dataSource(source).load();
            flyway.migrate();
            assertEquals("10", flyway.info().current().getVersion().getVersion());
            var old = jdbc.queryForMap("SELECT * FROM comments WHERE id='old'");
            assertEquals("旧评论", old.get("body"));
            assertNull(old.get("root_id"));
            assertNull(old.get("reply_to_id"));
            assertEquals(checksums, jdbc.queryForList("SELECT version,checksum FROM flyway_schema_history WHERE success=TRUE AND version IN ('1','2','3') ORDER BY installed_rank"));
        } finally {
            jdbc.execute("SHUTDOWN");
            source.destroy();
        }
    }
}
