package com.silver.backend.business.admin;

import com.silver.backend.business.Views;
import com.silver.backend.business.dto.Ack;
import com.silver.backend.business.dto.AdminComment;
import com.silver.backend.business.dto.AdminCommentPage;
import com.silver.backend.business.dto.WorkPage;
import com.silver.backend.business.dto.WorkFeaturedInput;
import com.silver.backend.common.Reply;
import com.silver.backend.business.feed.Pages;
import com.silver.backend.business.interaction.CommentDeletion;
import com.silver.backend.business.persistence.CommentRow;
import com.silver.backend.business.persistence.WorkRow;
import com.silver.backend.business.persistence.mapper.AdminMapper;
import com.silver.backend.business.persistence.mapper.SocialMapper;
import com.silver.backend.business.persistence.mapper.WorkMapper;
import com.silver.backend.business.work.WorkDeletion;
import com.silver.backend.business.work.WorkVersions;
import com.silver.backend.common.ApiException;
import com.silver.backend.common.Values;
import com.silver.backend.common.Viewer;
import com.silver.backend.infrastructure.JsonCodec;
import com.silver.backend.infrastructure.TransactionHelper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class AdminContentService {
    @Autowired private AdminAccess access;
    @Autowired private AdminMapper mapper;
    @Autowired private WorkMapper works;
    @Autowired private SocialMapper social;
    @Autowired private WorkDeletion deletion;
    @Autowired private CommentDeletion commentDeletion;
    @Autowired private AdminAudit audit;
    @Autowired private Views views;
    @Autowired private Pages pages;
    @Autowired private JsonCodec json;
    @Autowired private TransactionHelper tx;

    public WorkPage works(Viewer viewer, String query, String ownerId, String cursor, Integer requested) {
        access.require(viewer);
        String q = AdminInputs.query(query), owner = AdminInputs.identifier(ownerId, "ownerId");
        String filter = json.write(List.of(q, owner));
        int limit = pages.limit(requested);
        Pages.Position pos = pages.position(cursor, "/admin/works", filter, false);
        List<WorkRow> rows = mapper.publicWorks(q, owner, pos.time(), pos.id(), limit + 1);
        boolean more = rows.size() > limit;
        if (more) rows = rows.subList(0, limit);
        String next = null;
        if (more) {
            WorkRow last = rows.get(rows.size() - 1);
            next = pages.cursor("/admin/works", filter, last.getPublishedAt(), last.getId());
        }
        return new WorkPage(rows.stream().map(row -> views.card(row, viewer)).toList(), next, more);
    }

    public AdminCommentPage comments(Viewer viewer, String query, String workId, String userId,
                                     String cursor, Integer requested) {
        access.require(viewer);
        String q = AdminInputs.query(query), work = AdminInputs.identifier(workId, "workId"),
                user = AdminInputs.identifier(userId, "userId");
        String filter = json.write(List.of(q, work, user));
        int limit = pages.limit(requested);
        Pages.Position pos = pages.position(cursor, "/admin/comments", filter, false);
        List<CommentRow> rows = mapper.publicComments(q, work, user, pos.time(), pos.id(), limit + 1);
        boolean more = rows.size() > limit;
        if (more) rows = rows.subList(0, limit);
        String next = null;
        if (more) {
            CommentRow last = rows.get(rows.size() - 1);
            next = pages.cursor("/admin/comments", filter, last.getCreatedAt(), last.getId());
        }
        return new AdminCommentPage(rows.stream().map(row -> new AdminComment(row.getId(), row.getWorkId(),
                views.user(row.getUserId()), row.getBody(), Values.time(row.getCreatedAt()), row.getRootId(),
                row.getRootId() == null ? social.replies(row.getId()) : 0)).toList(), next, more);
    }

    public Ack deleteWork(Viewer viewer, String id, String ifMatch, String input, String requestId) {
        String actor = viewer.requiredUser(), reason = AdminInputs.reason(input);
        return tx.write(List.of("10:user:" + actor, "20:work:" + id), () -> {
            access.require(viewer);
            long version = WorkVersions.parse(ifMatch);
            WorkRow work = published(id);
            deletion.remove(work, version);
            audit.record(actor, "WORK_DELETED", "WORK", id, reason, requestId);
            return new Ack(true);
        });
    }

    public Ack deleteComment(Viewer viewer, String id, String input, String requestId) {
        access.require(viewer);
        String actor = viewer.requiredUser(), reason = AdminInputs.reason(input);
        CommentRow hint = social.comment(id);
        if (hint == null) throw new ApiException(404, "COMMENT_NOT_FOUND", "评论不存在");
        return tx.write(List.of("10:user:" + actor, "20:work:" + hint.getWorkId()), () -> {
            access.require(viewer);
            CommentRow row = social.comment(id);
            if (row == null) throw new ApiException(404, "COMMENT_NOT_FOUND", "评论不存在");
            published(row.getWorkId());
            commentDeletion.remove(row);
            audit.record(actor, "COMMENT_DELETED", "COMMENT", id, reason, requestId);
            return new Ack(true);
        });
    }

    public Reply feature(Viewer viewer, String id, String ifMatch, WorkFeaturedInput input, String requestId) {
        String actor = viewer.requiredUser(), reason = AdminInputs.reason(input.reason());
        return tx.write(List.of("10:user:" + actor, "20:work:" + id), () -> {
            access.require(viewer);
            long version = WorkVersions.parse(ifMatch);
            WorkRow work = published(id);
            if (work.getVersion() != version) {
                throw new ApiException(412, "VERSION_CONFLICT", "作品已发生变化，请刷新后重试");
            }
            if (work.isFeatured() != input.featured()) {
                long now = Values.now();
                if (works.feature(id, input.featured(), version, now) != 1) {
                    throw new ApiException(412, "VERSION_CONFLICT", "作品已发生变化，请刷新后重试");
                }
                work.setFeatured(input.featured());
                work.setVersion(version + 1);
                work.setUpdatedAt(now);
                audit.record(actor, input.featured() ? "WORK_FEATURED" : "WORK_UNFEATURED",
                        "WORK", id, reason, requestId);
            }
            return Reply.work(200, views.detail(work, viewer), work.getVersion());
        });
    }

    private WorkRow published(String id) {
        WorkRow work = works.get(id);
        if (work == null || !"PUBLISHED".equals(work.getStatus())) {
            throw new ApiException(404, "WORK_NOT_FOUND", "公开作品不存在");
        }
        return work;
    }
}
