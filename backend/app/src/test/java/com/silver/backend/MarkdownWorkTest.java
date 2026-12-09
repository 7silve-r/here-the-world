package com.silver.backend;

import com.silver.backend.business.Views;
import com.silver.backend.business.dto.WorkDetail;
import com.silver.backend.business.dto.WorkInput;
import com.silver.backend.business.persistence.mapper.WorkMapper;
import com.silver.backend.business.work.WorkService;
import com.silver.backend.common.Values;
import com.silver.backend.common.Viewer;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

@Transactional
class MarkdownWorkTest extends BackendTestSupport {
    @Autowired private WorkService service;
    @Autowired private WorkMapper works;
    @Autowired private Views views;
    @Autowired private JdbcTemplate jdbc;

    @Test
    void savesOriginalSourceAndPublishesPlainExcerpt() {
        String user = Values.id();
        jdbc.update("""
                INSERT INTO users(id,email,username,password_hash,display_name,bio,email_verified,
                                  theme,motion,auto_play_media,created_at)
                VALUES(?,?,?,?,?,'',TRUE,'SYSTEM','SYSTEM',TRUE,?)
                """, user, user + "@example.test", user.substring(0, 20), "unused-hash", "作者", Values.now());
        Viewer viewer = new Viewer(user, "test-session");
        String source = "    缩进代码\n\n## 标题\n\n**重点**和[链接](https://example.com)\n\n保留尾随空白  \n";
        WorkDetail draft = (WorkDetail) service.create(viewer, input(source)).data();
        assertEquals(source, draft.body());
        assertEquals(source, works.get(draft.id()).getBody());

        String changed = source + "\n> 引用\n";
        WorkDetail saved = (WorkDetail) service.save(viewer, draft.id(), "\"v1\"", input(changed)).data();
        assertEquals(changed, saved.body());
        assertEquals(changed, works.get(draft.id()).getBody());

        WorkDetail published = (WorkDetail) service.publish(viewer, draft.id(), "\"v2\"").data();
        WorkDetail read = (WorkDetail) service.get(Viewer.guest(), draft.id()).data();
        assertEquals(changed, published.body());
        assertEquals(changed, read.body());
        assertEquals("缩进代码 标题 重点和链接 保留尾随空白 引用", read.excerpt());
        assertEquals(read.excerpt(), views.card(works.get(draft.id()), Viewer.guest()).excerpt());
    }

    private WorkInput input(String source) {
        return new WorkInput("TEXT", "Markdown 作品", source, List.of(), null, null);
    }
}
