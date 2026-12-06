import type { ReactNode } from "react";
import type { Phase } from "./solo";
import { Button } from "../shared/ui";
import {
  CharacterBadge,
  type OrangeJuiceCharacter,
} from "../shared/CharacterCard";

export function SoloOverlay({
  phase,
  character,
  onStart,
}: {
  phase: Phase;
  character: OrangeJuiceCharacter;
  onStart: () => void;
}) {
  if (phase === "running") return null;
  const title = {
    ready: "准备开始",
    paused: "已暂停",
    over: "游戏结束",
    won: "完成啦！",
  }[phase];
  return (
    <div className="solo-overlay">
      <div>
        <CharacterBadge character={character} />
        <strong role="status">{title}</strong>
        <Button className="primary" character={character} onClick={onStart}>
          {phase === "ready"
            ? "开始游戏"
            : phase === "paused"
              ? "继续游戏"
              : "再来一局"}
        </Button>
      </div>
    </div>
  );
}
export function SoloActions({
  phase,
  onPause,
  onRestart,
  children,
}: {
  phase: Phase;
  onPause: () => void;
  onRestart: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="solo-actions">
      {phase === "running" && <Button onClick={onPause}>暂停游戏</Button>}
      {(phase === "running" || phase === "paused") && (
        <Button onClick={onRestart}>重新开始</Button>
      )}
      {children}
    </div>
  );
}
