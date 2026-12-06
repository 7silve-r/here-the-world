import { useState, type KeyboardEvent } from "react";
import type { GomokuRoom } from "../api/generated";

export default function GomokuBoard({
  room,
  busy,
  onPlace,
}: {
  room: GomokuRoom;
  busy: boolean;
  onPlace: (row: number, column: number) => void;
}) {
  const [focus, setFocus] = useState(112);
  const occupied = new Map(room.moves.map((m) => [m.row * 15 + m.column, m]));
  const winners = new Set(room.winningLine.map((c) => c.row * 15 + c.column));
  const canPlay =
    !busy && room.status === "PLAYING" && room.turn === room.yourStone;
  function key(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const delta: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -15,
      ArrowDown: 15,
    };
    if (!(event.key in delta)) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(224, index + delta[event.key]));
    setFocus(next);
    event.currentTarget
      .closest("[role=grid]")
      ?.querySelector<HTMLButtonElement>(`[data-cell="${next}"]`)
      ?.focus();
  }
  return (
    <div className="gomoku-board-frame">
      <div
        className="gomoku-board"
        role="grid"
        aria-label="五子棋棋盘，15 行 15 列"
        aria-rowcount={15}
        aria-colcount={15}
      >
        {Array.from({ length: 15 }, (_, row) => (
          <div role="row" className="gomoku-board-row" key={row}>
            {Array.from({ length: 15 }, (_, column) => {
              const index = row * 15 + column,
                move = occupied.get(index),
                last = move?.number === room.moves.length;
              return (
                <div
                  role="gridcell"
                  aria-rowindex={row + 1}
                  aria-colindex={column + 1}
                  key={column}
                >
                  <button
                    type="button"
                    data-cell={index}
                    data-winning={winners.has(index) || undefined}
                    className={`gomoku-point ${row === 0 ? "edge-top" : ""} ${row === 14 ? "edge-bottom" : ""} ${column === 0 ? "edge-left" : ""} ${column === 14 ? "edge-right" : ""}`}
                    aria-label={`第 ${row + 1} 行第 ${column + 1} 列，${move ? (move.stone === "BLACK" ? "黑棋" : "白棋") : "空位"}${last ? "，最后落子" : ""}`}
                    aria-disabled={!canPlay || !!move}
                    tabIndex={focus === index ? 0 : -1}
                    onFocus={() => setFocus(index)}
                    onKeyDown={(e) => key(e, index)}
                    onClick={() => {
                      if (canPlay && !move) onPlace(row, column);
                    }}
                  >
                    {!move &&
                      ((row === 7 && column === 7) ||
                        ([3, 11].includes(row) &&
                          [3, 11].includes(column))) && (
                        <i className="gomoku-star" aria-hidden="true" />
                      )}
                    {move && (
                      <span
                        className={`gomoku-stone ${move.stone.toLowerCase()}`}
                        aria-hidden="true"
                      >
                        {last && <i />}
                      </span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="gomoku-board-caption">
        <span>A · B · C · D · E · F · G · H · I · J · K · L · M · N · O</span>
        <span>GOMOKU</span>
      </div>
    </div>
  );
}
