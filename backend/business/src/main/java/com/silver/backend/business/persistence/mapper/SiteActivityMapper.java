package com.silver.backend.business.persistence.mapper;

import com.silver.backend.business.persistence.VisitDayRow;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import java.time.LocalDate;
import java.util.List;

@Mapper
public interface SiteActivityMapper {
    @Insert("""
        INSERT INTO daily_visits(visit_date,visitor_hash) VALUES(#{date},#{hash})
        ON DUPLICATE KEY UPDATE visitor_hash=visitor_hash
    """)
    void visit(@Param("date") LocalDate date, @Param("hash") String hash);

    @Select("""
        SELECT visit_date,COUNT(*) AS visitors FROM daily_visits
        WHERE visit_date BETWEEN #{start} AND #{end}
        GROUP BY visit_date ORDER BY visit_date
    """)
    List<VisitDayRow> days(@Param("start") LocalDate start, @Param("end") LocalDate end);
}
