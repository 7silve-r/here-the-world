package com.silver.backend;

import com.silver.backend.business.admin.AdminReportService;
import com.silver.backend.business.dto.CommentInput;
import com.silver.backend.business.dto.ReportInput;
import com.silver.backend.business.dto.ReportReviewInput;
import com.silver.backend.business.interaction.InteractionService;
import com.silver.backend.business.notification.NotificationService;
import com.silver.backend.business.report.ReportService;
import com.silver.backend.business.work.WorkService;
import com.silver.backend.common.ApiException;
import com.silver.backend.common.Viewer;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

class NotificationTest extends AdminTestSupport {
    @Autowired private NotificationService notices;
    @Autowired private InteractionService interactions;
    @Autowired private WorkService works;
    @Autowired private ReportService reports;
    @Autowired private AdminReportService reviews;

    @Test
    void hidesBookmarkActor() throws Exception {
        var owner = account("USER"); var actor = account("USER");
        String work = work(owner, true);
        Viewer viewer = new Viewer(actor.getId(), null), recipient = new Viewer(owner.getId(), null);
        interactions.like(viewer, work, true);
        interactions.like(viewer, work, true);
        interactions.bookmark(viewer, work, true);
        interactions.like(recipient, work, true);
        var rows = notices.list(recipient, null, null, 24).items();
        assertEquals(2, rows.size());
        assertEquals(actor.getId(), rows.stream().filter(n -> n.type().equals("LIKE")).findFirst().orElseThrow().actor().id());
        var bookmark = rows.stream().filter(n -> n.type().equals("BOOKMARK")).findFirst().orElseThrow();
        assertNull(bookmark.actor());
        String body = mvc.perform(get("/api/v1/notifications").header("Authorization", bearer(owner)))
                .andReturn().getResponse().getContentAsString();
        assertFalse(json.write(bookmark).contains(actor.getId()));
        assertFalse(body.contains("actorId"));
        assertEquals(2, notices.unread(recipient).count());
        assertEquals(0, notices.unread(viewer).count());
    }

    @Test
    void mergesRepeatedInteractions() throws Exception {
        var owner = account("USER"); var actor = account("USER"); String work = work(owner, true);
        Viewer recipient = new Viewer(owner.getId(), null), viewer = new Viewer(actor.getId(), null);
        interactions.like(viewer, work, true);
        String id = notices.list(recipient, null, null, 24).items().get(0).id();
        notices.read(recipient, id);
        interactions.like(viewer, work, false); interactions.like(viewer, work, true);
        assertEquals(0, notices.unread(recipient).count());
        jdbc.update("UPDATE notifications SET created_at=created_at-600001 WHERE id=?", id);
        interactions.like(viewer, work, false); interactions.like(viewer, work, true);
        var rows = notices.list(recipient, null, null, 24).items();
        assertEquals(1, rows.size()); assertEquals(id, rows.get(0).id()); assertNull(rows.get(0).readAt());
        interactions.like(viewer, work, false);
        assertEquals(1, notices.unread(recipient).count());
    }

    @Test
    void routesCommentsAndReplies() throws Exception {
        var owner = account("USER"); var author = account("USER"); var other = account("USER");
        String work = work(owner, true);
        Viewer a = new Viewer(author.getId(), null), b = new Viewer(other.getId(), null), o = new Viewer(owner.getId(), null);
        var root = interactions.createComment(a, work, new CommentInput("一级评论"));
        var reply = interactions.createReply(b, root.id(), new CommentInput("回复一级"));
        interactions.createReply(a, reply.id(), new CommentInput("回复二级"));
        interactions.createReply(a, root.id(), new CommentInput("回复自己"));
        assertEquals("COMMENT", notices.list(o, null, null, 24).items().get(0).type());
        assertEquals(1, notices.unread(o).count());
        assertEquals(reply.id(), notices.list(a, null, null, 24).items().get(0).commentId());
        assertEquals(1, notices.unread(a).count()); assertEquals(1, notices.unread(b).count());
    }

