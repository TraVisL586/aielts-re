import { useCallback, useEffect, useRef, useState } from "react";
import type { WritingRequest } from "../../types/writing";
import type { RunEvent, RunSnapshot } from "../../types/writingRun";
import { createWritingRun, getWritingRun, getWritingRunResult } from "../../services/writingRunService";
import { WritingApiError } from "../../services/writingService";
import { GUEST_TRIAL_EXHAUSTED_CODE, NETWORK_ERROR } from "../../services/http";

export type WritingRunProgress = {
  phase: "idle" | "submitting" | "queued" | "running" | "fetching_result" | "succeeded" | "failed";
  reconnecting: boolean;
  /** Server queue was full (503 RUN_CAPACITY_EXCEEDED): the same submission is resent automatically. */
  queueFull: boolean;
  snapshot: RunSnapshot | null;
  events: RunEvent[];
};
const initial: WritingRunProgress = {
  phase: "idle",
  reconnecting: false,
  queueFull: false,
  snapshot: null,
  events: [],
};
const RUN_CAPACITY_EXCEEDED = "RUN_CAPACITY_EXCEEDED";
const defaultTransport = { createWritingRun, getWritingRun, getWritingRunResult };
export type WritingRunTransport = typeof defaultTransport;
function delay(ms: number, signal: AbortSignal, online = false) {
  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      window.removeEventListener("online", done);
    };
    const done = () => {
      cleanup();
      resolve();
    };
    const abort = () => {
      cleanup();
      reject(new DOMException("Stopped following run", "AbortError"));
    };
    const timer = window.setTimeout(done, ms);
    signal.addEventListener("abort", abort, { once: true });
    if (online) window.addEventListener("online", done, { once: true });
    if (signal.aborted) abort();
  });
}

export function useWritingRun(transport: WritingRunTransport = defaultTransport) {
  const [progress, setProgress] = useState<WritingRunProgress>(initial);
  const active = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      active.current?.abort();
      active.current = null;
    },
    [],
  );
  const execute = useCallback(
    async (input: WritingRequest, image: File | undefined, callerSignal: AbortSignal) => {
      active.current?.abort();
      const controller = new AbortController();
      const signal = controller.signal;
      const cancel = () => controller.abort();
      callerSignal.addEventListener("abort", cancel, { once: true });
      if (callerSignal.aborted) cancel();
      active.current = controller;
      const current = () => active.current === controller && !signal.aborted;
      const update = (patch: Partial<WritingRunProgress>) => {
        if (current()) setProgress((value) => ({ ...value, ...patch }));
      };
      if (current()) setProgress({ ...initial, phase: "submitting" });
      const key = crypto.randomUUID();
      const expires = Date.now() + 24 * 60 * 60 * 1000;
      const retry = async <T>(request: (attemptSignal: AbortSignal) => Promise<T>): Promise<T> => {
        let failures = 0;
        let queueFull = false;
        while (true) {
          signal.throwIfAborted();
          if (!current()) throw new DOMException("Stale run", "AbortError");
          if (Date.now() >= expires)
            throw new Error("Đã hết thời hạn theo dõi lượt chấm. Bài viết vẫn được giữ; không tự động nộp lại.");
          const attempt = new AbortController();
          const abort = () => attempt.abort();
          signal.addEventListener("abort", abort, { once: true });
          const timeout = window.setTimeout(abort, 30000);
          try {
            const result = await request(attempt.signal);
            signal.throwIfAborted();
            update({ reconnecting: false, queueFull: false });
            return result;
          } catch (error) {
            signal.throwIfAborted();
            const transient =
              error instanceof TypeError ||
              (error instanceof DOMException && error.name === "AbortError") ||
              (error instanceof WritingApiError &&
                (error.status >= 500 ||
                  (error.status === 429 && error.code.toLowerCase() !== GUEST_TRIAL_EXHAUSTED_CODE) ||
                  error.code === NETWORK_ERROR));
            if (!transient) throw error;
            queueFull = error instanceof WritingApiError && error.code === RUN_CAPACITY_EXCEEDED;
          } finally {
            clearTimeout(timeout);
            signal.removeEventListener("abort", abort);
          }
          update({ reconnecting: true, queueFull });
          await delay([2000, 4000, 8000, 15000][Math.min(failures++, 3)], signal, true);
        }
      };
      try {
        const run = await retry((attemptSignal) => transport.createWritingRun(input, key, attemptSignal, image));
        update({ phase: "queued" });
        let cursor = 0;
        const events = new Map<number, RunEvent>();
        while (true) {
          const snapshot = await retry((attemptSignal) => transport.getWritingRun(run.run_id, cursor, attemptSignal));
          for (const event of snapshot.events) if (event.seq > cursor) events.set(event.seq, event);
          cursor = snapshot.next_seq;
          update({
            snapshot,
            events: [...events.values()].sort((a, b) => a.seq - b.seq),
            phase: snapshot.status === "queued" ? "queued" : "running",
          });
          if (snapshot.status === "failed" || snapshot.status === "interrupted") {
            throw new WritingApiError(snapshot.error!.detail, 200, snapshot.error!.code, run.run_id);
          }
          if (snapshot.has_more) continue;
          if (snapshot.status === "succeeded") {
            update({ phase: "fetching_result" });
            try {
              const result = await retry((attemptSignal) =>
                transport.getWritingRunResult(run.run_id, input, attemptSignal),
              );
              update({ phase: "succeeded" });
              return result;
            } catch (error) {
              if (!(error instanceof WritingApiError && error.status === 409 && error.code === "RUN_NOT_READY"))
                throw error;
            }
          }
          await delay(1000, signal);
        }
      } catch (error) {
        update({ phase: "failed", reconnecting: false, queueFull: false });
        throw error;
      } finally {
        callerSignal.removeEventListener("abort", cancel);
        if (active.current === controller) active.current = null;
        controller.abort();
      }
    },
    [transport],
  );
  return { progress, execute };
}
