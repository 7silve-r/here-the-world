package com.silver.backend.business.persistence.mapper;

import com.silver.backend.business.persistence.AdminAuditRow;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

@Mapper
public interface AdminAuditMapper {
    @Insert("""
        INSERT INTO admin_audit_logs(id,actor_id,action,target_type,target_id,reason,request_id,created_at)
        VALUES(#{row.id},#{row.actorId},#{row.action},#{row.targetType},#{row.targetId},
            #{row.reason},#{row.requestId},#{row.createdAt})
        """)
    void insert(@Param("row") AdminAuditRow row);

    @Select("""
        SELECT a.*,u.display_name AS actor_name FROM admin_audit_logs a JOIN users u ON u.id=a.actor_id
        WHERE (#{action} IS NULL OR a.action=#{action})
          AND (#{type} IS NULL OR a.target_type=#{type})
          AND (#{actor}='' OR a.actor_id=#{actor}) AND (#{target}='' OR a.target_id=#{target})
          AND (a.created_at<#{at} OR (a.created_at=#{at} AND a.id<#{after}))
        ORDER BY a.created_at DESC,a.id DESC LIMIT #{limit}
        """)
    List<AdminAuditRow> page(@Param("action") String action, @Param("type") String type,
            @Param("actor") String actor, @Param("target") String target,
            @Param("at") long at, @Param("after") String after, @Param("limit") int limit);
}
