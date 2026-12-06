package com.silver.backend.business.persistence;

import lombok.Data;

@Data
public class GomokuRoomRow {
    private String id,
            visibility,
            inviteCode,
            blackUserId,
            whiteUserId,
            status,
            winnerId,
            endReason;
    private int moveCount;
    private long version, createdAt, updatedAt, deadlineAt;
}
