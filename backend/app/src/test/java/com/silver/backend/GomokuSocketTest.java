package com.silver.backend;

import static org.junit.jupiter.api.Assertions.*;

import com.silver.backend.business.game.GomokuService;
import com.silver.backend.business.game.GomokuView;
import com.silver.backend.common.Values;
import com.silver.backend.common.Viewer;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.WebSocket;
import java.util.concurrent.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class GomokuSocketTest extends AdminTestSupport {
    @LocalServerPort int port;
    @Autowired GomokuService games;

    private Viewer connectedPlayer() {
        var user = account("USER");
        return crypto.verifyJwt(bearer(user).substring(7));
    }

    @Test
    void synchronizesAndRevokesLiveConnection() throws Exception {
        var a = connectedPlayer();
        var b = connectedPlayer();
        var room = games.invite(a);
        games.join(b, room.inviteCode());
        var messages = new LinkedBlockingQueue<String>();
        var socket =
                HttpClient.newHttpClient()
                        .newWebSocketBuilder()
                        .header("Origin", "http://localhost:5173")
                        .subprotocols("htw-gomoku", games.connection(b, room.id()).ticket())
                        .buildAsync(
                                URI.create(
                                        "ws://127.0.0.1:" + port + "/api/v1/games/gomoku/socket"),
                                new WebSocket.Listener() {
                                    public void onOpen(WebSocket ws) {
                                        ws.request(1);
                                    }

                                    public CompletionStage<?> onText(
                                            WebSocket ws, CharSequence data, boolean last) {
                                        messages.add(data.toString());
                                        ws.request(1);
                                        return null;
                                    }

                                    public CompletionStage<?> onClose(
                                            WebSocket ws, int status, String reason) {
                                        messages.add("CLOSED:" + status);
                                        return null;
                                    }
                                })
                        .get(10, TimeUnit.SECONDS);
        try {
            assertTrue(messages.poll(5, TimeUnit.SECONDS).contains("READY"));
            var begun = games.get(a, room.id());
            games.place(a, room.id(), new GomokuView.Place(7, 7, begun.version(), Values.id()));
            assertTrue(messages.poll(5, TimeUnit.SECONDS).contains("ROOM_CHANGED"));
            socket.sendText("ping", true).join();
            assertTrue(messages.poll(5, TimeUnit.SECONDS).contains("PONG"));
            jdbc.update("UPDATE sessions SET revoked=TRUE WHERE id=?", b.sessionId());
            socket.sendText("ping", true).join();
            assertEquals("CLOSED:1008", messages.poll(5, TimeUnit.SECONDS));
        } finally {
            socket.abort();
        }
    }

    @Test
    void rejectsMissingWrongAndExpiredCredentials() {
        var client = HttpClient.newHttpClient();
        String url = "ws://127.0.0.1:" + port + "/api/v1/games/gomoku/socket";
        assertThrows(
                CompletionException.class,
                () ->
                        client.newWebSocketBuilder()
                                .header("Origin", "http://localhost:5173")
                                .subprotocols("htw-gomoku", "invalid")
                                .buildAsync(URI.create(url), new WebSocket.Listener() {})
                                .orTimeout(5, TimeUnit.SECONDS)
                                .join());
        var a = connectedPlayer();
        var room = games.invite(a);
        String expired =
                crypto.ticket(
                        "gomoku-socket",
                        Values.map("user", a.userId(), "session", a.sessionId(), "room", room.id()),
                        -1);
        assertThrows(
                CompletionException.class,
                () ->
                        client.newWebSocketBuilder()
                                .header("Origin", "http://localhost:5173")
                                .subprotocols("htw-gomoku", expired)
                                .buildAsync(URI.create(url), new WebSocket.Listener() {})
                                .orTimeout(5, TimeUnit.SECONDS)
                                .join());
        assertThrows(
                CompletionException.class,
                () ->
                        client.newWebSocketBuilder()
                                .header("Origin", "http://evil.example")
                                .subprotocols("htw-gomoku", games.connection(a, room.id()).ticket())
                                .buildAsync(URI.create(url), new WebSocket.Listener() {})
                                .orTimeout(5, TimeUnit.SECONDS)
                                .join());
    }
}
