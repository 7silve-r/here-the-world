package com.silver.backend.business.persistence;

import lombok.Data;
import java.time.LocalDate;

@Data
public class VisitDayRow {
    private LocalDate visitDate;
    private long visitors;
}
