import { describe, it, expect } from "vitest";
import {
  foodFor,
  newSnake,
  snakeStep,
  steer,
  SNAKE_SIZE,
  type SnakeState,
} from "../src/games/snake/engine";
const running = (): SnakeState => ({ ...newSnake(() => 0), phase: "running" });
describe("snake rules", () => {
  it("starts on a 20 by 20 board and generates food outside the body", () => {
    const s = newSnake(() => 0);
    expect(SNAKE_SIZE).toBe(20);
    expect(s.body).toHaveLength(3);
    expect(s.food).toEqual({ x: 0, y: 0 });
    expect(s.phase).toBe("ready");
  });
  it("moves the head and vacates the tail without mutating the old body", () => {
    const s = running(),
      next = snakeStep(s);
    expect(next.body[0]).toEqual({ x: 9, y: 10 });
    expect(next.body).toHaveLength(3);
    expect(s.body[0]).toEqual({ x: 8, y: 10 });
  });
  it("grows, scores and selects a new free food square", () => {
    const s = { ...running(), food: { x: 9, y: 10 } },
      next = snakeStep(s, () => 0);
    expect(next.body).toHaveLength(4);
    expect(next.score).toBe(10);
    expect(next.food).not.toEqual(s.food);
  });
  it("rejects reversal and queues up to two legal turns", () => {
    const s = running();
    expect(steer(s, "left")).toBe(s);
    const a = steer(steer(s, "up"), "left");
    expect(a.queue).toEqual(["up", "left"]);
    expect(steer(a, "down")).toBe(a);
    const b = snakeStep(a);
    expect(b.direction).toBe("up");
    expect(snakeStep(b).direction).toBe("left");
  });
  it("ends on walls and body collisions", () => {
    expect(snakeStep({ ...running(), body: [{ x: 19, y: 5 }] }).phase).toBe(
      "over",
    );
    expect(
      snakeStep({
        ...running(),
        body: [
          { x: 8, y: 10 },
          { x: 9, y: 10 },
          { x: 9, y: 11 },
          { x: 8, y: 11 },
        ],
      }).phase,
    ).toBe("over");
  });
  it("permits entering the square vacated by the tail", () => {
    const s = {
      ...running(),
      body: [
        { x: 8, y: 10 },
        { x: 8, y: 11 },
        { x: 9, y: 11 },
        { x: 9, y: 10 },
      ],
    };
    expect(snakeStep(s).phase).toBe("running");
  });
  it("stops while paused and wins when the board is full", () => {
    const paused = { ...running(), phase: "paused" as const };
    expect(snakeStep(paused)).toBe(paused);
    const body = [
      { x: 1, y: 0 },
      ...Array.from({ length: 400 }, (_, n) => ({
        x: n % 20,
        y: Math.floor(n / 20),
      })).filter((p) => !(p.x < 2 && p.y === 0)),
    ];
    const next = snakeStep({
      ...running(),
      body,
      direction: "left",
      food: { x: 0, y: 0 },
    });
    expect(next.phase).toBe("won");
    expect(next.body).toHaveLength(400);
    expect(foodFor(next.body)).toBeNull();
  });
});
