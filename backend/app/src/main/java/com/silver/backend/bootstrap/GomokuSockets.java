package com.silver.backend.bootstrap;

import com.silver.backend.business.auth.AuthService;
import com.silver.backend.business.game.GomokuService;
import com.silver.backend.common.ApiException;
import com.silver.backend.common.Viewer;
import com.silver.backend.infrastructure.Crypto;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.socket.*;
import org.springframework.web.socket.config.annotation.*;
import org.springframework.web.socket.handler.ConcurrentWebSocketSessionDecorator;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;

import java.io.IOException;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Configuration
@EnableWebSocket
public class GomokuSockets implements WebSocketConfigurer {
    private static final Logger LOG = LoggerFactory.getLogger(GomokuSockets.class);
    private final Crypto crypto;
    private final AuthService auth;
    private final GomokuService games;
    private final String[] origins;
    private final LiveHandler handler = new LiveHandler();
    private final Map<String, Client> clients = new ConcurrentHashMap<>();

    private static class Client {
        final WebSocketSession socket;
        final Viewer viewer;
        final String room;
        volatile long seen = System.currentTimeMillis();

        Client(WebSocketSession socket, Viewer viewer, String room) {
            this.socket = socket;
            this.viewer = viewer;
            this.room = room;
        }
    }

    public GomokuSockets(
            Crypto crypto,
            AuthService auth,
            GomokuService games,
            @Value("${htw.allowed-origins}") String origins) {
        this.crypto = crypto;
        this.auth = auth;
        this.games = games;
        this.origins = Arrays.stream(origins.split(",")).map(String::strip).toArray(String[]::new);
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(handler, "/api/v1/games/gomoku/socket")
                .setAllowedOrigins(origins)
                .addInterceptors(
                        new HandshakeInterceptor() {
                            @Override
                            public boolean beforeHandshake(
                                    ServerHttpRequest request,
                                    ServerHttpResponse response,
                                    WebSocketHandler ignored,
                                    Map<String, Object> attributes) {
                                try {
                                    String header =
                                            request.getHeaders().getFirst("Sec-WebSocket-Protocol");
                                    if (header == null || header.length() > 4096)
                                        throw new IllegalArgumentException();
                                    String[] protocols = header.split(",");
                                    if (protocols.length != 2
                                            || !"htw-gomoku".equals(protocols[0].strip()))
                                        throw new IllegalArgumentException();
                                    var payload =
                                            crypto.open(
                                                    "gomoku-socket",
                                                    protocols[1].strip(),
                                                    "TOKEN_INVALID");
                                    if (!(payload.get("user") instanceof String user)
                                            || !(payload.get("session") instanceof String session)
                                            || !(payload.get("room") instanceof String room))
                                        throw new IllegalArgumentException();
                                    Viewer viewer = new Viewer(user, session);
                                    auth.checkSession(viewer);
                                    games.get(viewer, room);
                                    attributes.put("viewer", viewer);
                                    attributes.put("room", room);
                                    return true;
                                } catch (ApiException failure) {
                                    response.setStatusCode(HttpStatus.valueOf(failure.status));
                                    return false;
                                } catch (IllegalArgumentException failure) {
                                    response.setStatusCode(HttpStatus.UNAUTHORIZED);
                                    return false;
                                }
                            }

                            @Override
                            public void afterHandshake(
                                    ServerHttpRequest request,
                                    ServerHttpResponse response,
                                    WebSocketHandler ignored,
                                    Exception failure) {}
                        });
    }

    private class LiveHandler extends TextWebSocketHandler implements SubProtocolCapable {
        @Override
        public List<String> getSubProtocols() {
            return List.of("htw-gomoku");
        }

        @Override
        public void afterConnectionEstablished(WebSocketSession socket) throws IOException {
            Viewer viewer = (Viewer) socket.getAttributes().get("viewer");
            // Bound browser tabs and idle connections; tickets never appear in URLs or application
            // logs.
            synchronized (clients) {
                long count =
                        clients.values().stream()
                                .filter(c -> c.viewer.userId().equals(viewer.userId()))
                                .count();
                if (clients.size() >= 2000 || count >= 4) {
                    socket.close(CloseStatus.POLICY_VIOLATION);
                    return;
                }
                socket.setTextMessageSizeLimit(64);
                var client =
                        new Client(
                                new ConcurrentWebSocketSessionDecorator(socket, 1000, 4096),
                                viewer,
                                (String) socket.getAttributes().get("room"));
                clients.put(socket.getId(), client);
                send(socket.getId(), client, "{\"type\":\"READY\"}");
            }
        }

        @Override
        protected void handleTextMessage(WebSocketSession socket, TextMessage message) {
            var client = clients.get(socket.getId());
            if (client == null) return;
            if (!"ping".equals(message.getPayload())) {
                close(socket.getId(), client, CloseStatus.BAD_DATA);
                return;
            }
            client.seen = System.currentTimeMillis();
            send(socket.getId(), client, "{\"type\":\"PONG\"}");
        }

        @Override
        public void afterConnectionClosed(WebSocketSession socket, CloseStatus status) {
            clients.remove(socket.getId());
        }

        @Override
        public void handleTransportError(WebSocketSession socket, Throwable failure) {
            var client = clients.get(socket.getId());
            if (client != null) close(socket.getId(), client, CloseStatus.SERVER_ERROR);
            LOG.debug("Gomoku connection interrupted sessionId={}", socket.getId());
        }
    }

    @TransactionalEventListener
    public void changed(GomokuService.Changed event) {
        String payload = "{\"type\":\"ROOM_CHANGED\",\"version\":" + event.version() + "}";
        clients.forEach(
                (id, client) -> {
                    if (client.room.equals(event.roomId())) send(id, client, payload);
                });
    }

    @Scheduled(fixedDelay = 30_000)
    public void closeIdle() {
        clients.forEach(
                (id, client) -> {
                    if (System.currentTimeMillis() - client.seen > 90_000)
                        close(id, client, CloseStatus.SESSION_NOT_RELIABLE);
                });
    }

    private void send(String id, Client client, String payload) {
        try {
            auth.checkSession(client.viewer);
            client.socket.sendMessage(new TextMessage(payload));
        } catch (ApiException revoked) {
            close(id, client, CloseStatus.POLICY_VIOLATION);
        } catch (IOException | RuntimeException failure) {
            LOG.debug("Gomoku notification unavailable roomId={}", client.room);
            close(id, client, CloseStatus.SERVER_ERROR);
        }
    }

    private void close(String id, Client client, CloseStatus reason) {
        clients.remove(id, client);
        try {
            client.socket.close(reason);
        } catch (IOException failure) {
            LOG.debug("Gomoku connection already closed roomId={}", client.room);
        }
    }
}
