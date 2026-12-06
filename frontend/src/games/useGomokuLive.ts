import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";

export function useGomokuLive(
  roomId: string,
  userId: string | undefined,
  enabled: boolean,
) {
  const cache = useQueryClient(),
    [connected, setConnected] = useState(false);
  useEffect(() => {
    setConnected(false);
    if (!enabled || !userId) return;
    let stopped = false,
      socket: WebSocket | undefined,
      retry: ReturnType<typeof setTimeout> | undefined;
    let heartbeat: ReturnType<typeof setInterval> | undefined,
      attempt = 0,
      lastPong = 0;
    const controller = new AbortController();
    const key = ["gomoku-room", userId, roomId];
    const invalidate = () => void cache.invalidateQueries({ queryKey: key });
    const schedule = () => {
      if (stopped) return;
      setConnected(false);
      if (heartbeat) clearInterval(heartbeat);
      retry = setTimeout(
        () => void connect(),
        Math.min(30_000, 1000 * 2 ** Math.min(attempt++, 5)),
      );
    };
    const connect = async () => {
      try {
        const result = await api("connectGomokuRoom", undefined, {
          params: { roomId },
          signal: controller.signal,
        });
        if (stopped) return;
        const url = new URL(
          "/api/v1/games/gomoku/socket",
          window.location.href,
        );
        url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
        socket = new WebSocket(url, ["htw-gomoku", result.ticket]);
        socket.onopen = () => {
          if (stopped) {
            socket?.close();
            return;
          }
          attempt = 0;
          lastPong = Date.now();
          setConnected(true);
          invalidate();
          heartbeat = setInterval(() => {
            if (Date.now() - lastPong > 45_000) socket?.close();
            else if (socket?.readyState === WebSocket.OPEN) socket.send("ping");
          }, 20_000);
        };
        socket.onmessage = (event) => {
          try {
            const message = JSON.parse(event.data);
            if (message.type === "PONG") lastPong = Date.now();
            else if (
              message.type === "READY" ||
              message.type === "ROOM_CHANGED"
            )
              invalidate();
          } catch {
            socket?.close();
          }
        };
        socket.onclose = schedule;
        socket.onerror = () => socket?.close();
      } catch {
        schedule();
      }
    };
    void connect();
    return () => {
      stopped = true;
      controller.abort();
      clearTimeout(retry);
      clearInterval(heartbeat);
      if (socket) {
        socket.onclose = null;
        socket.close();
      }
    };
  }, [roomId, userId, enabled, cache]);
  return connected;
}
