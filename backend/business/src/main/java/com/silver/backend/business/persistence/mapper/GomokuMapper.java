package com.silver.backend.business.persistence.mapper;

import com.silver.backend.business.persistence.GomokuMoveRow;
import com.silver.backend.business.persistence.GomokuRoomRow;

import org.apache.ibatis.annotations.*;

import java.util.List;

@Mapper
public interface GomokuMapper {
    @Select("SELECT * FROM gomoku_rooms WHERE id=#{id}")
    GomokuRoomRow get(@Param("id") String id);

    @Select("SELECT * FROM gomoku_rooms WHERE invite_code=#{code}")
    GomokuRoomRow invitation(@Param("code") String code);

    @Select(
            """
            SELECT * FROM gomoku_rooms WHERE (black_user_id=#{user} OR white_user_id=#{user})
              AND status IN ('WAITING','PLAYING') AND deadline_at>#{now}
            ORDER BY created_at DESC,id DESC LIMIT 1
            """)
    GomokuRoomRow current(@Param("user") String user, @Param("now") long now);

    @Select(
            """
            SELECT * FROM gomoku_rooms WHERE visibility='PUBLIC' AND status='WAITING'
              AND black_user_id<>#{user} AND deadline_at>#{now}
            ORDER BY created_at,id LIMIT 1
            """)
    GomokuRoomRow waiting(@Param("user") String user, @Param("now") long now);

    @Insert(
            """
            INSERT INTO gomoku_rooms(id,visibility,invite_code,black_user_id,status,version,
                created_at,updated_at,deadline_at)
            VALUES(#{id},#{visibility},#{inviteCode},#{blackUserId},#{status},#{version},
                #{createdAt},#{updatedAt},#{deadlineAt})
            """)
    void insert(GomokuRoomRow row);

    @Update(
            """
            UPDATE gomoku_rooms SET white_user_id=#{whiteUserId},status=#{status},
                winner_id=#{winnerId},end_reason=#{endReason},move_count=#{moveCount},
                version=#{version},updated_at=#{updatedAt},deadline_at=#{deadlineAt} WHERE id=#{id}
            """)
    void update(GomokuRoomRow row);

    @Select("SELECT * FROM gomoku_moves WHERE room_id=#{room} ORDER BY number")
    List<GomokuMoveRow> moves(@Param("room") String room);

    @Select("SELECT * FROM gomoku_moves WHERE room_id=#{room} AND request_id=#{request}")
    GomokuMoveRow replay(@Param("room") String room, @Param("request") String request);

    @Insert(
            """
            INSERT INTO gomoku_moves(room_id,number,row_index,column_index,user_id,request_id,created_at)
            VALUES(#{roomId},#{number},#{rowIndex},#{columnIndex},#{userId},#{requestId},#{createdAt})
            """)
    void move(GomokuMoveRow row);

    @Select(
            """
            SELECT id FROM gomoku_rooms WHERE status IN ('WAITING','PLAYING') AND deadline_at<=#{now}
            ORDER BY deadline_at,id LIMIT 100
            """)
    List<String> expired(@Param("now") long now);

    @Select(
            """
            SELECT id FROM gomoku_rooms WHERE status IN ('FINISHED','CANCELLED') AND updated_at<#{before}
            ORDER BY updated_at,id LIMIT 100
            """)
    List<String> stale(@Param("before") long before);

    @Delete(
            """
            DELETE FROM gomoku_rooms WHERE id=#{id} AND status IN ('FINISHED','CANCELLED')
              AND updated_at<#{before}
            """)
    void delete(@Param("id") String id, @Param("before") long before);
}
