package com.silver.backend.business.admin;

import com.silver.backend.business.persistence.AdminAuditRow;
import com.silver.backend.business.persistence.mapper.AdminAuditMapper;
import com.silver.backend.common.Values;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Component
public class AdminAudit {
    private static final Logger LOG = LoggerFactory.getLogger(AdminAudit.class);
    @Autowired
    private AdminAuditMapper mapper;

    public void record(String actor, String action, String type, String target, String reason, String requestId) {
        if (!TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Administrative changes and audit records need one transaction");
        }
        AdminAuditRow row = new AdminAuditRow();
        row.setId(Values.id());
        row.setActorId(actor);
        row.setAction(action);
        row.setTargetType(type);
        row.setTargetId(target);
        row.setReason(reason);
        row.setRequestId(requestId);
        row.setCreatedAt(Values.now());
        mapper.insert(row);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                LOG.info("Admin action actorId={}, action={}, targetType={}, targetId={}, requestId={}",
                        actor, action, type, target, requestId);
            }
        });
    }
}
