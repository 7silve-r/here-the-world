import type { Phase } from "../solo";
export const SNAKE_SIZE = 20;
export type Point = { x: number; y: number };
export type Direction = "up" | "right" | "down" | "left";
export type SnakeState = {
  body: Point[];
  direction: Direction;
  queue: Direction[];
  food: Point | null;
  score: number;
  phase: Phase;
};
const vectors: Record<Direction, Point> = {
  up: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};
const opposite: Record<Direction, Direction> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
};
const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

export function foodFor(body: Point[], random = Math.random): Point | null {
  const occupied = new Set(body.map((p) => p.y * SNAKE_SIZE + p.x)),
    empty: Point[] = [];
  for (let y = 0; y < SNAKE_SIZE; y++)
    for (let x = 0; x < SNAKE_SIZE; x++)
      if (!occupied.has(y * SNAKE_SIZE + x)) empty.push({ x, y });
  return empty.length ? empty[Math.floor(random() * empty.length)] : null;
}
export function newSnake(random = Math.random): SnakeState {
  const body = [
    { x: 8, y: 10 },
    { x: 7, y: 10 },
    { x: 6, y: 10 },
  ];
  return {
    body,
    direction: "right",
    queue: [],
    food: foodFor(body, random),
    score: 0,
    phase: "ready",
  };
}
export function steer(state: SnakeState, direction: Direction): SnakeState {
  const last = state.queue.at(-1) || state.direction;
  if (
    state.phase !== "running" ||
    state.queue.length >= 2 ||
    direction === last ||
    direction === opposite[last]
  )
    return state;
  return { ...state, queue: [...state.queue, direction] };
}
export function snakeStep(state: SnakeState, random = Math.random): SnakeState {
  if (state.phase !== "running") return state;
  const direction = state.queue[0] || state.direction,
    v = vectors[direction],
    head = { x: state.body[0].x + v.x, y: state.body[0].y + v.y };
  const eats = !!state.food && same(head, state.food),
    occupied = eats ? state.body : state.body.slice(0, -1);
  if (
    head.x < 0 ||
    head.x >= SNAKE_SIZE ||
    head.y < 0 ||
    head.y >= SNAKE_SIZE ||
    occupied.some((p) => same(p, head))
  )
    return { ...state, phase: "over", queue: [] };
  const body = [head, ...state.body];
  if (!eats) body.pop();
  const food = eats ? foodFor(body, random) : state.food;
  return {
    ...state,
    body,
    direction,
    queue: state.queue.slice(1),
    food,
    score: state.score + (eats ? 10 : 0),
    phase: food ? "running" : "won",
  };
}