    @Test
    void scopesReadOperations() throws Exception {
        var owner = account("USER"); var actor = account("USER"); String work = work(owner, true);
        Viewer o = new Viewer(owner.getId(), null), a = new Viewer(actor.getId(), null);
        interactions.like(a, work, true); interactions.bookmark(a, work, true);
        String id = notices.list(o, null, null, 24).items().get(0).id();
        assertEquals(404, assertThrows(ApiException.class, () -> notices.read(a, id)).status);
        notices.read(o, id);
        Long time = jdbc.queryForObject("SELECT read_at FROM notifications WHERE id=?", Long.class, id);
        notices.read(o, id);
        assertEquals(time, jdbc.queryForObject("SELECT read_at FROM notifications WHERE id=?", Long.class, id));
        notices.readAll(a); assertEquals(1, notices.unread(o).count());
        notices.readAll(o); assertEquals(0, notices.unread(o).count());
        interactions.createComment(a, work, new CommentInput("新的评论"));
        assertEquals(1, notices.unread(o).count());
        assertEquals(401, mvc.perform(get("/api/v1/notifications")).andReturn().getResponse().getStatus());
        assertEquals(200, mvc.perform(put("/api/v1/notifications/" + id + "/read").header("Authorization", bearer(owner))).andReturn().getResponse().getStatus());
        assertEquals(200, mvc.perform(put("/api/v1/notifications/read-all").header("Authorization", bearer(owner))).andReturn().getResponse().getStatus());
    }

    @Test
    void bindsCursorAndHandlesDeletion() throws Exception {
        var owner = account("USER"); var actor = account("USER"); String work = work(owner, true);
        Viewer o = new Viewer(owner.getId(), null), a = new Viewer(actor.getId(), null);
        interactions.like(a, work, true); interactions.bookmark(a, work, true);
        var first = notices.list(o, null, null, 1);
        assertNotNull(first.nextCursor());
        assertNotEquals(first.items().get(0).id(), notices.list(o, null, first.nextCursor(), 1).items().get(0).id());
        assertThrows(ApiException.class, () -> notices.list(a, null, first.nextCursor(), 1));
        assertThrows(ApiException.class, () -> notices.list(o, "UNREAD", first.nextCursor(), 1));
        assertThrows(ApiException.class, () -> notices.list(o, "OTHER", null, 1));
        works.delete(o, work, "\"v2\"");
        assertTrue(notices.list(o, null, null, 24).items().stream().allMatch(n -> !n.targetAvailable() && n.workTitle() == null));
    }

    @Test
    void rollsBackSourceWhenNotificationFails() throws Exception {
        var owner = account("USER"); var actor = account("USER"); String work = work(owner, true);
        var a = new Viewer(actor.getId(), null);
        jdbc.execute("ALTER TABLE notifications ADD CONSTRAINT reject_notice_test CHECK(work_id IS NULL OR work_id<>'" + work + "')");
        try {
            assertThrows(RuntimeException.class, () -> interactions.like(a, work, true));
            assertThrows(RuntimeException.class, () -> interactions.createComment(a, work, new CommentInput("应当回滚")));
            assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM work_likes WHERE work_id=?", Integer.class, work));
            assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM comments WHERE work_id=?", Integer.class, work));
        } finally { jdbc.execute("ALTER TABLE notifications DROP CONSTRAINT reject_notice_test"); }
    }

    @Test
    void reportsNotifyWithinReviewTransaction() throws Exception {
        var owner = account("USER"); var reporter = account("USER"); var admin = account("ADMIN");
        Viewer r = new Viewer(reporter.getId(), null), a = new Viewer(admin.getId(), null);
        String work = work(owner, true), id = reports.create(r, new ReportInput("WORK", work, "检查")).id();
        jdbc.execute("ALTER TABLE notifications ADD CONSTRAINT reject_review_notice CHECK(report_id IS NULL OR report_id<>'" + id + "')");
        try {
            assertThrows(RuntimeException.class, () -> reviews.review(a, id, "\"v2\"", new ReportReviewInput("DELETE", "违规"), "test"));
            assertEquals("PENDING", jdbc.queryForObject("SELECT status FROM reports WHERE id=?", String.class, id));
            assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM works WHERE id=?", Integer.class, work));
            assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM admin_audit_logs WHERE target_id IN (?,?)", Integer.class, id, work));
        } finally { jdbc.execute("ALTER TABLE notifications DROP CONSTRAINT reject_review_notice"); }
        reviews.review(a, id, null, new ReportReviewInput("DISMISS", "正常内容"), "test");
        var notice = notices.list(r, null, null, 24).items().get(0);
        assertEquals("REPORT_DISMISSED", notice.type()); assertEquals(id, notice.reportId());
        assertNull(notice.actor()); assertTrue(notice.targetAvailable());
    }
}
