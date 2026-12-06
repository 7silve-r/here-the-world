import { describe, expect, it } from "vitest";
import { invitationCode, roomMessage } from "../src/games/gomoku";
import type { GomokuRoom } from "../src/api/generated";

describe("gomoku presentation", () => {
  it("accepts plain codes and invitation URLs without navigating", () => {
    expect(invitationCode(" abc_def-12345678 ")).toBe("ABC_DEF-12345678");
    expect(
      invitationCode("https://example.test/games/gomoku?invite=abc123"),
    ).toBe("ABC123");
    expect(invitationCode("https://example.test/no-code")).toBe("");
  });
  it("distinguishes turns, cancellation, draws and resignation", () => {
    const room = {
      status: "PLAYING",
      yourStone: "BLACK",
      turn: "BLACK",
      black: { id: "me" },
      white: { id: "other" },
    } as GomokuRoom;
    expect(roomMessage(room)).toContain("轮到你");
    expect(roomMessage({ ...room, turn: "WHITE" })).toContain("等待对方");
    expect(
      roomMessage({
        ...room,
        status: "FINISHED",
        endReason: "RESIGNED",
        winnerId: "other",
      }),
    ).toContain("你已认输");
    expect(
      roomMessage({
        ...room,
        status: "FINISHED",
        endReason: "FIVE",
        winnerId: "me",
      }),
    ).toContain("你赢了");
    expect(
      roomMessage({ ...room, status: "FINISHED", endReason: "DRAW" }),
    ).toContain("和棋");
    expect(
      roomMessage({ ...room, status: "CANCELLED", endReason: "ABANDONED" }),
    ).toContain("长时间");
  });
});
