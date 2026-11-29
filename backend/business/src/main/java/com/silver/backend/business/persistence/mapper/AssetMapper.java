package com.silver.backend.business.persistence.mapper;

import com.silver.backend.business.persistence.AssetRow;
import com.silver.backend.business.persistence.UploadRow;
import org.apache.ibatis.annotations.*;
import java.util.List;

@Mapper
public interface AssetMapper {

    @Select("""
        SELECT * FROM uploads WHERE expires_at<=#{now} AND state IN ('CREATED','RECEIVING','UPLOADED')
        ORDER BY expires_at,id LIMIT #{limit}
    """)
    List<UploadRow> expiredUploads(@Param("now") long now, @Param("limit") int limit);

    @Select("""
        SELECT COUNT(*) FROM uploads WHERE asset_id=#{asset} AND expires_at>#{now}
          AND state IN ('CREATED','RECEIVING','UPLOADED')
    """)
    long activeUploads(@Param("asset") String asset, @Param("now") long now);

    @Select("""
        SELECT COUNT(*) FROM works w WHERE w.cover_asset_id=#{asset}
          OR EXISTS(SELECT 1 FROM work_assets wa WHERE wa.work_id=w.id AND wa.asset_id=#{asset})
    """)
    long workReferences(@Param("asset") String asset);

    @Select("""
        SELECT a.* FROM assets a WHERE a.created_at<#{before} AND a.cleaned_at IS NULL
          AND (a.storage_key IS NOT NULL OR a.playback_key IS NOT NULL OR a.thumbnail_key IS NOT NULL)
          AND a.status<>'PROCESSING'
          AND NOT EXISTS(SELECT 1 FROM uploads u WHERE u.asset_id=a.id AND u.expires_at>#{now}
                         AND u.state IN ('CREATED','RECEIVING','UPLOADED'))
          AND NOT EXISTS(SELECT 1 FROM users u WHERE u.avatar_asset_id=a.id)
          AND NOT EXISTS(SELECT 1 FROM works w WHERE w.cover_asset_id=a.id)
          AND NOT EXISTS(SELECT 1 FROM work_assets wa WHERE wa.asset_id=a.id)
        ORDER BY a.created_at,a.id LIMIT #{limit}
    """)
    List<AssetRow> orphanAssets(
            @Param("before") long before, @Param("now") long now, @Param("limit") int limit);

    @Select("""
        SELECT * FROM uploads WHERE state IN ('COMPLETED','CANCELLED','EXPIRED') AND finished_at<#{before}
        ORDER BY finished_at,id LIMIT #{limit}
    """)
    List<UploadRow> finishedUploads(@Param("before") long before, @Param("limit") int limit);

    @Delete("""
        DELETE FROM uploads WHERE id=#{id} AND state IN ('COMPLETED','CANCELLED','EXPIRED')
          AND finished_at<#{before}
    """)
    int deleteFinishedUpload(@Param("id") String id, @Param("before") long before);

    @Select("SELECT COUNT(*) FROM uploads WHERE asset_id=#{asset}")
    long uploadReferences(@Param("asset") String asset);

    @Select("""
        SELECT a.* FROM assets a WHERE a.cleaned_at<#{before} AND a.status<>'PROCESSING'
          AND a.storage_key IS NULL AND a.playback_key IS NULL AND a.thumbnail_key IS NULL
          AND NOT EXISTS(SELECT 1 FROM uploads u WHERE u.asset_id=a.id)
          AND NOT EXISTS(SELECT 1 FROM users u WHERE u.avatar_asset_id=a.id)
          AND NOT EXISTS(SELECT 1 FROM works w WHERE w.cover_asset_id=a.id)
          AND NOT EXISTS(SELECT 1 FROM work_assets wa WHERE wa.asset_id=a.id)
        ORDER BY a.cleaned_at,a.id LIMIT #{limit}
    """)
    List<AssetRow> cleanedAssets(@Param("before") long before, @Param("limit") int limit);

    @Delete("""
        DELETE FROM assets WHERE id=#{id} AND cleaned_at<#{before} AND status<>'PROCESSING'
          AND storage_key IS NULL AND playback_key IS NULL AND thumbnail_key IS NULL
          AND NOT EXISTS(SELECT 1 FROM uploads WHERE asset_id=#{id})
          AND NOT EXISTS(SELECT 1 FROM users WHERE avatar_asset_id=#{id})
          AND NOT EXISTS(SELECT 1 FROM works WHERE cover_asset_id=#{id})
          AND NOT EXISTS(SELECT 1 FROM work_assets WHERE asset_id=#{id})
    """)
    int deleteCleanedAsset(@Param("id") String id, @Param("before") long before);

    @Select("SELECT * FROM assets WHERE id=#{id}")
    AssetRow asset(@Param("id") String id);

    @Select("SELECT COUNT(*) FROM users WHERE avatar_asset_id=#{id}")
    long avatarReferences(@Param("id") String id);

    @Select("""
        SELECT COUNT(*) 
        FROM works AS w 
        WHERE w.status='PUBLISHED' AND (w.cover_asset_id=#{id}
            OR EXISTS (
                   SELECT 1
                   FROM work_assets wa
                   WHERE wa.work_id = w.id
                     AND wa.asset_id = #{id}))
    """)
    long publicWorkReferences(@Param("id") String id);

    @Insert("""
        INSERT INTO 
            assets(id,owner_id,purpose,
                   media_type,status,mime_type,
                   storage_key,playback_key,thumbnail_key,
                   failure_code,size_bytes,created_at,
                   width,height,duration_ms)
            VALUES(#{row.id},#{row.ownerId},#{row.purpose},
                   #{row.mediaType},#{row.status},#{row.mimeType},
                   #{row.storageKey},#{row.playbackKey},#{row.thumbnailKey},
                   #{row.failureCode},#{row.sizeBytes},#{row.createdAt},
                   #{row.width},#{row.height},#{row.durationMs})
    """)
    void insertAsset(@Param("row") AssetRow row);

    @Insert("""
        INSERT INTO 
            uploads(id,asset_id,owner_id,state,
                    expires_at,created_at,expected_size)
            VALUES(#{row.id},#{row.assetId},#{row.ownerId},#{row.state},
                   #{row.expiresAt},#{row.createdAt},#{row.expectedSize})
    """)
    void insertUpload(@Param("row") UploadRow row);

    @Select("SELECT * FROM uploads WHERE id=#{id}")
    UploadRow upload(@Param("id") String id);

    @Update("UPDATE uploads SET state=#{row.state},finished_at=#{row.finishedAt} WHERE id=#{row.id}")
    void updateUpload(@Param("row") UploadRow row);

    @Update("""
        UPDATE assets 
        SET status=#{row.status},mime_type=#{row.mimeType},storage_key=#{row.storageKey},
            playback_key=#{row.playbackKey},thumbnail_key=#{row.thumbnailKey},failure_code=#{row.failureCode},
            size_bytes=#{row.sizeBytes},width=#{row.width},height=#{row.height},
            duration_ms=#{row.durationMs},cleaned_at=#{row.cleanedAt}
        WHERE id=#{row.id}
    """)
    void updateAsset(@Param("row") AssetRow row);
}
