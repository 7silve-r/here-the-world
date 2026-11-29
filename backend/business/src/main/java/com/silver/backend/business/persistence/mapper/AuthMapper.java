package com.silver.backend.business.persistence.mapper;

import com.silver.backend.business.persistence.CodeRow;
import com.silver.backend.business.persistence.ResetRow;
import com.silver.backend.business.persistence.SessionRow;
import com.silver.backend.business.persistence.UserRow;
import org.apache.ibatis.annotations.*;
import java.util.List;

@Mapper
public interface AuthMapper {
    @Select("SELECT * FROM sessions WHERE id=#{id}")
    SessionRow session(@Param("id") String id);

    @Select("SELECT * FROM users WHERE email=#{email}")
    UserRow email(@Param("email") String email);

    @Select("SELECT * FROM users WHERE username=#{username}")
    UserRow username(@Param("username") String username);

    @Insert("""
        INSERT INTO 
            users(id,email,username,password_hash,display_name,bio,
                  avatar_asset_id,email_verified,theme,motion,auto_play_media,created_at)
        VALUES (#{user.id},#{user.email},#{user.username},#{user.passwordHash},#{user.displayName},#{user.bio},
                #{user.avatarAssetId},#{user.emailVerified},#{user.theme},#{user.motion},#{user.autoPlayMedia},#{user.createdAt})
    """)
    void insertUser(@Param("user") UserRow user);

    @Select("SELECT * FROM verification_codes WHERE user_id=#{id}")
    CodeRow code(@Param("id") String id);

    @Delete("DELETE FROM verification_codes WHERE user_id=#{id}")
    void deleteCode(@Param("id") String id);

    @Insert("""
        INSERT INTO 
            verification_codes(user_id,code_hash,expires_at,sent_at,attempts)
        VALUES (#{row.userId},#{row.codeHash},#{row.expiresAt},#{row.sentAt},#{row.attempts})
    """)
    void insertCode(@Param("row") CodeRow row);

    @Select("SELECT * FROM users WHERE id=#{id}")
    UserRow user(@Param("id") String id);

    @Update("UPDATE verification_codes SET attempts=attempts+1 WHERE user_id=#{id}")
    void attempt(@Param("id") String id);

    @Update("""
        UPDATE users 
        SET password_hash=#{user.passwordHash},display_name=#{user.displayName},bio=#{user.bio},
            avatar_asset_id=#{user.avatarAssetId},email_verified=#{user.emailVerified},theme=#{user.theme},
            motion=#{user.motion},auto_play_media=#{user.autoPlayMedia}
        WHERE id=#{user.id}
    """)
    void updateUser(@Param("user") UserRow user);

    @Insert("""
        INSERT INTO sessions(id,user_id,refresh_hash,expires_at,created_at,revoked)
        VALUES(#{row.id},#{row.userId},#{row.refreshHash},#{row.expiresAt},#{row.createdAt},#{row.revoked})
    """)
    void insertSession(@Param("row") SessionRow row);

    @Select("SELECT * FROM sessions WHERE refresh_hash=#{hash}")
    SessionRow refresh(@Param("hash") String hash);

    @Update("UPDATE sessions SET refresh_hash=#{row.refreshHash},revoked=#{row.revoked} WHERE id=#{row.id}")
    void updateSession(@Param("row") SessionRow row);

    @Update("UPDATE password_resets SET consumed=TRUE WHERE user_id=#{id}")
    void consumeResets(@Param("id") String id);

    @Insert("""
        INSERT INTO password_resets(token_hash,user_id,expires_at,consumed)
        VALUES(#{row.tokenHash},#{row.userId},#{row.expiresAt},#{row.consumed})
    """)
    void insertReset(@Param("row") ResetRow row);

    @Select("SELECT * FROM password_resets WHERE token_hash=#{hash}")
    ResetRow reset(@Param("hash") String hash);

    @Update("UPDATE sessions SET revoked=TRUE WHERE user_id=#{id}")
    void revokeAll(@Param("id") String id);

    @Select("""
        SELECT * FROM sessions WHERE expires_at<#{before}
        ORDER BY expires_at,id LIMIT #{limit}
    """)
    List<SessionRow> staleSessions(@Param("before") long before, @Param("limit") int limit);

    @Delete("DELETE FROM sessions WHERE id=#{id} AND expires_at<#{before}")
    int deleteExpiredSession(@Param("id") String id, @Param("before") long before);

    @Select("""
        SELECT * FROM verification_codes WHERE expires_at<#{before}
        ORDER BY expires_at,user_id LIMIT #{limit}
    """)
    List<CodeRow> staleCodes(@Param("before") long before, @Param("limit") int limit);

    @Delete("DELETE FROM verification_codes WHERE user_id=#{user} AND expires_at<#{before}")
    int deleteExpiredCode(@Param("user") String user, @Param("before") long before);

    @Select("""
        SELECT * FROM password_resets WHERE expires_at<#{before}
        ORDER BY expires_at,token_hash LIMIT #{limit}
    """)
    List<ResetRow> staleResets(@Param("before") long before, @Param("limit") int limit);

    @Delete("DELETE FROM password_resets WHERE token_hash=#{hash} AND expires_at<#{before}")
    int deleteExpiredReset(@Param("hash") String hash, @Param("before") long before);
}
