package com.silver.backend.business.persistence.mapper;

import com.silver.backend.business.persistence.UserRow;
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
}
