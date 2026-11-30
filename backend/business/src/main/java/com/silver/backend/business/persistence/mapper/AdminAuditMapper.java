package com.silver.backend.business.persistence.mapper;

import com.silver.backend.business.persistence.AdminAuditRow;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface AdminAuditMapper {
    @Insert("""
        INSERT INTO admin_audit_logs(id,actor_id,action,target_type,target_id,reason,request_id,created_at)
        VALUES(#{row.id},#{row.actorId},#{row.action},#{row.targetType},#{row.targetId},
            #{row.reason},#{row.requestId},#{row.createdAt})
        """)
    void insert(@Param("row") AdminAuditRow row);
}
