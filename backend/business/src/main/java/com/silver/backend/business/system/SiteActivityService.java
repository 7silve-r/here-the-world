package com.silver.backend.business.system;

import com.silver.backend.business.dto.SiteActivity;
import com.silver.backend.business.persistence.mapper.SiteActivityMapper;
import com.silver.backend.common.ApiException;
import com.silver.backend.common.Values;
import com.silver.backend.infrastructure.Crypto;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;

@Service
public class SiteActivityService {
    private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");
    private static final long COOKIE_TTL = 30L * 86_400_000;
    private final SiteActivityMapper mapper;
    private final Crypto crypto;
    private final Clock clock;

    @Autowired
    public SiteActivityService(SiteActivityMapper mapper, Crypto crypto) {
        this(mapper, crypto, Clock.systemUTC());
    }

    public SiteActivityService(SiteActivityMapper mapper, Crypto crypto, Clock clock) {
        this.mapper = mapper;
        this.crypto = crypto;
        this.clock = clock;
    }

    public record Receipt(String date, String cookie) {}

    public Receipt visit(String cookie) {
        LocalDate today = LocalDate.now(clock.withZone(ZONE));
        String visitor = visitor(cookie);
        // One atomic statement handles retries and concurrent visits from multiple instances.
        mapper.visit(today, crypto.keyedDigest("site-visitor", today + ":" + visitor));
        return new Receipt(today.toString(), crypto.ticket(
                "site-visitor", Values.map("visitor", visitor), COOKIE_TTL));
    }

    public SiteActivity activity() {
        LocalDate today = LocalDate.now(clock.withZone(ZONE));
        LocalDate start = today.minusDays(29);
        var counts = new HashMap<LocalDate, Long>();
        for (var row : mapper.days(start, today)) {
            counts.put(row.getVisitDate(), row.getVisitors());
        }
        var days = new ArrayList<SiteActivity.Day>();
        for (LocalDate day = start; !day.isAfter(today); day = day.plusDays(1)) {
            days.add(new SiteActivity.Day(day.toString(), counts.getOrDefault(day, 0L)));
        }
        return new SiteActivity(ZONE.getId(), today.toString(), counts.getOrDefault(today, 0L), days);
    }

    private String visitor(String cookie) {
        if (cookie != null && cookie.length() <= 1000) {
            try {
                Object visitor = crypto.open("site-visitor", cookie, "VISITOR_INVALID").get("visitor");
                if (visitor instanceof String id && id.matches("[A-Za-z0-9_-]{43}")) return id;
            } catch (ApiException ignored) {
                // Expired or modified analytics cookies start a new anonymous browser identity.
            }
        }
        return crypto.randomToken();
    }
}
