import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Check,
  Copy,
  Link2,
  Radio,
  RefreshCw,
  Trophy,
  Users,
} from "lucide-react";
import { api } from "../api/client";
import type { GomokuMoveInput, GomokuRoom as Room } from "../api/generated";
import { useAuth } from "../shared/hooks";
import { Button, Loading, Notice, Page } from "../shared/ui";
import { UserName } from "../shared/UserName";
import GomokuBoard from "./GomokuBoard";
import { roomMessage } from "./gomoku";
import { useGomokuLive } from "./useGomokuLive";
import { GamePage, GameCompanions, GameRules } from "./GameChrome";
import "./games.css";

export default function GomokuRoom() {
  const { roomId = "" } = useParams(),
    { session } = useAuth(),
    cache = useQueryClient(),
    navigate = useNavigate();
  const key = ["gomoku-room", session?.user.id, roomId];
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) =>
      api("getGomokuRoom", undefined, { params: { roomId }, signal }),
    refetchInterval: (q) =>
      q.state.data && ["FINISHED", "CANCELLED"].includes(q.state.data.status)
        ? false
        : 5000,
    refetchOnWindowFocus: true,
    retry: 1,
    structuralSharing: (old, incoming) =>
      old && (old as Room).version > (incoming as Room).version
        ? old
        : incoming,
  });
  const room = query.data,
    active = !!room && ["WAITING", "PLAYING"].includes(room.status);
  const connected = useGomokuLive(roomId, session?.user.id, active);
  const pending = useRef<GomokuMoveInput | null>(null);
  const [copied, setCopied] = useState(""),
    [confirm, setConfirm] = useState(false),
    [copyError, setCopyError] = useState<unknown>();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (confirm) dialog.current?.showModal();
    else dialog.current?.close();
  }, [confirm]);
  const save = (next: Room) =>
    cache.setQueryData<Room>(key, (old) =>
      old && old.version > next.version ? old : next,
    );
  const place = useMutation({
    mutationFn: (input: GomokuMoveInput) =>
      api("placeGomokuMove", input, { params: { roomId } }),
    onSuccess: (next) => {
      pending.current = null;
      save(next);
    },
    onError: () => void query.refetch(),
  });
  useEffect(() => {
    const input = pending.current;
    if (
      place.isError &&
      input &&
      room &&
      room.version > input.version &&
      room.moves.some(
        (move) =>
          move.row === input.row &&
          move.column === input.column &&
          move.stone === room.yourStone,
      )
    ) {
      pending.current = null;
      place.reset();
    }
  }, [room, place.isError, place.reset]);
  const leave = useMutation({
    mutationFn: () => api("leaveGomokuRoom", undefined, { params: { roomId } }),
    onSuccess: (next) => {
      save(next);
      setConfirm(false);
      void cache.invalidateQueries({ queryKey: ["gomoku-current"] });
    },
  });
  const again = useMutation({
    mutationFn: () => api("quickGomoku"),
    onSuccess: (next) =>
      navigate(`/games/gomoku/${encodeURIComponent(next.id)}`),
  });
  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setCopyError(undefined);
    } catch {
      setCopyError(new Error("无法自动复制，请手动选中下方房间码或邀请链接。"));
    }
  }
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(""), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  if (!room)
    return (
      <Page title="五子棋" eyebrow="GOMOKU">
        <Link className="game-back" to="/games/gomoku">
          ← 返回大厅
        </Link>
        {query.isPending ? (
          <Loading />
        ) : (
          <>
            <Notice error={query.error} />
            <Button onClick={() => void query.refetch()}>重新读取</Button>
          </>
        )}
      </Page>
    );
  const invitation = room.inviteCode
    ? `${window.location.origin}/games/gomoku?invite=${encodeURIComponent(room.inviteCode)}`
    : "";
  return (
    <GamePage title="五子棋" eyebrow="GOMOKU · ONLINE">
      <Notice
        error={
          query.error || place.error || leave.error || again.error || copyError
        }
      />
      <div className="game-layout gomoku-layout" data-live={connected}>
        <section className="game-stage gomoku-play" aria-label="对局区域">
          <GomokuBoard
            key={room.id}
            room={room}
            busy={place.isPending || leave.isPending}
            onPlace={(row, column) => {
              if (place.isPending) return;
              const old = pending.current;
              const input =
                old &&
                old.row === row &&
                old.column === column &&
                old.version === room.version
                  ? old
                  : {
                      row,
                      column,
                      version: room.version,
                      requestId: crypto.randomUUID(),
                    };
              pending.current = input;
              place.mutate(input);
            }}
          />
        </section>
        <aside className="game-info" aria-label="五子棋信息与操作">
          <div className="gomoku-status" role="status" aria-live="polite">
            <span>
              {room.status === "FINISHED" ? (
                <Trophy size={18} />
              ) : (
                <Users size={18} />
              )}{" "}
              {roomMessage(room)}
            </span>
            <small>第 {room.moves.length} 手</small>
          </div>
          <section className="game-seats" aria-label="对局玩家">
            {(["BLACK", "WHITE"] as const).map((stone) => {
              const player = stone === "BLACK" ? room.black : room.white;
              return (
                <div
                  className={`game-seat ${room.turn === stone ? "is-turn" : ""}`}
                  key={stone}
                >
                  <span
                    className={`game-player-stone ${stone.toLowerCase()}`}
                    aria-hidden="true"
                  />
                  <div>
                    <small>
                      {stone === "BLACK" ? "黑棋 · 先手" : "白棋"}
                      {room.yourStone === stone ? " · 你" : ""}
                    </small>
                    <strong>
                      {player ? <UserName user={player} /> : "等待入座"}
                    </strong>
                  </div>
                </div>
              );
            })}
          </section>
          {active && !connected && (
            <span className="game-connection" role="status">
              <Radio size={14} />
              正在重连，棋局会自动同步
            </span>
          )}
          <div className="game-room-controls">
            <Button
              onClick={() => void query.refetch()}
              busy={query.isFetching}
            >
              <RefreshCw size={14} />
              同步棋盘
            </Button>
            {active ? (
              <Button
                onClick={() => setConfirm(true)}
                disabled={place.isPending || leave.isPending}
              >
                {room.status === "WAITING" ? "取消等待" : "认输并退出"}
              </Button>
            ) : (
              <div className="game-ended-actions">
                <Button
                  className="primary"
                  busy={again.isPending}
                  onClick={() => again.mutate()}
                >
                  再来一局
                </Button>
                <Link className="button" to="/games/gomoku">
                  返回大厅
                </Link>
              </div>
            )}
          </div>
          {room.status === "WAITING" && (
            <section className="game-invitation">
              <span className="game-kicker">
                <Link2 size={14} />
                {room.visibility === "INVITE" ? "邀请朋友入座" : "正在寻找对手"}
              </span>
              {room.inviteCode ? (
                <>
                  <p>将链接或房间码发给朋友。对方登录后即可加入。</p>
                  <label className="field">
                    房间码
                    <input
                      readOnly
                      value={room.inviteCode}
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                  <label className="field game-invite-link">
                    邀请链接
                    <input
                      readOnly
                      value={invitation}
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                  <div className="game-copy-actions">
                    <Button onClick={() => void copy(invitation, "链接")}>
                      {copied === "链接" ? (
                        <Check size={15} />
                      ) : (
                        <Copy size={15} />
                      )}
                      复制链接
                    </Button>
                    <Button
                      onClick={() => void copy(room.inviteCode!, "房间码")}
                    >
                      复制房间码
                    </Button>
                  </div>
                  {copied && (
                    <span role="status" className="game-copy-success">
                      已复制{copied}
                    </span>
                  )}
                </>
              ) : (
                <p>
                  其他玩家点击“寻找对手”后会加入这张棋桌。你可以保持页面打开，也可以稍后回来。
                </p>
              )}
            </section>
          )}
          <GameRules>
            <p>黑棋先行，15×15 个落子点，连续五子或以上获胜，无禁手。</p>
            <p>
              刷新或短暂离线可恢复；连续 30 分钟无人落子会结束。等待房间保留 15
              分钟，对局中主动退出视为认输。
            </p>
          </GameRules>
          <GameCompanions />
        </aside>
      </div>
      <dialog
        ref={dialog}
        className="game-dialog"
        aria-labelledby="game-leave-title"
        onCancel={(e) => {
          e.preventDefault();
          if (!leave.isPending) setConfirm(false);
        }}
      >
        <h2 id="game-leave-title">
          {room.status === "WAITING" ? "取消等待？" : "认输并退出这局？"}
        </h2>
        <p>
          {room.status === "WAITING"
            ? "这个房间将关闭，你可以重新寻找对手。"
            : "退出后对方将获胜。只是暂时离开的话，可以关闭页面，稍后恢复棋局。"}
        </p>
        <Notice error={leave.error} />
        <div className="game-copy-actions">
          <Button disabled={leave.isPending} onClick={() => setConfirm(false)}>
            继续等待或对局
          </Button>
          <Button
            className="primary"
            busy={leave.isPending}
            onClick={() => leave.mutate()}
          >
            确认退出
          </Button>
        </div>
      </dialog>
    </GamePage>
  );
}
