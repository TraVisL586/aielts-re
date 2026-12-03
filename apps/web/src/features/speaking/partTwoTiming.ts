import { useEffect, useState } from "react";

export const PART_TWO_PREPARATION_SECONDS = 60;
export const PART_TWO_ANSWER_SECONDS = 120;

export function countdownTime(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

export function useCountdown(deadline: number | null) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (deadline === null) return;
    setNow(Date.now());
    if (Date.now() >= deadline) return;
    const interval = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= deadline) window.clearInterval(interval);
    }, 200);
    return () => window.clearInterval(interval);
  }, [deadline]);
  return deadline === null ? null : Math.max(0, Math.ceil((deadline - Math.max(now, Date.now())) / 1000));
}
