package com.silver.backend;

import com.silver.backend.business.dto.CommentInput;
import com.silver.backend.business.interaction.InteractionService;
import com.silver.backend.business.persistence.WorkRow;
import com.silver.backend.business.persistence.mapper.SocialMapper;
import com.silver.backend.business.persistence.mapper.WorkMapper;
import com.silver.backend.business.work.WorkService;
import com.silver.backend.common.ApiException;
import com.silver.backend.common.Values;
import com.silver.backend.common.Viewer;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class CommentRepliesConcurrencyIT extends MysqlTestSupport {
    private String work(String user) {
        WorkRow row = new WorkRow();
        row.setId(Values.id());
        row.setOwnerId(user);
        row.setKind("TEXT");
        row.setStatus("PUBLISHED");
        row.setVersion(1);
        row.setTitle("回复并发作品");
        row.setBody("正文");
        row.setCreatedAt(Values.now());
        row.setUpdatedAt(Values.now());
        row.setPublishedAt(Values.now());
        first.getBean(WorkMapper.class).insert(row);
        return row.getId();
    }

    @Test
    void replyAndRootDelete() throws Exception {
        Viewer viewer = new Viewer(user(), null);
        String work = work(viewer.userId());
        InteractionService a = first.getBean(InteractionService.class), b = second.getBean(InteractionService.class);
        String root = a.createComment(viewer, work, new CommentInput("一级评论")).id();
        List<String> results = race(() -> {
            try { a.createReply(viewer, root, new CommentInput("并发回复")); return "CREATED"; }
            catch (ApiException failure) { assertEquals("COMMENT_NOT_FOUND", failure.code); return failure.code; }
        }, () -> { b.deleteComment(viewer, root); return "DELETED"; });
        assertTrue(results.contains("DELETED"));
        assertEquals(0, first.getBean(SocialMapper.class).comments(work));
    }

    @Test
    void clearsReferencesAndDeletesWork() {
        Viewer viewer = new Viewer(user(), null);
        String work = work(viewer.userId());
        InteractionService a = first.getBean(InteractionService.class), b = second.getBean(InteractionService.class);
        var root = a.createComment(viewer, work, new CommentInput("一级评论"));
        var reply = a.createReply(viewer, root.id(), new CommentInput("回复"));
        var nested = b.createReply(viewer, reply.id(), new CommentInput("回复楼中楼"));
        a.deleteComment(viewer, reply.id());
        assertNull(second.getBean(SocialMapper.class).comment(nested.id()).getReplyToId());
        first.getBean(WorkService.class).delete(viewer, work, "\"v1\"");
        assertEquals(0, second.getBean(SocialMapper.class).comments(work));
    }
}
