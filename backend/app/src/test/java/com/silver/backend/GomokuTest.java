package com.silver.backend;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

import com.silver.backend.business.game.GomokuService;
import com.silver.backend.business.game.GomokuView;
import com.silver.backend.common.ApiException;
import com.silver.backend.common.Values;
import com.silver.backend.common.Viewer;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.util.List;
import java.util.Map;
import java.util.concurrent.*;

class GomokuTest extends AdminTestSupport {
    @Autowired private GomokuService games;

    @BeforeEach
    void clearGames() {
        jdbc.update("DELETE FROM gomoku_moves");
        jdbc.update("DELETE FROM gomoku_rooms");
    }

    private Viewer player() {
        return new Viewer(account("USER").getId(), null);
    }

    private GomokuView.Place move(int row, int column, long version) {
        return new GomokuView.Place(row, column, version, Values.id());
    }

    @Test
    void separatesPublicAndInvitationRooms() {
        var a = player();
        var b = player();
        var c = player();
        var d = player();
        var invitation = games.invite(a);
        assertEquals("WAITING", invitation.status());
        assertNotNull(invitation.inviteCode());
        var quick = games.quick(b);
        assertNotEquals(invitation.id(), quick.id());
        assertEquals(quick.id(), games.quick(c).id());
        assertEquals("PLAYING", games.get(b, quick.id()).status());
        var joined = games.join(d, " " + invitation.inviteCode().toLowerCase() + " ");
        assertEquals(invitation.id(), joined.id());
        assertEquals("WHITE", joined.yourStone());
        assertEquals(joined.id(), games.join(d, invitation.inviteCode()).id());
        assertEquals(joined.id(), games.current(d).room().id());
        assertEquals(
                409,
                assertThrows(ApiException.class, () -> games.join(c, invitation.inviteCode()))
                        .status);
        assertEquals(
                404, assertThrows(ApiException.class, () -> games.get(c, invitation.id())).status);
    }

    @Test
    void validatesTurnsVersionsAndReplay() {
        var a = player();
        var b = player();
        var room = games.quick(a);
        room = games.quick(b);
        String id = room.id();
        var first = move(7, 7, room.version());
        assertEquals(
                "GOMOKU_NOT_YOUR_TURN",
                assertThrows(ApiException.class, () -> games.place(b, id, first)).code);
        var next = games.place(a, id, first);
        assertEquals(1, next.moves().size());
        assertEquals(1, games.place(a, id, first).moves().size());
        assertEquals(
                1,
                games.place(
                                a,
                                id,
                                new GomokuView.Place(
                                        first.row(),
                                        first.column(),
                                        first.version(),
                                        first.requestId().toUpperCase()))
                        .moves()
                        .size());
        assertEquals(
                "GOMOKU_MOVE_CONFLICT",
                assertThrows(
                                ApiException.class,
                                () ->
                                        games.place(
                                                a,
                                                id,
                                                new GomokuView.Place(
                                                        7, 8, first.version(), first.requestId())))
                        .code);
        assertEquals(
                "GOMOKU_VERSION_CONFLICT",
                assertThrows(
                                ApiException.class,
                                () -> games.place(b, id, move(8, 8, first.version())))
                        .code);
        long version = next.version();
        assertEquals(
                "GOMOKU_OCCUPIED",
                assertThrows(ApiException.class, () -> games.place(b, id, move(7, 7, version)))
                        .code);
        assertEquals(
                422,
                assertThrows(ApiException.class, () -> games.place(b, id, move(15, 0, version)))
                        .status);
        assertEquals(2, games.place(b, id, move(7, 8, version)).moves().size());
    }

    @Test
    void finishesAndResumesACompleteGame() {
        var a = player();
        var b = player();
        games.quick(a);
        var room = games.quick(b);
        for (int i = 0; i < 4; i++) {
            room = games.place(a, room.id(), move(3, i, room.version()));
            room = games.place(b, room.id(), move(8, i, room.version()));
        }
        var won = games.place(a, room.id(), move(3, 4, room.version()));
        assertEquals("FINISHED", won.status());
        assertEquals(a.userId(), won.winnerId());
        assertEquals(5, won.winningLine().size());
        assertNull(games.current(a).room());
        assertEquals(9, games.get(b, won.id()).moves().size());
        assertEquals(
                "GOMOKU_NOT_PLAYING",
                assertThrows(
                                ApiException.class,
                                () -> games.place(b, won.id(), move(10, 10, won.version())))
                        .code);
        assertEquals(won.version(), games.leave(b, won.id()).version());
    }

