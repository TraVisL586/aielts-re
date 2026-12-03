import { useCallback, useEffect, useRef, useState } from "react";
import type { WritingTaskType } from "../../types/writing";

export function useWritingTimer(enabled: boolean, taskType?: WritingTaskType) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [status, setStatus] = useState<"running" | "paused" | "stopped">("stopped");
  const accumulatedMs = useRef(0);
  const segmentStart = useRef<number | null>(null);
  const interval = useRef<ReturnType<typeof setInterval> | null>(null);
  const clear = useCallback(() => {
    if (interval.current !== null) clearInterval(interval.current);
    interval.current = null;
  }, []);
  const halt = useCallback(
    (next: "paused" | "stopped") => {
      if (segmentStart.current !== null) accumulatedMs.current += Date.now() - segmentStart.current;
      segmentStart.current = null;
      clear();
      const seconds = Math.floor(accumulatedMs.current / 1000);
      setElapsedSeconds(seconds);
      setStatus(next);
      return seconds;
    },
    [clear],
  );
  const pause = useCallback(() => halt("paused"), [halt]);
  const stop = useCallback(() => halt("stopped"), [halt]);
  const resume = useCallback(() => {
    if (!enabled || segmentStart.current !== null) return;
    segmentStart.current = Date.now();
    setStatus("running");
    interval.current = setInterval(() => {
      setElapsedSeconds(
        Math.floor(
          (accumulatedMs.current + (segmentStart.current === null ? 0 : Date.now() - segmentStart.current)) / 1000,
        ),
      );
    }, 250);
  }, [enabled]);
  const restart = useCallback(() => {
    clear();
    accumulatedMs.current = 0;
    segmentStart.current = null;
    setElapsedSeconds(0);
    setStatus("stopped");
    resume();
  }, [clear, resume]);
  useEffect(() => {
    restart();
    return () => {
      clear();
      segmentStart.current = null;
    };
  }, [restart, clear, taskType]);
  return { elapsedSeconds, status, pause, resume, restart, stop };
}
