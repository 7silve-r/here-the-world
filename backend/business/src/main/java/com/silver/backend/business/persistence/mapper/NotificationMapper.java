package com.silver.backend.business.persistence.mapper;

import com.silver.backend.business.persistence.NotificationRow;
import org.apache.ibatis.annotations.*;
import java.util.List;

@Mapper
public interface NotificationMapper {
    @Select("SELECT * FROM notifications WHERE id=#{id}")
    NotificationRow get(@Param("id") String id);

    @Select("SELECT * FROM notifications WHERE event_key=#{key}")
    NotificationRow event(@Param("key") String key);

    @Insert("""
        INSERT INTO notifications(id,recipient_id,actor_id,type,work_id,comment_id,report_id,event_key,created_at)
        VALUES(#{row.id},#{row.recipientId},#{row.actorId},#{row.type},#{row.workId},
            #{row.commentId},#{row.reportId},#{row.eventKey},#{row.createdAt})
    """)
    void insert(@Param("row") NotificationRow row);

    @Update("UPDATE notifications SET created_at=#{now},read_at=NULL WHERE id=#{id}")
    void refresh(@Param("id") String id,@Param("now") long now);

    @Select("""
        SELECT * FROM notifications WHERE recipient_id=#{user}
          AND (#{unread}=FALSE OR read_at IS NULL)
          AND (created_at<#{at} OR (created_at=#{at} AND id<#{after}))
        ORDER BY created_at DESC,id DESC LIMIT #{limit}
    """)
    List<NotificationRow> page(@Param("user") String user,@Param("unread") boolean unread,
            @Param("at") long at,@Param("after") String after,@Param("limit") int limit);

    @Select("SELECT COUNT(*) FROM notifications WHERE recipient_id=#{user} AND read_at IS NULL")
    long unread(@Param("user") String user);

    @Update("UPDATE notifications SET read_at=COALESCE(read_at,#{now}) WHERE id=#{id} AND recipient_id=#{user}")
    int read(@Param("id") String id,@Param("user") String user,@Param("now") long now);

    @Update("UPDATE notifications SET read_at=#{now} WHERE recipient_id=#{user} AND read_at IS NULL")
    void readAll(@Param("user") String user,@Param("now") long now);
}
