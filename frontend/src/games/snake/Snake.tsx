import { useId, useRef, useState, type KeyboardEvent } from "react";
import { ArrowUp, ArrowDown, ArrowLeft, ArrowRight } from "lucide-react";
import { GamePage, GameCompanions, GameRules } from "../GameChrome";
import { SoloActions, SoloOverlay } from "../SoloFrame";
import { useAutoPause, useBest, useGameClock } from "../solo";
import {
  newSnake,
  snakeStep,
  steer,
  SNAKE_SIZE,
  type Direction,
} from "./engine";
import "../games.css";
import "../solo.css";

export default function Snake() {
  const [state, setState] = useState(() => newSnake()),
    field = useRef<HTMLDivElement>(null),
    swipe = useRef<{ x: number; y: number } | null>(null),
    pattern = "snake" + useId().replaceAll(":", "");
  const best = useBest("htw.snake.best.v1", state.score);
  const pause = () =>
    setState((s) => (s.phase === "running" ? { ...s, phase: "paused" } : s));
  useGameClock(
    state.phase === "running",
    Math.max(75, 180 - Math.floor(state.score / 50) * 12),
    () => setState((s) => snakeStep(s)),
  );
  useAutoPause(state.phase === "running", pause);
  const start = () => {
    setState((s) =>
      s.phase === "paused"
        ? { ...s, phase: "running" }
        : { ...newSnake(), phase: "running" },
    );
    field.current?.focus();
  };
  const restart = () => {
    setState(newSnake());
    field.current?.focus();
  };
  const turn = (d: Direction) => {
    setState((s) => steer(s, d));
    field.current?.focus();
  };
  function key(e: KeyboardEvent) {
    if ((e.target as HTMLElement).closest("details")) return;
    if (
      (e.target as HTMLElement).closest("button") &&
      [" ", "Enter"].includes(e.key)
    )
      return;
    const direction: Record<string, Direction> = {
      ArrowUp: "up",
      w: "up",
      ArrowDown: "down",
      s: "down",
      ArrowLeft: "left",
      a: "left",
      ArrowRight: "right",
      d: "right",
    };
    if (direction[e.key]) {
      e.preventDefault();
      turn(direction[e.key]);
    } else if ([" ", "p", "P", "Escape"].includes(e.key)) {
      e.preventDefault();
      if (!e.repeat) {
        if (state.phase === "running") pause();
        else if (state.phase === "paused") start();
      }
    }
  }
  const head = state.body[0],
    eyes =
      state.direction === "left"
        ? [-0.18, -0.1]
        : state.direction === "right"
          ? [0.18, -0.1]
          : state.direction === "up"
            ? [-0.1, -0.18]
            : [-0.1, 0.18];
  return (
    <GamePage title="贪吃蛇" eyebrow="SNAKE · SOLO">
      <section className="game-layout solo-game solo-snake" onKeyDown={key}>
        <div className="game-stage">
          <div
            className="solo-field snake-field"
            ref={field}
            tabIndex={0}
            aria-label="贪吃蛇操作区域"
            data-phase={state.phase}
            onTouchStart={(e) => {
              const t = e.touches[0];
              swipe.current = { x: t.clientX, y: t.clientY };
            }}
            onTouchEnd={(e) => {
              const start = swipe.current;
              swipe.current = null;
              if (!start) return;
              const t = e.changedTouches[0],
                dx = t.clientX - start.x,
                dy = t.clientY - start.y;
              if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return;
              turn(
                Math.abs(dx) > Math.abs(dy)
                  ? dx > 0
                    ? "right"
                    : "left"
                  : dy > 0
                    ? "down"
                    : "up",
              );
            }}
          >
            <svg
              viewBox={"0 0 " + SNAKE_SIZE + " " + SNAKE_SIZE}
              role="img"
              aria-label="贪吃蛇游戏区域，20 行 20 列"
            >
              <defs>
                <pattern
                  id={pattern}
                  width="2"
                  height="2"
                  patternUnits="userSpaceOnUse"
                >
                  <rect width="2" height="2" fill="#edf3df" />
                  <path d="M0 0h1v1H0zM1 1h1v1H1z" fill="#f6f7e8" />
                </pattern>
              </defs>
              <rect width="20" height="20" fill={"url(#" + pattern + ")"} />
              {state.food && (
                <g
                  className="snake-food"
                  transform={
                    "translate(" +
                    (state.food.x + 0.5) +
                    " " +
                    (state.food.y + 0.5) +
                    ")"
                  }
                >
                  <path
                    d="M0-.23C-.5-.55-.58.6 0 .4c.58.2.5-.95 0-.63"
                    fill="#df947b"
                  />
                  <path
                    d="M0-.25q0-.38.3-.35"
                    stroke="#708953"
                    strokeWidth=".1"
                    fill="none"
                  />
                </g>
              )}
              {state.body.map((p, i) => (
                <rect
                  key={p.x + "," + p.y}
                  x={p.x + 0.05}
                  y={p.y + 0.05}
                  width=".9"
                  height=".9"
                  rx=".24"
                  fill={i === 0 ? "#527654" : "#85a86b"}
                />
              ))}
              <circle
                cx={head.x + 0.5 + eyes[0]}
                cy={head.y + 0.5 + eyes[1]}
                r=".07"
                fill="#fffbed"
              />
              <circle
                cx={
                  head.x +
                  0.5 +
                  (state.direction === "left" || state.direction === "right"
                    ? eyes[0]
                    : -eyes[0])
                }
                cy={
                  head.y +
                  0.5 +
                  (state.direction === "left" || state.direction === "right"
                    ? -eyes[1]
                    : eyes[1])
                }
                r=".07"
                fill="#fffbed"
              />
            </svg>
            <SoloOverlay phase={state.phase} character="sora" onStart={start} />
          </div>
        </div>
        <aside className="game-info" aria-label="贪吃蛇信息与操作">
          <div className="solo-stats">
            <span>
              得分 <output aria-label="本局得分">{state.score}</output>
            </span>
            <span>
              最高分 <output aria-label="最高分">{best}</output>
            </span>
          </div>
          <SoloActions
            phase={state.phase}
            onPause={pause}
            onRestart={restart}
          />
          <div className="snake-pad" aria-label="方向控制">
            {(
              [
                ["up", ArrowUp, "向上"],
                ["left", ArrowLeft, "向左"],
                ["down", ArrowDown, "向下"],
                ["right", ArrowRight, "向右"],
              ] as const
            ).map(([d, Icon, label]) => (
              <button
                className={"snake-pad-" + d}
                key={d}
                type="button"
                aria-label={label}
                onClick={() => turn(d)}
              >
                <Icon size={22} />
              </button>
            ))}
          </div>
          <GameRules onOpen={pause}>
            <p>
              20×20 场地，吃到食物增长并得 10
              分；碰到墙壁或自己则结束，填满场地获胜。
            </p>
            <p>
              方向键或 WASD 转向，空格 / P
              暂停、继续。手机可滑动场地或使用方向按钮。切换标签页或窗口失焦会自动暂停。
            </p>
            <p>最高分仅保存在当前浏览器。</p>
          </GameRules>
          <GameCompanions left="sora" right="poppo" />
        </aside>
      </section>
    </GamePage>
  );
}
