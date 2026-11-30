package com.silver.backend.business.persistence.mapper;

import com.silver.backend.business.persistence.UserRow;
import com.silver.backend.business.persistence.WorkRow;
import com.silver.backend.business.persistence.CommentRow;
import org.apache.ibatis.annotations.*;

import java.util.List;

@Mapper
public interface AdminMapper {
    @Select("""
        SELECT * FROM users
        WHERE (#{q}='' OR LOCATE(LOWER(#{q}),LOWER(username))>0
            OR LOCATE(LOWER(#{q}),LOWER(display_name))>0 OR LOCATE(LOWER(#{q}),LOWER(email))>0
            OR id=#{q})
          AND (#{status} IS NULL OR status=#{status})
          AND (#{role} IS NULL OR role=#{role})
          AND (created_at<#{at} OR (created_at=#{at} AND id<#{after}))
        ORDER BY created_at DESC,id DESC LIMIT #{limit}
        """)
    List<UserRow> users(
            @Param("q") String q, @Param("status") String status, @Param("role") String role,
            @Param("at") long at, @Param("after") String after, @Param("limit") int limit);

    @Update("UPDATE users SET status=#{status} WHERE id=#{id}")
    int status(@Param("id") String id, @Param("status") String status);

    @Select("""
        SELECT * FROM works WHERE status='PUBLISHED'
          AND (#{q}='' OR id=#{q} OR LOCATE(LOWER(#{q}),LOWER(title))>0)
          AND (#{owner}='' OR owner_id=#{owner})
          AND (published_at<#{at} OR (published_at=#{at} AND id<#{after}))
        ORDER BY published_at DESC,id DESC LIMIT #{limit}
        """)
    List<WorkRow> publicWorks(@Param("q") String q, @Param("owner") String owner,
            @Param("at") long at, @Param("after") String after, @Param("limit") int limit);

    @Select("""
        SELECT c.* FROM comments c JOIN works w ON w.id=c.work_id
        WHERE w.status='PUBLISHED'
          AND (#{q}='' OR c.id=#{q} OR LOCATE(LOWER(#{q}),LOWER(c.body))>0)
          AND (#{work}='' OR c.work_id=#{work}) AND (#{user}='' OR c.user_id=#{user})
          AND (c.created_at<#{at} OR (c.created_at=#{at} AND c.id<#{after}))
        ORDER BY c.created_at DESC,c.id DESC LIMIT #{limit}
        """)
    List<CommentRow> publicComments(@Param("q") String q, @Param("work") String work,
            @Param("user") String user, @Param("at") long at,
            @Param("after") String after, @Param("limit") int limit);
}
