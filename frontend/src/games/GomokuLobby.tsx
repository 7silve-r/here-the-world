import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Shuffle, Link2 } from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../shared/hooks";
import { Button, Loading, Notice } from "../shared/ui";
import { GamePage, GameCompanions, GameRules } from "./GameChrome";
import { invitationCode } from "./gomoku";
import "./games.css";
export default function GomokuLobby() {
  const navigate = useNavigate(),
    [search] = useSearchParams(),
    { session } = useAuth();
  const [code, setCode] = useState(search.get("invite") || "");
  const current = useQuery({
    queryKey: ["gomoku-current", session?.user.id],
    queryFn: ({ signal }) => api("getCurrentGomoku", undefined, { signal }),
    refetchOnWindowFocus: true,
  });
  const action = useMutation({
    mutationFn: (kind: "quick" | "invite" | "join") =>
      kind === "quick"
        ? api("quickGomoku")
        : kind === "invite"
          ? api("createGomokuRoom")
          : api("joinGomokuRoom", { code: invitationCode(code) }),
    onSuccess: (room) =>
      navigate("/games/gomoku/" + encodeURIComponent(room.id)),
  });
  const busy = action.isPending || current.isPending;
  return (
    <GamePage title="五子棋" eyebrow="GOMOKU · ONLINE">
      <div className="game-layout game-lobby-layout">
        <section className="game-lobby">
          <h2>找一位对手，开一局</h2>
          <Notice error={action.error || current.error} />
          {current.isPending ? (
            <Loading />
          ) : current.data?.room ? (
            <div className="game-resume">
              <span>
                {current.data.room.status === "WAITING"
                  ? "有一局正在等待对手"
                  : "有一局尚未结束"}
              </span>
              <Link
                className="button primary"
                to={"/games/gomoku/" + encodeURIComponent(current.data.room.id)}
              >
                返回棋局 <ArrowRight size={15} />
              </Link>
            </div>
          ) : (
            <div className="game-lobby-actions">
              <Button
                className="primary"
                busy={action.isPending && action.variables === "quick"}
                disabled={busy}
                onClick={() => action.mutate("quick")}
              >
                <Shuffle size={16} />
                寻找对手
              </Button>
              <Button
                busy={action.isPending && action.variables === "invite"}
                disabled={busy}
                onClick={() => action.mutate("invite")}
              >
                <Link2 size={16} />
                创建邀请房间
              </Button>
            </div>
          )}
          <form
            className="game-code-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy) action.mutate("join");
            }}
          >
            <label className="field">
              房间码或邀请链接
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                maxLength={512}
                autoComplete="off"
                spellCheck={false}
                placeholder="输入朋友分享的房间码"
              />
            </label>
            <Button
              type="submit"
              disabled={busy || !code.trim()}
              busy={action.isPending && action.variables === "join"}
            >
              加入房间
            </Button>
          </form>
        </section>
        <aside className="game-info" aria-label="五子棋规则">
          <GameRules>
            <p>15×15 个落子点，黑棋先行，连续五子或以上获胜，无禁手。</p>
            <p>
              等待保留 15 分钟；对局连续 30
              分钟无人落子会结束。刷新或短暂离线可恢复，主动退出视为认输。
            </p>
          </GameRules>
          <GameCompanions />
        </aside>
      </div>
    </GamePage>
  );
}
