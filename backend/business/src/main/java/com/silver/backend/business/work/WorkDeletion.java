package com.silver.backend.business.work;

import com.silver.backend.business.persistence.WorkRow;
import com.silver.backend.business.persistence.mapper.WorkMapper;
import com.silver.backend.common.ApiException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Component
public class WorkDeletion {
    @Autowired
    private WorkMapper mapper;

    // 调用方先检查权限，并在事务中持有该作品的资源锁。
    public void remove(WorkRow work, long version) {
        if (!TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Work deletion requires a transaction");
        }
        if (work.getVersion() != version) {
            throw new ApiException(412, "VERSION_CONFLICT", "作品已发生变化，请重新读取");
        }
        mapper.deleteLikes(work.getId());
        mapper.deleteBookmarks(work.getId());
        mapper.deleteComments(work.getId());
        mapper.clearAssets(work.getId());
        if (mapper.delete(work.getId(), version) != 1) {
            throw new ApiException(412, "VERSION_CONFLICT", "作品版本冲突");
        }
    }
}
