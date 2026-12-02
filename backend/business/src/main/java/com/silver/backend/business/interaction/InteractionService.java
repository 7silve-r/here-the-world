package com.silver.backend.business.interaction;

import com.silver.backend.business.Views;
import com.silver.backend.business.notification.NotificationService;
import com.silver.backend.business.dto.*;
import com.silver.backend.business.feed.Pages;
import com.silver.backend.business.persistence.BookmarkRow;
import com.silver.backend.business.persistence.CommentRow;
import com.silver.backend.business.persistence.WorkRow;
import com.silver.backend.business.persistence.mapper.SocialMapper;
import com.silver.backend.business.persistence.mapper.WorkMapper;
import com.silver.backend.business.system.Requests;
import com.silver.backend.common.ApiException;
import com.silver.backend.common.Values;
import com.silver.backend.common.Viewer;
import com.silver.backend.infrastructure.TransactionHelper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class InteractionService {
    @Autowired
    private SocialMapper socialMapper;
    @Autowired
    private WorkMapper workMapper;
    @Autowired
    private TransactionHelper tx;
    @Autowired
    private Views views;
    @Autowired
    private Pages pages;
    @Autowired
    private CommentDeletion deletion;
    @Autowired
    private NotificationService notifications;

    //enabled 表示“这次请求希望最终处于什么状态”：
    //- true：确保已经点赞或收藏
    //- false：确保没有点赞或收藏
    public InteractionState like(Viewer v, String work, boolean enabled) {
        return tx.write(
                "20:work:" + work,
                () -> {
                    String user = v.requiredUser();
                    WorkRow target = views.interactable(work, v);
                    boolean exist = socialMapper.liked(work, user) > 0;
                    if (enabled && !exist) {
                        socialMapper.like(work, user, Values.now());
                        notifications.interaction(target.getOwnerId(), user, "LIKE", work, null);
                    }
                    if (!enabled && exist) {
                        socialMapper.unlike(work, user);
                    }
                    return new InteractionState(
                            work,
                            socialMapper.liked(work, user) > 0,
                            socialMapper.bookmarked(work, user) > 0,
                            socialMapper.likes(work),
                            socialMapper.bookmarks(work));
                }
        );
    }

    public InteractionState bookmark(Viewer v, String work, boolean enabled) {
        return tx.write(
                "20:work:" + work,
                () -> {
                    String user = v.requiredUser();
                    WorkRow target = views.interactable(work, v);
                    boolean exist = socialMapper.bookmarked(work, user) > 0;
                    if (enabled && !exist) {
                        socialMapper.bookmark(Values.id(), work, user, Values.now());
                        notifications.interaction(target.getOwnerId(), user, "BOOKMARK", work, null);
                    }
                    if (!enabled && exist) {
                        socialMapper.unbookmark(work, user);
                    }
                    return new InteractionState(
                            work,
                            socialMapper.liked(work, user) > 0,
                            socialMapper.bookmarked(work, user) > 0,
                            socialMapper.likes(work),
                            socialMapper.bookmarks(work));
                }
        );
    }

    public WorkPage bookmarks(Viewer v, String cursor, Integer requested) {
        String user = v.requiredUser();
        int limit = pages.limit(requested);
        Pages.Position pos = pages.position(cursor, "/me/bookmarks", user, false);
        List<BookmarkRow> rows = socialMapper.bookmarkPage(user, pos.time(), pos.id(), limit + 1);
        boolean more = rows.size() > limit;
        if (more) {
            rows = rows.subList(0, limit);
        }
        String next = null;
        if (more) {
            BookmarkRow last = rows.get(rows.size() - 1);
            next = pages.cursor("/me/bookmarks", user, last.getCreatedAt(), last.getId());
        }
        List<WorkCard> cards = rows.stream()
                .map(b -> workMapper.get(b.getWorkId()))
                .filter(w -> w != null && "PUBLISHED".equals(w.getStatus()))
                .map(w -> views.card(w, v))
                .toList();
        return new WorkPage(cards, next, more);
    }

    public CommentPage comments(Viewer v, String work, String cursor, Integer requested) {
        views.interactable(work, v);
        int limit = pages.limit(requested);
        String route = "/works/" + work + "/comments";
        Pages.Position pos = pages.position(cursor, route, "", true);
        List<CommentRow> rows = socialMapper.commentPage(work, pos.time(), pos.id(), limit + 1);
        boolean more = rows.size() > limit;
        if (more) {
            rows = rows.subList(0, limit);
        }
        String next = null;
        if (more) {
            CommentRow last = rows.get(rows.size() - 1);
            next = pages.cursor(route, "", last.getCreatedAt(), last.getId());
        }
        return new CommentPage(
                rows.stream().map(c -> views.comment(c, v)).toList(),
                next,
                more);
    }

    public Comment createComment(Viewer v, String work, CommentInput input) {
        return tx.write(
                "20:work:" + work,
                () -> {
                    WorkRow target = views.interactable(work, v);
                    CommentRow c = new CommentRow();
                    c.setId(Values.id());
                    c.setWorkId(work);
                    c.setUserId(v.requiredUser());
                    c.setBody(Requests.trimmed(input.body(), "body", true));
                    c.setCreatedAt(Values.now());
                    socialMapper.insertComment(c);
                    notifications.interaction(target.getOwnerId(), c.getUserId(), "COMMENT", work, c.getId());
                    return views.comment(c, v);
                });
    }

    public CommentPage replies(Viewer viewer, String rootId, String cursor, Integer requested) {
        CommentRow root = socialMapper.comment(rootId);
        if (root == null) throw new ApiException(404, "COMMENT_NOT_FOUND", "评论不存在");
        views.interactable(root.getWorkId(), viewer);
        if (root.getRootId() != null) {
            throw new ApiException(400, "BAD_REQUEST", "请使用一级评论读取回复");
        }
        int limit = pages.limit(requested);
        String route = "/comments/" + rootId + "/replies";
        Pages.Position pos = pages.position(cursor, route, "", true);
        List<CommentRow> rows = socialMapper.replyPage(root.getWorkId(), rootId, pos.time(), pos.id(), limit + 1);
        boolean more = rows.size() > limit;
        if (more) rows = rows.subList(0, limit);
        String next = null;
        if (more) {
            CommentRow last = rows.get(rows.size() - 1);
            next = pages.cursor(route, "", last.getCreatedAt(), last.getId());
        }
        return new CommentPage(rows.stream().map(row -> views.comment(row, viewer)).toList(), next, more);
    }

    public Comment createReply(Viewer viewer, String targetId, CommentInput input) {
        CommentRow hint = socialMapper.comment(targetId);
        if (hint == null) throw new ApiException(404, "COMMENT_NOT_FOUND", "评论不存在");
        return tx.write("20:work:" + hint.getWorkId(), () -> {
            String user = viewer.requiredUser();
            views.interactable(hint.getWorkId(), viewer);
            CommentRow target = socialMapper.comment(targetId);
            if (target == null) throw new ApiException(404, "COMMENT_NOT_FOUND", "回复目标已删除");
            String rootId = target.getRootId() == null ? target.getId() : target.getRootId();
            CommentRow root = socialMapper.comment(rootId);
            if (root == null || root.getRootId() != null || !root.getWorkId().equals(target.getWorkId())) {
                throw new ApiException(404, "COMMENT_NOT_FOUND", "所属评论不存在");
            }
            CommentRow row = new CommentRow();
            row.setId(Values.id());
            row.setWorkId(root.getWorkId());
            row.setUserId(user);
            row.setRootId(rootId);
            row.setReplyToId(targetId);
            row.setBody(Requests.trimmed(input.body(), "body", true));
            row.setCreatedAt(Values.now());
            socialMapper.insertComment(row);
            notifications.interaction(target.getUserId(), user, "REPLY", row.getWorkId(), row.getId());
            return views.comment(row, viewer);
        });
    }

    public Ack deleteComment(Viewer v, String id) {
        CommentRow hint = socialMapper.comment(id);
        if (hint == null) {
            throw new ApiException(404, "COMMENT_NOT_FOUND", "评论不存在");
        }
        return tx.write(
                "20:work:" + hint.getWorkId(),
                () -> {
                    String user = v.requiredUser();
                    CommentRow c = socialMapper.comment(id);
                    if (c == null) {
                        throw new ApiException(404, "COMMENT_NOT_FOUND", "评论不存在");
                    }
                    WorkRow w = views.interactable(c.getWorkId(), v);
                    if (!user.equals(c.getUserId()) && !user.equals(w.getOwnerId())) {
                        throw new ApiException(403, "FORBIDDEN", "无权删除评论");
                    }
                    deletion.remove(c);
                    return new Ack(true);
                });
    }
}
