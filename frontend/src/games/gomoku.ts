import type { GomokuRoom } from "../api/generated";

export function invitationCode(value: string) {
  let code = value.trim();
  try {
    const url = new URL(code);
    code = url.searchParams.get("invite") || "";
  } catch {
    /* A plain room code is also accepted. */
  }
  return code.trim().toUpperCase();
}

export function roomMessage(room: GomokuRoom) {
  if (room.status === "WAITING") return "等待另一位玩家入座";
  if (room.status === "PLAYING")
    return room.turn === room.yourStone ? "轮到你落子" : "等待对方落子";
  if (room.endReason === "DRAW") return "棋盘已满，这局和棋";
  if (room.endReason === "WAIT_EXPIRED") return "等待已结束，可以开启新的一局";
  if (room.endReason === "ABANDONED") return "长时间未落子，这局已结束";
  if (room.status === "CANCELLED") return "这局已取消";
  const you = room.yourStone === "BLACK" ? room.black : room.white;
  const won = room.winnerId === you?.id;
  if (room.endReason === "RESIGNED")
    return won ? "对方认输，你赢得了这一局" : "你已认输，这局结束";
  return won ? "五子连线，你赢了！" : "对方五子连线，这局结束";
}