    @Test
    void expiresAndCleansRooms() {
        var a = player();
        var b = player();
        var invitation = games.invite(a);
        jdbc.update("UPDATE gomoku_rooms SET deadline_at=0 WHERE id=?", invitation.id());
        assertEquals("WAIT_EXPIRED", games.get(a, invitation.id()).endReason());
        games.quick(a);
        var room = games.quick(b);
        assertEquals("RESIGNED", games.leave(a, room.id()).endReason());
        assertEquals(b.userId(), games.get(b, room.id()).winnerId());
        room = games.quick(a);
        games.quick(b);
        jdbc.update("UPDATE gomoku_rooms SET deadline_at=0 WHERE id=?", room.id());
        games.cleanup();
        assertEquals("ABANDONED", games.get(a, room.id()).endReason());
        jdbc.update("UPDATE gomoku_rooms SET updated_at=0");
        games.cleanup();
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM gomoku_rooms", Integer.class));
    }

    @Test
    void handlesConcurrentJoinAndMove() throws Exception {
        var a = player();
        var b = player();
        var c = player();
        var room = games.invite(a);
        try (var executor = new ExecutorScope()) {
            var start = new CountDownLatch(1);
            var first =
                    executor.pool.submit(
                            () -> {
                                start.await();
                                try {
                                    return games.join(b, room.inviteCode()).id();
                                } catch (ApiException rejected) {
                                    return rejected.code;
                                }
                            });
            var second =
                    executor.pool.submit(
                            () -> {
                                start.await();
                                try {
                                    return games.join(c, room.inviteCode()).id();
                                } catch (ApiException rejected) {
                                    return rejected.code;
                                }
                            });
            start.countDown();
            var joined = List.of(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS));
            assertEquals(1, joined.stream().filter(room.id()::equals).count());
            var begun = games.get(a, room.id());
            var gate = new CountDownLatch(1);
            var one =
                    executor.pool.submit(
                            () -> {
                                gate.await();
                                try {
                                    return games.place(a, room.id(), move(7, 7, begun.version()))
                                            .moves()
                                            .size();
                                } catch (ApiException rejected) {
                                    return 0;
                                }
                            });
            var two =
                    executor.pool.submit(
                            () -> {
                                gate.await();
                                try {
                                    return games.place(a, room.id(), move(7, 8, begun.version()))
                                            .moves()
                                            .size();
                                } catch (ApiException rejected) {
                                    return 0;
                                }
                            });
            gate.countDown();
            assertEquals(1, one.get(10, TimeUnit.SECONDS) + two.get(10, TimeUnit.SECONDS));
            assertEquals(1, games.get(a, room.id()).moves().size());
        }
    }

    @Test
    void guardsHttpInputsAndPlayers() throws Exception {
        assertEquals(
                401,
                mvc.perform(post("/api/v1/games/gomoku/quick"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        var user = account("USER");
        String token = bearer(user);
        var created =
                mvc.perform(post("/api/v1/games/gomoku/rooms").header("Authorization", token))
                        .andReturn()
                        .getResponse();
        assertEquals(200, created.getStatus());
        String id = (String) data(created.getContentAsString()).get("id");
        assertEquals(
                422,
                mvc.perform(
                                post("/api/v1/games/gomoku/rooms/" + id + "/moves")
                                        .header("Authorization", token)
                                        .contentType("application/json")
                                        .content(
                                                json.write(
                                                        Map.of(
                                                                "row",
                                                                0,
                                                                "column",
                                                                0,
                                                                "version",
                                                                1,
                                                                "requestId",
                                                                Values.id(),
                                                                "extra",
                                                                true))))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(
                404,
                mvc.perform(
                                get("/api/v1/games/gomoku/rooms/" + id)
                                        .header("Authorization", bearer(account("USER"))))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(
                200,
                mvc.perform(
                                post("/api/v1/games/gomoku/rooms/" + id + "/connection")
                                        .header("Authorization", token))
                        .andReturn()
                        .getResponse()
                        .getStatus());
    }

    private static class ExecutorScope implements AutoCloseable {
        final ExecutorService pool = Executors.newFixedThreadPool(2);

        @Override
        public void close() {
            pool.shutdownNow();
        }
    }
}
