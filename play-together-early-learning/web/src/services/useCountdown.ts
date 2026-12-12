import { useCallback, useEffect, useState } from "react";
import { secondsUntil } from "./countdown";

export function useCountdown() {
  const [deadline, setDeadline] = useState<number | null>(null);
  const [left, setLeft] = useState(0);
  const start = useCallback((seconds: number) => {
    setDeadline(seconds > 0 ? Date.now() + seconds * 1000 : null);
    setLeft(seconds);
  }, []);

  useEffect(() => {
    if (deadline === null) return;
    const tick = () => {
      const remaining = secondsUntil(deadline, Date.now());
      setLeft(remaining);
      if (!remaining) setDeadline(null);
    };
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("pageshow", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("pageshow", tick);
    };
  }, [deadline]);

  return [left, start] as const;
}
