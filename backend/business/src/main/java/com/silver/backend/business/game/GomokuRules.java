package com.silver.backend.business.game;

import com.silver.backend.business.persistence.GomokuMoveRow;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public final class GomokuRules {
    public static final int SIZE = 15;

    private GomokuRules() {}

    public static boolean inside(int row, int column) {
        return row >= 0 && row < SIZE && column >= 0 && column < SIZE;
    }

    public static List<GomokuView.Cell> winningLine(List<GomokuMoveRow> moves) {
        if (moves.isEmpty()) return List.of();
        int[][] board = new int[SIZE][SIZE];
        for (var move : moves)
            board[move.getRowIndex()][move.getColumnIndex()] = (move.getNumber() % 2 == 1) ? 1 : 2;
        var last = moves.get(moves.size() - 1);
        int row = last.getRowIndex(), column = last.getColumnIndex(), stone = board[row][column];
        for (int[] direction : new int[][] {{0, 1}, {1, 0}, {1, 1}, {1, -1}}) {
            var line = new ArrayList<GomokuView.Cell>();
            int dr = direction[0], dc = direction[1];
            for (int r = row - dr, c = column - dc;
                    inside(r, c) && board[r][c] == stone;
                    r -= dr, c -= dc) line.add(new GomokuView.Cell(r, c));
            Collections.reverse(line);
            line.add(new GomokuView.Cell(row, column));
            for (int r = row + dr, c = column + dc;
                    inside(r, c) && board[r][c] == stone;
                    r += dr, c += dc) line.add(new GomokuView.Cell(r, c));
            if (line.size() >= 5) return List.copyOf(line);
        }
        return List.of();
    }
}
