package com.silver.backend;

import static org.junit.jupiter.api.Assertions.*;

import com.silver.backend.business.game.GomokuRules;
import com.silver.backend.business.persistence.GomokuMoveRow;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;

class GomokuRulesTest {
    @Test
    void detectsFourDirections() {
        for (int[] d : new int[][] {{0, 1}, {1, 0}, {1, 1}, {1, -1}}) {
            var moves = new ArrayList<GomokuMoveRow>();
            for (int i = 0; i < 5; i++) {
                var move = new GomokuMoveRow();
                move.setNumber(i * 2 + 1);
                move.setRowIndex(7 + d[0] * i);
                move.setColumnIndex(7 + d[1] * i);
                moves.add(move);
            }
            assertEquals(5, GomokuRules.winningLine(moves).size());
        }
    }

    @Test
    void handlesGapsAndBoardEdges() {
        var moves = new ArrayList<GomokuMoveRow>();
        for (int i : new int[] {0, 1, 2, 4, 5}) {
            var move = new GomokuMoveRow();
            move.setNumber(1);
            move.setRowIndex(0);
            move.setColumnIndex(i);
            moves.add(move);
        }
        assertTrue(GomokuRules.winningLine(moves).isEmpty());
        var bridge = new GomokuMoveRow();
        bridge.setNumber(3);
        bridge.setRowIndex(0);
        bridge.setColumnIndex(3);
        moves.add(bridge);
        assertEquals(6, GomokuRules.winningLine(moves).size());
        assertTrue(GomokuRules.inside(0, 0));
        assertTrue(GomokuRules.inside(14, 14));
        assertFalse(GomokuRules.inside(-1, 3));
        assertFalse(GomokuRules.inside(15, 3));
    }
}
