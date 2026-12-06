import { describe, it, expect } from "vitest";
import {
  advance,
  bag,
  cells,
  emptyBoard,
  fits,
  ghost,
  hardDrop,
  HIDDEN,
  HEIGHT,
  KINDS,
  movePiece,
  newTetris,
  rotatePiece,
  softDrop,
  spawn,
  WIDTH,
  type TetrisState,
} from "../src/games/tetris/engine";
const running = (): TetrisState => ({
  ...newTetris(() => 0.5),
  phase: "running",
});
describe("falling block rules", () => {
  it("uses 10 by 20 visible cells with two hidden spawn rows", () => {
    const s = running();
    expect(WIDTH).toBe(10);
    expect(HEIGHT).toBe(20);
    expect(s.board).toHaveLength(HEIGHT + HIDDEN);
    expect(s.board[0]).toHaveLength(10);
    expect(cells(s.active)).toHaveLength(4);
  });
  it("draws each of the seven shapes once per bag", () => {
    expect(bag(() => 0.5).sort()).toEqual([...KINDS].sort());
    expect(bag(() => 0)).toHaveLength(7);
  });
  it("blocks movement through a wall and preserves old state", () => {
    let s = running();
    const old = s.active.x;
    for (let i = 0; i < 20; i++) s = movePiece(s, -1);
    expect(Math.min(...cells(s.active).map((p) => p.x))).toBe(0);
    expect(movePiece(s, -1)).toBe(s);
    expect(running().active.x).toBe(old);
  });
  it("rotates shapes and kicks an I piece off the left wall", () => {
    let s = { ...running(), active: spawn("T") };
    const before = s.active.shape;
    for (let i = 0; i < 4; i++) s = rotatePiece(s);
    expect(s.active.shape).toEqual(before);
    const vertical = rotatePiece({ ...running(), active: spawn("I") });
    s = { ...vertical, active: { ...vertical.active, x: -2 } };
    expect(fits(s.board, s.active)).toBe(true);
    expect(fits(s.board, rotatePiece(s).active)).toBe(true);
    expect(rotatePiece(s).active.shape).not.toEqual(s.active.shape);
  });
  it("previews and hard drops onto the floor", () => {
    const s = running(),
      landing = ghost(s);
    expect(fits(s.board, landing)).toBe(true);
    expect(fits(s.board, { ...landing, y: landing.y + 1 })).toBe(false);
    const n = hardDrop(s, () => 0);
    expect(n.board.flat().filter(Boolean)).toHaveLength(4);
    expect(n.score).toBeGreaterThan(0);
    expect(s.board.flat().filter(Boolean)).toHaveLength(0);
  });
  it("scores a soft drop only when it moves", () => {
    const s = running(),
      n = softDrop(s);
    expect(n.score).toBe(1);
    expect(n.active.y).toBe(s.active.y + 1);
    const ground = { ...s, active: ghost(s) };
    expect(softDrop(ground)).toBe(ground);
  });
  it("clears two rows together and advances the level at ten lines", () => {
    const board = emptyBoard();
    for (const y of [20, 21])
      board[y] = Array.from({ length: 10 }, (_, x) =>
        x === 4 || x === 5 ? null : "J",
      );
    const s = {
      ...running(),
      board,
      active: { ...spawn("O"), x: 4, y: 20 },
      lines: 8,
    };
    const n = hardDrop(s);
    expect(n.lines).toBe(10);
    expect(n.level).toBe(2);
    expect(n.score).toBe(300);
    expect(n.board.flat().filter(Boolean)).toHaveLength(0);
  });
  it("scores four simultaneous lines", () => {
    const board = emptyBoard();
    for (let y = 18; y < 22; y++)
      board[y] = Array.from({ length: 10 }, (_, x) => (x === 4 ? null : "Z"));
    const p = rotatePiece({ ...running(), active: spawn("I") }).active;
    const n = hardDrop({ ...running(), board, active: { ...p, x: 2, y: 18 } });
    expect(n.lines).toBe(4);
    expect(n.score).toBe(800);
  });
  it("waits half a second after landing before locking", () => {
    const s = running(),
      ground = { ...s, active: ghost(s) };
    const waiting = advance(ground, 499);
    expect(waiting.board.flat().filter(Boolean)).toHaveLength(0);
    expect(advance(waiting, 1).board.flat().filter(Boolean)).toHaveLength(4);
  });
  it("limits ground movement resets to avoid infinite locking delays", () => {
    const s = { ...running(), active: spawn("O") };
    s.active = ghost(s);
    const limited = movePiece({ ...s, lockMs: 480, resets: 15 }, 1);
    expect(limited.lockMs).toBe(480);
    expect(advance(limited, 20).board.flat().filter(Boolean)).toHaveLength(4);
    expect(movePiece({ ...s, lockMs: 480, resets: 14 }, 1).lockMs).toBe(0);
  });
  it("ends when a locked block remains above the visible field", () => {
    const board = emptyBoard();
    board[3][4] = "J";
    const n = hardDrop({
      ...running(),
      board,
      active: { ...spawn("O"), x: 4, y: 1 },
    });
    expect(n.phase).toBe("over");
  });
  it("does not advance or accept movement while paused", () => {
    const s = { ...running(), phase: "paused" as const };
    expect(advance(s, 5000)).toBe(s);
    expect(movePiece(s, 1)).toBe(s);
    expect(rotatePiece(s)).toBe(s);
    expect(hardDrop(s)).toBe(s);
  });
});
