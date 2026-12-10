package com.silver.backend;

import com.silver.backend.common.Values;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;

import static org.junit.jupiter.api.Assertions.*;

class FeaturedMigrationTest {
    @Test
    void upgradesV9WithoutChangingExistingWorkOrMigrationHistory() {
        String url = "jdbc:h2:mem:featured_" + Values.id() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1";
        var source = new SingleConnectionDataSource(url, "sa", "", true);
        var jdbc = new JdbcTemplate(source);
        try {
            Flyway.configure().dataSource(source).target("9").load().migrate();
            jdbc.update("""
                    INSERT INTO users(id,email,username,password_hash,display_name,bio,email_verified,
                        theme,motion,auto_play_media,created_at)
                    VALUES('owner','old@example.test','old_owner','hash','作者','',TRUE,'SYSTEM','SYSTEM',TRUE,1000)
                    """);
            jdbc.update("""
                    INSERT INTO works(id,owner_id,kind,status,version,title,body,created_at,updated_at,published_at)
                    VALUES('series','owner','TEXT','PUBLISHED',7,'朝花夕拾','## 旧正文',1000,2000,3000)
                    """);
            var history = jdbc.queryForList("SELECT version,checksum FROM flyway_schema_history WHERE version IS NOT NULL ORDER BY installed_rank");
            Flyway.configure().dataSource(source).load().migrate();
            var work = jdbc.queryForMap("SELECT * FROM works WHERE id='series'");
            assertEquals(false, work.get("featured"));
            assertEquals("## 旧正文", work.get("body"));
            assertEquals(7L, ((Number) work.get("version")).longValue());
            assertEquals(2000L, ((Number) work.get("updated_at")).longValue());
            assertEquals(history, jdbc.queryForList("SELECT version,checksum FROM flyway_schema_history WHERE version<>'10' ORDER BY installed_rank"));
            assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.indexes WHERE index_name='idx_works_featured_published'", Integer.class));
        } finally {
            jdbc.execute("SHUTDOWN");
            source.destroy();
        }
    }
}
