package com.silver.backend.business.persistence.mapper;

import com.silver.backend.business.persistence.WorkRow;
import org.apache.ibatis.annotations.*;

import java.util.List;

@Mapper
public interface WorkMapper {

    @Select("SELECT COUNT(*) FROM works WHERE owner_id=#{id} AND status='PUBLISHED'")
    long publishedCount(@Param("id") String id);

    @Select("SELECT * FROM works WHERE id=#{id}")
    WorkRow get(@Param("id") String id);

    @Select("SELECT asset_id FROM work_assets WHERE work_id=#{id} ORDER BY position")
    List<String> assets(@Param("id") String id);

    @Insert("""
        INSERT INTO works(id,owner_id,kind,status,version,title,body,
                          cover_asset_id,music_link_id,failure_code,publish_task_id,
                          created_at,updated_at,published_at)
        VALUES(#{row.id},#{row.ownerId},#{row.kind},#{row.status},#{row.version},#{row.title},#{row.body},
               #{row.coverAssetId},#{row.musicLinkId},#{row.failureCode},#{row.publishTaskId},
               #{row.createdAt},#{row.updatedAt},#{row.publishedAt})
    """)
    void insert(@Param("row") WorkRow row);

    @Delete("DELETE FROM work_assets WHERE work_id=#{id}")
    void clearAssets(@Param("id") String id);

    @Insert("INSERT INTO work_assets(work_id,asset_id,position) VALUES(#{work},#{asset},#{position})")
    void bind(@Param("work") String work, @Param("asset") String asset, @Param("position") int position);

    @Update("""
        UPDATE works
        SET status=#{row.status},version=#{row.version},title=#{row.title},
            body=#{row.body},cover_asset_id=#{row.coverAssetId},music_link_id=#{row.musicLinkId},
            failure_code=#{row.failureCode},publish_task_id=#{row.publishTaskId},
            updated_at=#{row.updatedAt},published_at=#{row.publishedAt}
        WHERE id=#{row.id} AND version=#{expected}
    """)
    int update(@Param("row") WorkRow row, @Param("expected") long expected);

    @Update("""
        UPDATE works SET title=#{row.title},body=#{row.body},
            version=#{row.version},updated_at=#{row.updatedAt}
        WHERE id=#{row.id} AND version=#{expected} AND status='PUBLISHED'
    """)
    int updateContent(@Param("row") WorkRow row, @Param("expected") long expected);

    @Update("""
        UPDATE works SET featured=#{featured},version=version+1,updated_at=#{now}
        WHERE id=#{id} AND version=#{expected} AND status='PUBLISHED'
    """)
    int feature(@Param("id") String id, @Param("featured") boolean featured,
                @Param("expected") long expected, @Param("now") long now);

    @Delete("DELETE FROM work_likes WHERE work_id=#{id}")
    void deleteLikes(@Param("id") String id);

    @Delete("DELETE FROM bookmarks WHERE work_id=#{id}")
    void deleteBookmarks(@Param("id") String id);

    @Delete("DELETE FROM comments WHERE work_id=#{id}")
    void deleteComments(@Param("id") String id);

    @Delete("DELETE FROM works WHERE id=#{id} AND version=#{expected}")
    int delete(@Param("id") String id, @Param("expected") long expected);

    @Select("""
        SELECT * FROM works 
                 WHERE owner_id=#{owner} 
                   AND (#{status} IS NULL OR status=#{status}) 
                   AND (created_at<#{at} OR (created_at=#{at} AND id<#{after})) 
                 ORDER BY created_at DESC,id DESC 
                                             LIMIT #{limit}
    """)
    List<WorkRow> mine(
            @Param("owner") String owner,
            @Param("status") String status,
            @Param("at") long at,
            @Param("after") String after,
            @Param("limit") int limit);

    @Select("""
        SELECT * FROM works 
                 WHERE owner_id=#{owner} 
                   AND status='PUBLISHED' 
                   AND (published_at<#{at} OR (published_at=#{at} AND id<#{after})) 
                 ORDER BY published_at DESC,id DESC 
                                               LIMIT #{limit}
    """)
    List<WorkRow> published(
            @Param("owner") String owner,
            @Param("at") long at,
            @Param("after") String after,
            @Param("limit") int limit);

    @Select("""
        SELECT * FROM works WHERE status='PUBLISHED'
          AND (#{q}='' OR LOCATE(LOWER(#{q}),LOWER(title))>0
              OR LOCATE(LOWER(#{q}),LOWER(body))>0)
          AND (#{kind} IS NULL OR kind=#{kind})
          AND (published_at<#{at} OR (published_at=#{at} AND id<#{after}))
        ORDER BY published_at DESC,id DESC LIMIT #{limit}
    """)
    List<WorkRow> search(@Param("q") String q, @Param("kind") String kind,
            @Param("at") long at, @Param("after") String after, @Param("limit") int limit);

}
