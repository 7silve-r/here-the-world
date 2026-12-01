package com.silver.backend;

import com.silver.backend.business.system.SiteActivityService;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class SiteActivityConcurrencyIT extends MysqlTestSupport {
    @Test
    void sharesVisitorAcrossInstances() throws Exception {
        var a = first.getBean(SiteActivityService.class);
        var b = second.getBean(SiteActivityService.class);
        String cookie = a.visit(null).cookie();
        race(() -> a.visit(cookie).date(), () -> b.visit(cookie).date());
        assertEquals(1, a.activity().todayVisitors());
        assertEquals(a.activity(), b.activity());
        b.visit(null);
        assertEquals(2, a.activity().todayVisitors());
    }
}
