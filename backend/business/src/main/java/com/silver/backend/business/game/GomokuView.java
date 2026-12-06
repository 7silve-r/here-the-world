package com.silver.backend.business.game;

import java.util.List;

public record GomokuView(
        String id,
        String visibility,
        String inviteCode,
        String status,
        Player black,
        Player white,
        String yourStone,
        String turn,
        String winnerId,
        String endReason,
        long version,
        String deadlineAt,
        List<Move> moves,
        List<Cell> winningLine) {
    public record Player(String id, String username, String displayName, String role) {}

    public record Move(int number, int row, int column, String stone) {}

    public record Cell(int row, int column) {}

    public record Current(GomokuView room) {}

    public record Join(String code) {}

    public record Place(int row, int column, long version, String requestId) {}

    public record Connection(String ticket, int expiresIn) {}
}
