package com.silver.backend.business.interaction;

import com.silver.backend.business.persistence.CommentRow;
import com.silver.backend.business.persistence.mapper.SocialMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Component
public class CommentDeletion {
    @Autowired
    private SocialMapper mapper;

    // 调用方先校验删除权限，并在事务中持有所属作品的资源锁。
    public void remove(CommentRow comment) {
        if (!TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Comment deletion requires a transaction");
        }
        if (comment.getRootId() == null) mapper.deleteReplies(comment.getId());
        // reply_to_id 的外键会将其他回复指向本条评论的引用置空。
        mapper.deleteComment(comment.getId());
    }
}
