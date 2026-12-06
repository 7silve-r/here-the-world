package com.silver.backend.business.persistence;

import lombok.Data;

@Data
public class GomokuMoveRow {
    private String roomId, userId, requestId;
    private int number, rowIndex, columnIndex;
    private long createdAt;
}
