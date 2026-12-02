package com.silver.backend;

import com.silver.backend.business.dto.CommentInput;
import com.silver.backend.business.interaction.InteractionService;
import com.silver.backend.business.notification.NotificationService;
import com.silver.backend.common.Values;
import com.silver.backend.common.Viewer;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class NotificationConcurrencyIT extends MysqlTestSupport {
    @Test
    void repeatedLikeAcrossNodes() throws Exception {
        String owner = user(), actor = user(), work = work(owner);
        var viewer = new Viewer(actor, null);
        race(() -> first.getBean(InteractionService.class).like(viewer, work, true),
                () -> second.getBean(InteractionService.class).like(viewer, work, true));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM notifications WHERE recipient_id=?", Integer.class, owner));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM work_likes WHERE work_id=?", Integer.class, work));
    }

    @Test
    void readAllAndNewCommentRemainConsistent() throws Exception {
        String owner = user(), actor = user(), work = work(owner);
        Viewer viewer = new Viewer(actor, null), recipient = new Viewer(owner, null);
        first.getBean(InteractionService.class).like(viewer, work, true);
        race(() -> first.getBean(NotificationService.class).readAll(recipient),
                () -> second.getBean(InteractionService.class).createComment(viewer, work, new CommentInput("并发评论")));
        // A concurrent read-all may include or precede that comment; a later event must stay unread.
        second.getBean(InteractionService.class).createComment(viewer, work, new CommentInput("之后的评论"));
        long unread = first.getBean(NotificationService.class).unread(recipient).count();
        assertTrue(unread >= 1 && unread <= 2);
        assertEquals(3, jdbc.queryForObject("SELECT COUNT(*) FROM notifications WHERE recipient_id=?", Integer.class, owner));
    }

    private String work(String owner) {
        String id = Values.id();
        jdbc.update("INSERT INTO works(id,owner_id,kind,status,version,title,body,created_at,updated_at,published_at) VALUES(?,?,'TEXT','PUBLISHED',1,'通知测试','正文',1,1,1)", id, owner);
        return id;
    }
}
