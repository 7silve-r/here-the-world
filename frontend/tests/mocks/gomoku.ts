import type {
  GomokuRoom,
  GomokuMoveInput,
  PublicUser,
} from "../../src/api/generated";

export type MockGame = {
  room: GomokuRoom;
  requests: Record<string, { user: string; row: number; column: number }>;
};
type Reject = (status: number, code: string, message: string) => never;
export function gomokuMock(
  games: MockGame[],
  operation: string,
  user: PublicUser,
  roomId: string,
  input: unknown,
  fail: Reject,
): unknown {
  const body = input as GomokuMoveInput & { code: string };
  const member = (r: GomokuRoom) =>
    r.black.id === user.id || r.white?.id === user.id;
  const active = (r: GomokuRoom) => ["WAITING", "PLAYING"].includes(r.status);
  for (const g of games)
    if (active(g.room) && Date.parse(g.room.deadlineAt) <= Date.now()) {
      g.room.endReason =
        g.room.status === "WAITING" ? "WAIT_EXPIRED" : "ABANDONED";
      g.room.status = "CANCELLED";
      g.room.turn = null;
      g.room.version++;
    }
  const view = (room: GomokuRoom): GomokuRoom =>
    structuredClone({
      ...room,
      yourStone: room.black.id === user.id ? "BLACK" : "WHITE",
    });
  const current = games.find((g) => member(g.room) && active(g.room));
  const create = (visibility: "PUBLIC" | "INVITE") => {
    const room: GomokuRoom = {
      id: crypto.randomUUID(),
      visibility,
      inviteCode:
        visibility === "INVITE"
          ? crypto.randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()
          : null,
      status: "WAITING",
      black: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        role: user.role,
      },
      white: null,
      yourStone: "BLACK",
      turn: null,
      winnerId: null,
      endReason: null,
      version: 1,
      deadlineAt: new Date(Date.now() + 900000).toISOString(),
      moves: [],
      winningLine: [],
    };
    games.push({ room, requests: {} });
    return view(room);
  };
  const join = (room: GomokuRoom) => {
    room.white = {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      role: user.role,
    };
    room.status = "PLAYING";
    room.turn = "BLACK";
    room.version++;
    room.deadlineAt = new Date(Date.now() + 1800000).toISOString();
    return view(room);
  };
  if (operation === "getCurrentGomoku")
    return { room: current ? view(current.room) : null };
  if (operation === "createGomokuRoom")
    return current ? view(current.room) : create("INVITE");
  if (operation === "quickGomoku") {
    if (current) return view(current.room);
    const waiting = games.find(
      (g) =>
        g.room.visibility === "PUBLIC" &&
        g.room.status === "WAITING" &&
        !member(g.room),
    );
    return waiting ? join(waiting.room) : create("PUBLIC");
  }
  if (operation === "joinGomokuRoom") {
    const room = games.find(
      (g) => g.room.inviteCode === body.code.trim().toUpperCase(),
    )?.room;
    if (!room) fail(404, "GOMOKU_ROOM_NOT_FOUND", "邀请不存在");
    if (current && current.room.id !== room.id)
      fail(409, "GOMOKU_ACTIVE_GAME", "请先结束当前棋局");
    if (member(room)) return view(room);
    if (room.status !== "WAITING")
      fail(409, "GOMOKU_ROOM_CLOSED", "房间已满或已结束");
    return join(room);
  }
  const game = games.find((g) => g.room.id === roomId);
  if (!game || !member(game.room))
    fail(404, "GOMOKU_ROOM_NOT_FOUND", "房间不存在");
  const room = game.room;
  if (operation === "getGomokuRoom") return view(room);
  if (operation === "connectGomokuRoom")
    return { ticket: "mock-socket-ticket", expiresIn: 60 };
  if (operation === "leaveGomokuRoom") {
    if (active(room)) {
      room.endReason = room.status === "WAITING" ? "CANCELLED" : "RESIGNED";
      room.winnerId =
        room.status === "PLAYING"
          ? room.black.id === user.id
            ? room.white!.id
            : room.black.id
          : null;
      room.status = room.status === "WAITING" ? "CANCELLED" : "FINISHED";
      room.turn = null;
      room.version++;
    }
    return view(room);
  }
  const replay = game.requests[body.requestId];
  if (replay) {
    if (
      replay.user !== user.id ||
      replay.row !== body.row ||
      replay.column !== body.column
    )
      fail(409, "GOMOKU_MOVE_CONFLICT", "落子编号冲突");
    return view(room);
  }
  if (room.status !== "PLAYING")
    fail(409, "GOMOKU_NOT_PLAYING", "棋局尚未开始或已结束");
  if (room.version !== body.version)
    fail(409, "GOMOKU_VERSION_CONFLICT", "棋盘已经更新");
  const stone = room.black.id === user.id ? "BLACK" : "WHITE";
  if (room.turn !== stone) fail(409, "GOMOKU_NOT_YOUR_TURN", "请等待对方落子");
  if (room.moves.some((m) => m.row === body.row && m.column === body.column))
    fail(409, "GOMOKU_OCCUPIED", "这里已有棋子");
  room.moves.push({
    number: room.moves.length + 1,
    row: body.row,
    column: body.column,
    stone,
  });
  game.requests[body.requestId] = {
    user: user.id,
    row: body.row,
    column: body.column,
  };
  room.version++;
  room.turn = stone === "BLACK" ? "WHITE" : "BLACK";
  room.deadlineAt = new Date(Date.now() + 1800000).toISOString();
  for (const [dr, dc] of [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ]) {
    const own = new Set(
      room.moves
        .filter((m) => m.stone === stone)
        .map((m) => `${m.row},${m.column}`),
    );
    const line = [{ row: body.row, column: body.column }];
    for (const sign of [-1, 1])
      for (
        let r = body.row + sign * dr, c = body.column + sign * dc;
        own.has(`${r},${c}`);
        r += sign * dr, c += sign * dc
      )
        line.push({ row: r, column: c });
    if (line.length >= 5) {
      room.status = "FINISHED";
      room.endReason = "FIVE";
      room.winnerId = user.id;
      room.winningLine = line;
      room.turn = null;
      break;
    }
  }
  if (room.moves.length === 225 && room.status === "PLAYING") {
    room.status = "FINISHED";
    room.endReason = "DRAW";
    room.turn = null;
  }
  return view(room);
}
