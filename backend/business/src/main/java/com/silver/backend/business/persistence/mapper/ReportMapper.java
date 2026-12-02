package com.silver.backend.business.persistence.mapper;

import com.silver.backend.business.persistence.ReportRow;
import org.apache.ibatis.annotations.*;
import java.util.List;

@Mapper
public interface ReportMapper {
    @Select("SELECT * FROM reports WHERE id=#{id}")
    ReportRow get(@Param("id") String id);

    @Select("SELECT * FROM reports WHERE pending_key=#{key}")
    ReportRow pending(@Param("key") String key);

    @Insert("""
        INSERT INTO reports(id,reporter_id,target_type,target_id,work_id,reason,status,pending_key,created_at)
        VALUES(#{row.id},#{row.reporterId},#{row.targetType},#{row.targetId},#{row.workId},
            #{row.reason},#{row.status},#{row.pendingKey},#{row.createdAt})
    """)
    void insert(@Param("row") ReportRow row);

    @Select("""
        SELECT * FROM reports WHERE (#{reporter} IS NULL OR reporter_id=#{reporter})
          AND (#{status} IS NULL OR status=#{status}) AND (#{type} IS NULL OR target_type=#{type})
          AND (created_at<#{at} OR (created_at=#{at} AND id<#{after}))
        ORDER BY created_at DESC,id DESC LIMIT #{limit}
    """)
    List<ReportRow> page(@Param("reporter") String reporter, @Param("status") String status,
            @Param("type") String type, @Param("at") long at, @Param("after") String after,
            @Param("limit") int limit);

    @Update("""
        UPDATE reports SET status=#{row.status},pending_key=NULL,decision=#{row.decision},
            resolution=#{row.resolution},handled_by=#{row.handledBy},handled_at=#{row.handledAt}
        WHERE id=#{row.id} AND status='PENDING'
    """)
    int finish(@Param("row") ReportRow row);
}
