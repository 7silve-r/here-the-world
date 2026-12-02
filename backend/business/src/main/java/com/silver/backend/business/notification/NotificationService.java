package com.silver.backend.business.notification;

import com.silver.backend.business.Views;
import com.silver.backend.business.dto.Ack;
import com.silver.backend.business.dto.Notification;
import com.silver.backend.business.dto.NotificationCount;
import com.silver.backend.business.dto.NotificationPage;
import com.silver.backend.business.feed.Pages;
import com.silver.backend.business.persistence.NotificationRow;
import com.silver.backend.business.persistence.ReportRow;
import com.silver.backend.business.persistence.mapper.NotificationMapper;
import com.silver.backend.business.persistence.mapper.ReportMapper;
import com.silver.backend.business.persistence.mapper.SocialMapper;
import com.silver.backend.business.persistence.mapper.WorkMapper;
import com.silver.backend.common.ApiException;
import com.silver.backend.common.Values;
import com.silver.backend.common.Viewer;
import com.silver.backend.infrastructure.Crypto;
import com.silver.backend.infrastructure.JsonCodec;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import java.util.List;
import java.util.Objects;
import java.util.Set;

@Service
public class NotificationService {
    @Autowired private NotificationMapper mapper;
    @Autowired private WorkMapper works;
    @Autowired private SocialMapper social;
    @Autowired private ReportMapper reports;
    @Autowired private Views views;
    @Autowired private Pages pages;
    @Autowired private Crypto crypto;
    @Autowired private JsonCodec json;

    public void interaction(String recipient, String actor, String type, String work, String comment) {
        if (recipient.equals(actor)) return;
        emit(recipient, actor, type, work, comment, null, "LIKE".equals(type) || "BOOKMARK".equals(type));
    }

    public void reportResult(ReportRow report) {
        emit(report.getReporterId(), null, "DISMISSED".equals(report.getStatus()) ? "REPORT_DISMISSED" : "REPORT_RESOLVED",
                null, null, report.getId(), false);
    }

    private void emit(String recipient, String actor, String type, String work, String comment, String report, boolean merge) {
        if (!TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Notification and source event require one transaction");
        }
        String key = crypto.digest(type + "\n" + recipient + "\n" + Objects.toString(actor, "") + "\n"
                + (report != null ? report : comment != null ? comment : work));
        var old = mapper.event(key);
        long now = Values.now();
        if (old != null) {
            if (merge && old.getCreatedAt() <= now - 600_000) mapper.refresh(old.getId(), now);
            return;
        }
        var row = new NotificationRow();
        row.setId(Values.id()); row.setRecipientId(recipient); row.setActorId(actor); row.setType(type);
        row.setWorkId(work); row.setCommentId(comment); row.setReportId(report); row.setEventKey(key); row.setCreatedAt(now);
        mapper.insert(row);
    }

    public NotificationPage list(Viewer viewer, String status, String cursor, Integer requested) {
        String user = viewer.requiredUser(), selected = status == null || status.isEmpty() ? "ALL" : status;
        if (!Set.of("ALL", "UNREAD").contains(selected)) throw new ApiException(400, "BAD_REQUEST", "通知状态无效");
        String filter = json.write(List.of(user, selected));
        int limit = pages.limit(requested);
        var pos = pages.position(cursor, "/notifications", filter, false);
        var rows = mapper.page(user, "UNREAD".equals(selected), pos.time(), pos.id(), limit + 1);
        boolean more = rows.size() > limit;
        if (more) rows = rows.subList(0, limit);
        String next = null;
        if (more) {
            var last = rows.get(rows.size() - 1);
            next = pages.cursor("/notifications", filter, last.getCreatedAt(), last.getId());
        }
        return new NotificationPage(rows.stream().map(this::view).toList(), next, more);
    }

    public NotificationCount unread(Viewer viewer) { return new NotificationCount(mapper.unread(viewer.requiredUser())); }

    public Ack read(Viewer viewer, String id) {
        String user = viewer.requiredUser();
        var row = mapper.get(id);
        if (row == null || !user.equals(row.getRecipientId())) throw new ApiException(404, "NOTIFICATION_NOT_FOUND", "通知不存在");
        mapper.read(id, user, Values.now());
        return new Ack(true);
    }

    public Ack readAll(Viewer viewer) {
        mapper.readAll(viewer.requiredUser(), Values.now());
        return new Ack(true);
    }

    private Notification view(NotificationRow row) {
        boolean available = false;
        String title = null;
        if (row.getReportId() != null) {
            var report = reports.get(row.getReportId());
            available = report != null && row.getRecipientId().equals(report.getReporterId());
        } else {
            var work = works.get(row.getWorkId());
            available = work != null && "PUBLISHED".equals(work.getStatus());
            if (available && row.getCommentId() != null) {
                var comment = social.comment(row.getCommentId());
                available = comment != null && work.getId().equals(comment.getWorkId());
            }
            if (available) title = work.getTitle();
        }
        // An anonymous bookmark never exposes actor identity in the response.
        var actor = row.getActorId() == null || "BOOKMARK".equals(row.getType()) ? null : views.user(row.getActorId());
        return new Notification(row.getId(), row.getType(), actor, row.getWorkId(), row.getCommentId(),
                row.getReportId(), title, available, Values.time(row.getCreatedAt()), Values.time(row.getReadAt()));
    }
}
