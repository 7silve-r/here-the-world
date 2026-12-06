package com.silver.backend;

import static org.junit.jupiter.api.Assertions.*;

import com.silver.backend.business.game.GomokuService;
import com.silver.backend.business.game.GomokuView;
import com.silver.backend.common.ApiException;
import com.silver.backend.common.Values;
import com.silver.backend.common.Viewer;

import org.junit.jupiter.api.Test;

class GomokuConcurrencyIT extends MysqlTestSupport {
    @Test
    void matchesAcrossInstances() throws Exception {
        var a = new Viewer(user(), null);
        var b = new Viewer(user(), null);
        var ids =
                race(
                        () -> first.getBean(GomokuService.class).quick(a).id(),
                        () -> second.getBean(GomokuService.class).quick(b).id());
        assertEquals(ids.get(0), ids.get(1));
        assertEquals(
                1,
                jdbc.queryForObject(
                        "SELECT COUNT(*) FROM gomoku_rooms WHERE status='PLAYING'", Integer.class));
    }

    @Test
    void serializesJoinsAndDuplicateMoves() throws Exception {
        var a = new Viewer(user(), null);
        var b = new Viewer(user(), null);
        var c = new Viewer(user(), null);
        var left = first.getBean(GomokuService.class);
        var right = second.getBean(GomokuService.class);
        var room = left.invite(a);
        var results =
                race(
                        () -> {
                            try {
                                return left.join(b, room.inviteCode()).id();
                            } catch (ApiException failure) {
                                return failure.code;
                            }
                        },
                        () -> {
                            try {
                                return right.join(c, room.inviteCode()).id();
                            } catch (ApiException failure) {
                                return failure.code;
                            }
                        });
        assertEquals(1, results.stream().filter(room.id()::equals).count());
        var current = left.get(a, room.id());
        var input = new GomokuView.Place(7, 7, current.version(), Values.id());
        race(
                () -> left.place(a, room.id(), input).id(),
                () -> right.place(a, room.id(), input).id());
        assertEquals(
                1,
                jdbc.queryForObject(
                        "SELECT COUNT(*) FROM gomoku_moves WHERE room_id=?",
                        Integer.class,
                        room.id()));
    }
}
