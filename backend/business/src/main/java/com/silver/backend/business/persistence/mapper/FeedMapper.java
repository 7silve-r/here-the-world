package com.silver.backend.business.persistence.mapper;

import com.silver.backend.business.persistence.FeedItemRow;
import com.silver.backend.business.persistence.FeedRow;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

@Mapper
public interface FeedMapper {
    @Select("""
        SELECT id FROM feed_sessions WHERE expires_at<=#{now}
        ORDER BY expires_at,id LIMIT #{limit}
    """)
    List<String> expiredSessions(@Param("now") long now, @Param("limit") int limit);

    @Select("SELECT * FROM feed_sessions WHERE id=#{id} FOR UPDATE")
    FeedRow lockedSession(@Param("id") String id);

    @Delete("DELETE FROM feed_items WHERE session_id=#{session}")
    int deleteItems(@Param("session") String session);

    @Delete("DELETE FROM feed_sessions WHERE id=#{session} AND expires_at<=#{now}")
    int deleteExpiredSession(@Param("session") String session, @Param("now") long now);

    @Insert("INSERT INTO feed_sessions(id,cutoff,expires_at) VALUES(#{row.id},#{row.cutoff},#{row.expiresAt})")
    void insert(@Param("row") FeedRow row);

    @Insert("""
        INSERT INTO feed_items(session_id,position,work_id)
        SELECT #{session}, ROW_NUMBER() OVER (ORDER BY published_at DESC,id DESC)-1, id
        FROM works WHERE status='PUBLISHED' AND published_at<=#{cutoff}
          AND (#{featured}=FALSE OR featured=TRUE)
    """)
    void snapshot(@Param("session") String session, @Param("cutoff") long cutoff,
                  @Param("featured") boolean featured);

    @Insert("INSERT INTO feed_items(session_id,position,work_id) VALUES(#{session},#{position},#{work})")
    void item(
            @Param("session") String session,
            @Param("position") long position,
            @Param("work") String work);

    @Select("SELECT * FROM feed_sessions WHERE id=#{id}")
    FeedRow get(@Param("id") String id);

    @Select("""
        SELECT work_id,position 
        FROM feed_items 
        WHERE session_id=#{session} AND position>#{position}
        ORDER BY position 
        LIMIT #{limit}
    """)
    List<FeedItemRow> page(
            @Param("session") String session,
            @Param("position") long position,
            @Param("limit") int limit);
}
