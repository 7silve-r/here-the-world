import { useId, useRef, useState, type KeyboardEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowDown,
  ChevronsDown,
  RotateCw,
} from "lucide-react";
import { GamePage, GameRules, GameCompanions } from "../GameChrome";
import { SoloActions, SoloOverlay } from "../SoloFrame";
import { useBest, useAutoPause, useGameClock } from "../solo";
import {
  advance,
  cells,
  ghost,
  hardDrop,
  movePiece,
  newTetris,
  rotatePiece,
  softDrop,
  HIDDEN,
  SHAPES,
  type Kind,
  type TetrisState,
} from "./engine";
import "../games.css";
import "../solo.css";

const colors: Record<Kind, string> = {
  I: "#7faeb7",
  J: "#8d9fc5",
  L: "#d9a177",
  O: "#d9c780",
  S: "#9db77a",
  T: "#b49cbd",
  Z: "#d7979b",
};
export default function Tetris() {
  const [state, setState] = useState(() => newTetris()),
    field = useRef<HTMLDivElement>(null),
    held = useRef({ horizontal: 0, repeatAt: 0, down: false }),
    pattern = "blocks" + useId().replaceAll(":", "");
  const best = useBest("htw.tetris.best.v1", state.score);
  const clear = () => {
    held.current = { horizontal: 0, repeatAt: 0, down: false };
  };
  const pause = () => {
    clear();
    setState((s) => (s.phase === "running" ? { ...s, phase: "paused" } : s));
  };
  const start = () => {
    clear();
    setState((s) =>
      s.phase === "paused"
        ? { ...s, phase: "running" }
        : { ...newTetris(), phase: "running" },
    );
    field.current?.focus();
  };
  const restart = () => {
    clear();
    setState(newTetris());
    field.current?.focus();
  };
  useAutoPause(state.phase === "running", pause);
  useGameClock(state.phase === "running", 40, () => {
    const h = held.current;
    let dx = 0;
    if (h.horizontal) {
      h.repeatAt += 40;
      if (h.repeatAt >= 60) {
        h.repeatAt = 0;
        dx = h.horizontal;
      }
    }
    const down = h.down;
    setState((s) => {
      let next = advance(s, 40);
      if (dx) next = movePiece(next, dx);
      return down ? softDrop(next) : next;
    });
  });
  const act = (fn: (s: TetrisState) => TetrisState) => {
    setState(fn);
    field.current?.focus();
  };
  function key(e: KeyboardEvent) {
    if ((e.target as HTMLElement).closest("details")) return;
    if (
      (e.target as HTMLElement).closest("button") &&
      [" ", "Enter"].includes(e.key)
    )
      return;
    if (
      ![
        "ArrowLeft",
        "ArrowRight",
        "ArrowDown",
        "ArrowUp",
        " ",
        "x",
        "X",
        "z",
        "Z",
        "p",
        "P",
        "Escape",
      ].includes(e.key)
    )
      return;
    e.preventDefault();
    if (e.repeat) return;
    if (["p", "P", "Escape"].includes(e.key)) {
      if (state.phase === "running") pause();
      else if (state.phase === "paused") start();
      return;
    }
    if (state.phase !== "running") return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      held.current.horizontal = e.key === "ArrowLeft" ? -1 : 1;
      held.current.repeatAt = -120;
      act((s) => movePiece(s, held.current.horizontal));
    } else if (e.key === "ArrowDown") {
      held.current.down = true;
      act(softDrop);
    } else if (e.key === " ") act((s) => hardDrop(s));
    else act((s) => rotatePiece(s, e.key !== "z" && e.key !== "Z"));
  }
  function release(key: string) {
    if (key === "ArrowDown") held.current.down = false;
    if (
      (key === "ArrowLeft" && held.current.horizontal === -1) ||
      (key === "ArrowRight" && held.current.horizontal === 1)
    )
      held.current.horizontal = 0;
  }
  const landing = ghost(state),
    next = state.queue[0],
    shape = SHAPES[next];
  return (
    <GamePage title="俄罗斯方块" eyebrow="FALLING BLOCKS · SOLO">
      <section
        className="game-layout solo-game solo-tetris"
        onKeyDown={key}
        onKeyUp={(e) => release(e.key)}
      >
        <div className="game-stage tetris-play">
          <div
            className="solo-field tetris-field"
            tabIndex={0}
            ref={field}
            aria-label="俄罗斯方块操作区域"
            data-phase={state.phase}
          >
            <svg
              viewBox="0 0 10 20"
              role="img"
              aria-label="俄罗斯方块游戏区域，10 列 20 行"
            >
              <defs>
                <pattern
                  id={pattern}
                  width="1"
                  height="1"
                  patternUnits="userSpaceOnUse"
                >
                  <rect width="1" height="1" fill="#f0f2e5" />
                  <path
                    d="M1 0H0V1"
                    fill="none"
                    stroke="#d8dfc9"
                    strokeWidth=".025"
                  />
                </pattern>
              </defs>
              <rect width="10" height="20" fill={"url(#" + pattern + ")"} />
              {state.board.flatMap((row, y) =>
                row.flatMap((kind, x) =>
                  kind && y >= HIDDEN ? (
                    <rect
                      key={x + "," + y}
                      x={x + 0.04}
                      y={y - HIDDEN + 0.04}
                      width=".92"
                      height=".92"
                      rx=".1"
                      fill={colors[kind]}
                      stroke="#fffbeb"
                      strokeWidth=".04"
                    />
                  ) : (
                    []
                  ),
                ),
              )}
              {state.phase !== "over" &&
                cells(landing)
                  .filter((p) => p.y >= HIDDEN)
                  .map((p) => (
                    <rect
                      key={"g" + p.x + "," + p.y}
                      x={p.x + 0.08}
                      y={p.y - HIDDEN + 0.08}
                      width=".84"
                      height=".84"
                      rx=".1"
                      fill={colors[state.active.kind]}
                      fillOpacity=".2"
                      stroke={colors[state.active.kind]}
                      strokeWidth=".045"
                    />
                  ))}
              {state.phase !== "over" &&
                cells(state.active)
                  .filter((p) => p.y >= HIDDEN)
                  .map((p) => (
                    <rect
                      key={"a" + p.x + "," + p.y}
                      x={p.x + 0.04}
                      y={p.y - HIDDEN + 0.04}
                      width=".92"
                      height=".92"
                      rx=".1"
                      fill={colors[state.active.kind]}
                      stroke="#fffbea"
                      strokeWidth=".05"
                    />
                  ))}
            </svg>
            <SoloOverlay phase={state.phase} character="hime" onStart={start} />
          </div>
        </div>
        <aside className="game-info" aria-label="俄罗斯方块信息与操作">
          <div className="tetris-matrix">
            <div className="tetris-scores">
              {(
                [
                  ["得分", state.score, "本局得分"],
                  ["最高分", best, "最高分"],
                  ["等级", state.level, "当前等级"],
                  ["消行", state.lines, "消除行数"],
                ] as const
              ).map(([label, value, aria]) => (
                <span key={label}>
                  {label}
                  <output aria-label={aria}>{value}</output>
                </span>
              ))}
            </div>
            <div className="tetris-next">
              <span>下一块</span>
              <svg
                viewBox="0 0 4 4"
                role="img"
                aria-label={"下一块：" + next}
                data-kind={next}
              >
                {shape.flatMap((row, y) =>
                  row.flatMap((v, x) =>
                    v ? (
                      <rect
                        key={x + "," + y}
                        x={x + (4 - shape.length) / 2 + 0.05}
                        y={y + (4 - shape.length) / 2 + 0.05}
                        width=".9"
                        height=".9"
                        rx=".1"
                        fill={colors[next]}
                      />
                    ) : (
                      []
                    ),
                  ),
                )}
              </svg>
            </div>
          </div>
          <SoloActions
            phase={state.phase}
            onPause={pause}
            onRestart={restart}
          />
          <div className="tetris-touch" aria-label="方块控制">
            {(
              [
                ["ArrowLeft", ArrowLeft, "向左移动"],
                ["ArrowRight", ArrowRight, "向右移动"],
                ["ArrowDown", ArrowDown, "软降"],
              ] as const
            ).map(([k, Icon, label]) => (
              <button
                type="button"
                key={k}
                aria-label={label}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  if (state.phase !== "running") return;
                  if (k === "ArrowDown") {
                    held.current.down = true;
                    act(softDrop);
                  } else {
                    held.current.horizontal = k === "ArrowLeft" ? -1 : 1;
                    held.current.repeatAt = -120;
                    act((s) => movePiece(s, k === "ArrowLeft" ? -1 : 1));
                  }
                }}
                onPointerUp={() => release(k)}
                onPointerCancel={() => release(k)}
              >
                <Icon size={22} />
              </button>
            ))}
            <button
              type="button"
              aria-label="旋转方块"
              onClick={() => act((s) => rotatePiece(s))}
            >
              <RotateCw size={21} />
            </button>
            <button
              type="button"
              className="tetris-drop"
              aria-label="直接落底"
              onClick={() => act((s) => hardDrop(s))}
            >
              <ChevronsDown size={21} />
              直接落底
            </button>
          </div>
          <GameRules onOpen={pause}>
            <p>
              10 列、20 行可见场地。填满一行即可消除；每消除 10
              行升一级。七种方块按随机袋依次出现。
            </p>
            <p>
              ← → 移动，↑ / X 顺时针旋转，Z 逆时针旋转，↓ 软降，空格直接落底，P
              暂停 / 继续。手机使用操作按钮，左右和软降可长按。
            </p>
            <p>
              一次消除 1 / 2 / 3 / 4 行分别得 100 / 300 / 500 / 800 ×
              当前等级分。软降每格 1 分，直接落底每格 2 分。基础踢墙、落地延迟
              0.5 秒，堆到顶部结束；最高分保存在当前浏览器。
            </p>
          </GameRules>
          <GameCompanions left="hime" right="peat" />
        </aside>
      </section>
    </GamePage>
  );
}
