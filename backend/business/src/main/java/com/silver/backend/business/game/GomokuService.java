package com.silver.backend.business.game;

import com.silver.backend.business.persistence.GomokuMoveRow;
import com.silver.backend.business.persistence.GomokuRoomRow;
import com.silver.backend.business.persistence.mapper.AuthMapper;
import com.silver.backend.business.persistence.mapper.GomokuMapper;
import com.silver.backend.common.ApiException;
import com.silver.backend.common.Values;
import com.silver.backend.common.Viewer;
import com.silver.backend.infrastructure.Crypto;
import com.silver.backend.infrastructure.TransactionHelper;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class GomokuService {
    private static final Logger LOG = LoggerFactory.getLogger(GomokuService.class);
    private static final String MATCH_LOCK = "08:gomoku:match";
    private static final long WAIT_MILLIS = 900_000L, PLAY_MILLIS = 1_800_000L;
    @Autowired private GomokuMapper mapper;
    @Autowired private AuthMapper users;
    @Autowired private TransactionHelper tx;
    @Autowired private Crypto crypto;
    @Autowired private ApplicationEventPublisher events;

    public record Changed(String roomId, long version) {}

    public GomokuView.Current current(Viewer viewer) {
        var hint = mapper.current(viewer.requiredUser(), Values.now());
        if (hint == null) return new GomokuView.Current(null);
        var room = get(viewer, hint.getId());
        return new GomokuView.Current(active(room.status()) ? room : null);
    }

    public GomokuView quick(Viewer viewer) {
        String user = viewer.requiredUser();
        return tx.write(
                MATCH_LOCK,
                () -> {
                    var own = mapper.current(user, Values.now());
                    if (own != null) return lockedView(viewer, own.getId());
                    var waiting = mapper.waiting(user, Values.now());
                    if (waiting == null) return create(user, "PUBLIC");
                    tx.lock(List.of(roomLock(waiting.getId())));
                    var room = mapper.get(waiting.getId());
                    if (!"WAITING".equals(room.getStatus()) || room.getDeadlineAt() <= Values.now())
                        return create(user, "PUBLIC");
                    return joinRoom(viewer, room);
                });
    }

    public GomokuView invite(Viewer viewer) {
        String user = viewer.requiredUser();
        return tx.write(
                MATCH_LOCK,
                () -> {
                    var own = mapper.current(user, Values.now());
                    return own == null ? create(user, "INVITE") : lockedView(viewer, own.getId());
                });
    }

    public GomokuView join(Viewer viewer, String supplied) {
        String user = viewer.requiredUser();
        String code = supplied.strip().toUpperCase(Locale.ROOT);
        if (!code.matches("[A-Z0-9_-]{16}"))
            throw ApiException.invalid("code", "INVALID_FORMAT", "房间码应为 16 位字母、数字或短横线、下划线");
        return tx.write(
                MATCH_LOCK,
                () -> {
                    var hint = mapper.invitation(code);
                    if (hint == null) throw missing();
                    var own = mapper.current(user, Values.now());
                    if (own != null && !own.getId().equals(hint.getId()))
                        throw new ApiException(409, "GOMOKU_ACTIVE_GAME", "请先返回或退出当前棋局");
                    tx.lock(List.of(roomLock(hint.getId())));
                    var room = mapper.get(hint.getId());
                    if (member(room, user)) {
                        expire(room);
                        return view(room, viewer);
                    }
                    if (!"WAITING".equals(room.getStatus()) || room.getDeadlineAt() <= Values.now())
                        throw new ApiException(409, "GOMOKU_ROOM_CLOSED", "房间已满或已结束，请向好友索取新的邀请");
                    return joinRoom(viewer, room);
                });
    }

    public GomokuView get(Viewer viewer, String id) {
        viewer.requiredUser();
        return tx.write(
                roomLock(id),
                () -> {
                    var room = owned(viewer, id);
                    expire(room);
                    return view(room, viewer);
                });
    }

    public GomokuView place(Viewer viewer, String id, GomokuView.Place input) {
        String user = viewer.requiredUser();
        if (!GomokuRules.inside(input.row(), input.column()))
            throw ApiException.invalid("row", "OUT_OF_RANGE", "落子位置超出棋盘");
        String requestId;
        try {
            requestId = UUID.fromString(input.requestId()).toString();
            if (!requestId.equalsIgnoreCase(input.requestId()))
                throw new IllegalArgumentException();
        } catch (IllegalArgumentException | NullPointerException invalid) {
            throw ApiException.invalid("requestId", "INVALID_FORMAT", "落子请求编号应为 UUID");
        }
        return tx.write(
                roomLock(id),
                () -> {
                    var room = owned(viewer, id);
                    var old = mapper.replay(id, requestId);
                    if (old != null) {
                        if (!user.equals(old.getUserId())
                                || old.getRowIndex() != input.row()
                                || old.getColumnIndex() != input.column())
                            throw new ApiException(409, "GOMOKU_MOVE_CONFLICT", "此落子请求编号已用于其他操作");
                        expire(room);
                        return view(room, viewer);
                    }
                    if (!"PLAYING".equals(room.getStatus()) || room.getDeadlineAt() <= Values.now())
                        throw new ApiException(409, "GOMOKU_NOT_PLAYING", "棋局尚未开始或已结束，请刷新棋盘");
                    if (room.getVersion() != input.version())
                        throw new ApiException(409, "GOMOKU_VERSION_CONFLICT", "棋盘已更新，请根据最新棋局落子");
                    String turn =
                            room.getMoveCount() % 2 == 0
                                    ? room.getBlackUserId()
                                    : room.getWhiteUserId();
                    if (!user.equals(turn))
                        throw new ApiException(409, "GOMOKU_NOT_YOUR_TURN", "请等待对方落子");
                    var moves = mapper.moves(id);
                    if (moves.stream()
                            .anyMatch(
                                    m ->
                                            m.getRowIndex() == input.row()
                                                    && m.getColumnIndex() == input.column()))
                        throw new ApiException(409, "GOMOKU_OCCUPIED", "这个位置已经有棋子了");
                    var move = new GomokuMoveRow();
                    move.setRoomId(id);
                    move.setUserId(user);
                    move.setRequestId(requestId);
                    move.setNumber(room.getMoveCount() + 1);
                    move.setRowIndex(input.row());
                    move.setColumnIndex(input.column());
                    move.setCreatedAt(Values.now());
                    mapper.move(move);
                    moves.add(move);
                    room.setMoveCount(move.getNumber());
                    room.setDeadlineAt(Values.now() + PLAY_MILLIS);
                    if (!GomokuRules.winningLine(moves).isEmpty())
                        finish(room, "FINISHED", "FIVE", user);
                    else if (moves.size() == 225) finish(room, "FINISHED", "DRAW", null);
                    else changed(room);
                    return view(room, viewer);
                });
    }

    public GomokuView leave(Viewer viewer, String id) {
        String user = viewer.requiredUser();
        return tx.write(
                roomLock(id),
                () -> {
                    var room = owned(viewer, id);
                    expire(room);
                    if ("WAITING".equals(room.getStatus()))
                        finish(room, "CANCELLED", "CANCELLED", null);
                    else if ("PLAYING".equals(room.getStatus()))
                        finish(
                                room,
                                "FINISHED",
                                "RESIGNED",
                                user.equals(room.getBlackUserId())
                                        ? room.getWhiteUserId()
                                        : room.getBlackUserId());
                    return view(room, viewer);
                });
    }

    public GomokuView.Connection connection(Viewer viewer, String id) {
        get(viewer, id);
        return new GomokuView.Connection(
                crypto.ticket(
                        "gomoku-socket",
                        Values.map(
                                "user", viewer.userId(), "session", viewer.sessionId(), "room", id),
                        60_000),
                60);
    }

    public void cleanup() {
        for (String id : mapper.expired(Values.now()))
            tx.run(
                    roomLock(id),
                    () -> {
                        var room = mapper.get(id);
                        if (room != null) expire(room);
                    });
        long before = Values.now() - 604_800_000L;
        for (String id : mapper.stale(before))
            tx.run(roomLock(id), () -> mapper.delete(id, before));
    }

    private GomokuView create(String user, String visibility) {
        var room = new GomokuRoomRow();
        room.setId(Values.id());
        room.setVisibility(visibility);
        room.setBlackUserId(user);
        if ("INVITE".equals(visibility))
            room.setInviteCode(crypto.randomToken().substring(0, 16).toUpperCase(Locale.ROOT));
        room.setStatus("WAITING");
        room.setVersion(1);
        room.setCreatedAt(Values.now());
        room.setUpdatedAt(room.getCreatedAt());
        room.setDeadlineAt(room.getCreatedAt() + WAIT_MILLIS);
        mapper.insert(room);
        return view(room, new Viewer(user, null));
    }

    private GomokuView joinRoom(Viewer viewer, GomokuRoomRow room) {
        room.setWhiteUserId(viewer.userId());
        room.setStatus("PLAYING");
        room.setDeadlineAt(Values.now() + PLAY_MILLIS);
        changed(room);
        return view(room, viewer);
    }

    private GomokuView lockedView(Viewer viewer, String id) {
        tx.lock(List.of(roomLock(id)));
        var room = owned(viewer, id);
        expire(room);
        return view(room, viewer);
    }

    private GomokuRoomRow owned(Viewer viewer, String id) {
        var room = mapper.get(id);
        if (room == null || !member(room, viewer.requiredUser())) throw missing();
        return room;
    }

    private boolean member(GomokuRoomRow room, String user) {
        return user.equals(room.getBlackUserId()) || user.equals(room.getWhiteUserId());
    }

    private boolean active(String status) {
        return "WAITING".equals(status) || "PLAYING".equals(status);
    }

    private void expire(GomokuRoomRow room) {
        if (active(room.getStatus()) && room.getDeadlineAt() <= Values.now())
            finish(
                    room,
                    "CANCELLED",
                    "WAITING".equals(room.getStatus()) ? "WAIT_EXPIRED" : "ABANDONED",
                    null);
    }

    private void finish(GomokuRoomRow room, String status, String reason, String winner) {
        room.setStatus(status);
        room.setEndReason(reason);
        room.setWinnerId(winner);
        changed(room);
        LOG.info(
                "Gomoku ended roomId={}, reason={}, moves={}",
                room.getId(),
                reason,
                room.getMoveCount());
    }

    private void changed(GomokuRoomRow room) {
        room.setVersion(room.getVersion() + 1);
        room.setUpdatedAt(Values.now());
        mapper.update(room);
        events.publishEvent(new Changed(room.getId(), room.getVersion()));
    }

    private GomokuView view(GomokuRoomRow room, Viewer viewer) {
        var moves = mapper.moves(room.getId());
        return new GomokuView(
                room.getId(),
                room.getVisibility(),
                room.getInviteCode(),
                room.getStatus(),
                player(room.getBlackUserId()),
                player(room.getWhiteUserId()),
                viewer.userId().equals(room.getBlackUserId()) ? "BLACK" : "WHITE",
                "PLAYING".equals(room.getStatus())
                        ? (room.getMoveCount() % 2 == 0 ? "BLACK" : "WHITE")
                        : null,
                room.getWinnerId(),
                room.getEndReason(),
                room.getVersion(),
                Values.time(room.getDeadlineAt()),
                moves.stream()
                        .map(
                                m ->
                                        new GomokuView.Move(
                                                m.getNumber(),
                                                m.getRowIndex(),
                                                m.getColumnIndex(),
                                                m.getNumber() % 2 == 1 ? "BLACK" : "WHITE"))
                        .toList(),
                "FIVE".equals(room.getEndReason()) ? GomokuRules.winningLine(moves) : List.of());
    }

    private GomokuView.Player player(String id) {
        if (id == null) return null;
        var user = users.user(id);
        return new GomokuView.Player(
                user.getId(), user.getUsername(), user.getDisplayName(), user.getRole());
    }

    private String roomLock(String id) {
        return "15:gomoku:room:" + id;
    }

    private ApiException missing() {
        return new ApiException(404, "GOMOKU_ROOM_NOT_FOUND", "房间不存在或你不是此房间的玩家");
    }
}
