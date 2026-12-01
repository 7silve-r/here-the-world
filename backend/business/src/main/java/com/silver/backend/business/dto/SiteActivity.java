package com.silver.backend.business.dto;

import java.util.List;

public record SiteActivity(String timezone, String today, long todayVisitors, List<Day> days) {
    public record Day(String date, long visitors) {}
}
