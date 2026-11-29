import { useEffect, useState } from "react";

const key = (scope: string, email: string) =>
  `htw.cooldown:${scope}:${email.trim().toLowerCase()}`;

export function cooldownRemaining(
  scope: string,
  email: string,
  now = Date.now(),
) {
  const deadline = Number(sessionStorage.getItem(key(scope, email)));
  return Number.isFinite(deadline)
    ? Math.max(0, Math.ceil((deadline - now) / 1000))
    : 0;
}

export function saveCooldown(
  scope: string,
  email: string,
  seconds: number,
  now = Date.now(),
) {
  const duration = Number.isFinite(seconds)
    ? Math.max(0, Math.ceil(seconds))
    : 0;
  sessionStorage.setItem(key(scope, email), String(now + duration * 1000));
  return duration;
}

export function useEmailCooldown(scope: string, email: string) {
  const [remaining, setRemaining] = useState(() =>
    cooldownRemaining(scope, email),
  );
  useEffect(() => {
    const update = () => setRemaining(cooldownRemaining(scope, email));
    update();
    const timer = setInterval(update, 1000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [scope, email]);
  return [
    remaining,
    (seconds: number) => setRemaining(saveCooldown(scope, email, seconds)),
  ] as const;
}
