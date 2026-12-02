package com.silver.backend.business.search;

import com.silver.backend.business.Views;
import com.silver.backend.business.dto.WorkPage;
import com.silver.backend.business.feed.Pages;
import com.silver.backend.business.persistence.mapper.WorkMapper;
import com.silver.backend.common.ApiException;
import com.silver.backend.common.Values;
import com.silver.backend.common.Viewer;
import com.silver.backend.infrastructure.JsonCodec;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import java.util.List;
import java.util.Objects;
import java.util.Set;

@Service
public class SearchService {
    @Autowired private WorkMapper mapper;
    @Autowired private Views views;
    @Autowired private Pages pages;
    @Autowired private JsonCodec json;

    public WorkPage search(Viewer viewer, String input, String kind, String cursor, Integer requested) {
        String query = Objects.toString(input, "").strip();
        if (Values.length(query) > 100) throw new ApiException(400, "BAD_REQUEST", "搜索内容不能超过100个字符");
        String selected = kind == null || kind.isEmpty() ? null : kind;
        if (selected != null && !Set.of("TEXT", "IMAGE", "VIDEO", "AUDIO", "MUSIC_LINK").contains(selected)) {
            throw new ApiException(400, "BAD_REQUEST", "作品类型无效");
        }
        int limit = pages.limit(requested);
        String filter = json.write(List.of(query, Objects.toString(selected, "")));
        var position = pages.position(cursor, "/works", filter, false);
        var rows = mapper.search(query, selected, position.time(), position.id(), limit + 1);
        boolean more = rows.size() > limit;
        if (more) rows = rows.subList(0, limit);
        String next = null;
        if (more) {
            var last = rows.get(rows.size() - 1);
            next = pages.cursor("/works", filter, last.getPublishedAt(), last.getId());
        }
        return new WorkPage(rows.stream().map(row -> views.card(row, viewer)).toList(), next, more);
    }
}
