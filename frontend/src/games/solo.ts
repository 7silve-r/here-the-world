import { useEffect, useRef, useState } from "react";
export type Phase = "ready" | "running" | "paused" | "over" | "won";

export function readBest(key: string) {
  try {
    const n = Number(localStorage.getItem(key));
    return Number.isSafeInteger(n) && n >= 0 ? n : 0;
  } catch {
    return 0;
  }
}
export function useBest(key: string, score: number) {
  const [best, setBest] = useState(() => readBest(key));
  useEffect(() => {
    const next = Math.max(readBest(key), score);
    setBest((old) => Math.max(old, next));
    try {
      localStorage.setItem(key, String(next));
    } catch {
      /* Playing remains available when browser storage is disabled. */
    }
  }, [key, score]);
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key === key) setBest((old) => Math.max(old, readBest(key)));
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key]);
  return Math.max(best, score);
}

export function useGameClock(
  running: boolean,
  delay: number,
  tick: () => void,
) {
  const latest = useRef(tick);
  latest.current = tick;
  useEffect(() => {
    if (!running) return;
    let frame = 0,
      last = performance.now();
    const run = (now: number) => {
      if (now - last >= delay) {
        last = now;
        latest.current();
      }
      frame = requestAnimationFrame(run);
    };
    frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
  }, [running, delay]);
}

export function useAutoPause(running: boolean, pause: () => void) {
  const latest = useRef(pause);
  latest.current = pause;
  useEffect(() => {
    if (!running) return;
    const stop = () => latest.current(),
      hidden = () => {
        if (document.hidden) stop();
      };
    window.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", hidden);
    hidden();
    return () => {
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [running]);
}
