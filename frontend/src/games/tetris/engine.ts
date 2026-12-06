import type { Phase } from "../solo";
export const WIDTH = 10,
  HEIGHT = 20,
  HIDDEN = 2,
  ROWS = HEIGHT + HIDDEN;
export const KINDS = ["I", "J", "L", "O", "S", "T", "Z"] as const;
export type Kind = (typeof KINDS)[number];
export type Matrix = number[][];
export type Piece = { kind: Kind; shape: Matrix; x: number; y: number };
export type Board = Array<Array<Kind | null>>;
export type TetrisState = {
  board: Board;
  active: Piece;
  queue: Kind[];
  phase: Phase;
  score: number;
  lines: number;
  level: number;
  fallMs: number;
  lockMs: number;
  resets: number;
};
export const SHAPES: Record<Kind, Matrix> = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
};
export function emptyBoard(): Board {
  return Array.from({ length: ROWS }, () =>
    Array<Kind | null>(WIDTH).fill(null),
  );
}
export function bag(random = Math.random): Kind[] {
  const a = [...KINDS];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function spawn(kind: Kind): Piece {
  return {
    kind,
    shape: SHAPES[kind].map((r) => [...r]),
    x: Math.floor((WIDTH - SHAPES[kind].length) / 2),
    y: HIDDEN - 1,
  };
}
export function newTetris(random = Math.random): TetrisState {
  const q = bag(random),
    active = spawn(q.shift()!);
  return {
    board: emptyBoard(),
    active,
    queue: q,
    phase: "ready",
    score: 0,
    lines: 0,
    level: 1,
    fallMs: 0,
    lockMs: 0,
    resets: 0,
  };
}
export function cells(piece: Piece) {
  return piece.shape.flatMap((row, y) =>
    row.flatMap((v, x) => (v ? [{ x: piece.x + x, y: piece.y + y }] : [])),
  );
}
export function fits(board: Board, piece: Piece) {
  return cells(piece).every(
    (p) =>
      p.x >= 0 && p.x < WIDTH && p.y >= 0 && p.y < ROWS && !board[p.y][p.x],
  );
}
export function ghost(state: TetrisState): Piece {
  let p = state.active;
  while (fits(state.board, { ...p, y: p.y + 1 })) p = { ...p, y: p.y + 1 };
  return p;
}
function transformed(state: TetrisState, active: Piece): TetrisState {
  if (!fits(state.board, active)) return state;
  const grounded = !fits(state.board, {
    ...state.active,
    y: state.active.y + 1,
  });
  return {
    ...state,
    active,
    ...(grounded && state.resets < 15
      ? { lockMs: 0, resets: state.resets + 1 }
      : {}),
  };
}
export function movePiece(state: TetrisState, dx: number): TetrisState {
  return state.phase === "running"
    ? transformed(state, { ...state.active, x: state.active.x + dx })
    : state;
}
export function rotatePiece(state: TetrisState, clockwise = true): TetrisState {
  if (state.phase !== "running" || state.active.kind === "O") return state;
  const old = state.active.shape,
    n = old.length;
  const shape = Array.from({ length: n }, (_, y) =>
    Array.from({ length: n }, (_, x) =>
      clockwise ? old[n - 1 - x][y] : old[x][n - 1 - y],
    ),
  );
  // Basic wall/floor kicks, rather than a claim of complete guideline SRS behavior.
  for (const [dx, dy] of [
    [0, 0],
    [-1, 0],
    [1, 0],
    [-2, 0],
    [2, 0],
    [0, -1],
    [0, -2],
  ]) {
    const p = {
      ...state.active,
      shape,
      x: state.active.x + dx,
      y: state.active.y + dy,
    };
    if (fits(state.board, p)) return transformed(state, p);
  }
  return state;
}
export function softDrop(state: TetrisState): TetrisState {
  if (state.phase !== "running") return state;
  const p = { ...state.active, y: state.active.y + 1 };
  return fits(state.board, p)
    ? { ...state, active: p, score: state.score + 1, lockMs: 0 }
    : state;
}
function lock(state: TetrisState, random: () => number): TetrisState {
  const board = state.board.map((r) => [...r]);
  for (const p of cells(state.active)) board[p.y][p.x] = state.active.kind;
  const kept = board.filter((row) => !row.every(Boolean)),
    cleared = ROWS - kept.length;
  while (kept.length < ROWS) kept.unshift(Array<Kind | null>(WIDTH).fill(null));
  const q =
      state.queue.length < 7
        ? [...state.queue, ...bag(random)]
        : [...state.queue],
    active = spawn(q.shift()!);
  const lines = state.lines + cleared,
    over =
      kept.slice(0, HIDDEN).some((r) => r.some(Boolean)) || !fits(kept, active);
  return {
    ...state,
    board: kept,
    active,
    queue: q,
    lines,
    level: Math.floor(lines / 10) + 1,
    score: state.score + [0, 100, 300, 500, 800][cleared] * state.level,
    phase: over ? "over" : "running",
    fallMs: 0,
    lockMs: 0,
    resets: 0,
  };
}
export function hardDrop(
  state: TetrisState,
  random = Math.random,
): TetrisState {
  if (state.phase !== "running") return state;
  const active = ghost(state);
  return lock(
    { ...state, active, score: state.score + 2 * (active.y - state.active.y) },
    random,
  );
}
export function advance(
  state: TetrisState,
  elapsed: number,
  random = Math.random,
): TetrisState {
  if (state.phase !== "running") return state;
  const interval = Math.max(80, 800 * Math.pow(0.82, state.level - 1));
  const wasGrounded = !fits(state.board, {
    ...state.active,
    y: state.active.y + 1,
  });
  let active = state.active,
    fallMs = state.fallMs + elapsed;
  while (fallMs >= interval) {
    fallMs -= interval;
    const next = { ...active, y: active.y + 1 };
    if (!fits(state.board, next)) {
      fallMs %= interval;
      break;
    }
    active = next;
  }
  const grounded = !fits(state.board, { ...active, y: active.y + 1 }),
    lockMs = grounded ? (wasGrounded ? state.lockMs + elapsed : 0) : 0;
  const next = { ...state, active, fallMs, lockMs };
  return lockMs >= 500 ? lock(next, random) : next;
}
