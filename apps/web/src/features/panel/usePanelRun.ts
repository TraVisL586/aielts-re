import { useCallback, useEffect, useRef, useState } from "react";
import type { WritingRequest, WritingAssessment } from "../../types/writing";
import type { PanelEvent, PanelRunView, PublishedPanel } from "../../types/panel";
import {
  createPanelRun,
  createSingleRun,
  upgradeSingleRun,
  pollPanelRun,
  getPanelResult,
  getSingleResult,
  PanelApiError,
} from "../../services/panelService";
import { NETWORK_ERROR } from "../../services/http";

const defaultTransport = {
  createPanelRun,
  createSingleRun,
  upgradeSingleRun,
  pollPanelRun,
  getPanelResult,
  getSingleResult,
};
export type PanelTransport = typeof defaultTransport;
export type AttemptPhase =
  "submitting" | "queued" | "observing" | "reconnecting" | "paused" | "waiting" | "published" | "error" | "expired";
export type RunAttempt<T> = {
  key: string;
  input: Readonly<WritingRequest>;
  image?: File;
  sourceRunId: string | null;
  runId: string | null;
  startedAt: number;
  cursor: number;
  events: PanelEvent[];
  view: PanelRunView | null;
  creationAttempted: boolean;
  phase: AttemptPhase;
  result: T | null;
  error: PanelApiError | null;
};
type Attempts = { single: RunAttempt<WritingAssessment> | null; panel: RunAttempt<PublishedPanel> | null };
type Kind = keyof Attempts;
const settings = { pollMs: 1000, retryMs: 2000 };
const ttl = 24 * 60 * 60 * 1000;
const feedbackWaitMs = 130_000; // Covers the server's maximum 120s analysis plus its safety margin.
const denied = (e: PanelApiError) => [401, 403, 404, 410].includes(e.status);
// The server rejected the run before creating it, so resending the same key cannot duplicate work.
const queueFull = (e: unknown) =>
  e instanceof PanelApiError && e.status === 503 && e.code === "PANEL_CAPACITY_EXCEEDED";
const retryable = (e: unknown) =>
  e instanceof TypeError ||
  (e instanceof PanelApiError &&
    (e.status >= 500 || e.status === 429 || e.code === "CONNECTION_ERROR" || e.code === NETWORK_ERROR));
const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      window.removeEventListener("online", done);
      resolve();
    };
    const abort = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      window.removeEventListener("online", done);
      reject(new DOMException("Stopped observing", "AbortError"));
    };
    const timer = window.setTimeout(done, ms);
    signal.addEventListener("abort", abort, { once: true });
    window.addEventListener("online", done, { once: true });
    if (signal.aborted) abort();
  });

// Attempt state is deliberately local to this Writing screen; credentials never enter it.
// A cancelled request stops observation only. A resume always uses the saved key/ID.
export function usePanelRun(transport: PanelTransport = defaultTransport, options = settings) {
  const [state, setState] = useState<Attempts>({ single: null, panel: null });
  const saved = useRef(state);
  const active = useRef<{ kind: Kind; controller: AbortController } | null>(null);
  const commit = useCallback((next: Attempts) => {
    saved.current = next;
    setState(next);
  }, []);
  const stop = useCallback(() => {
    const old = active.current;
    if (!old) return;
    old.controller.abort();
    active.current = null;
    const a = saved.current[old.kind];
    if (a) commit({ ...saved.current, [old.kind]: { ...a, phase: "paused" } });
  }, [commit]);
  useEffect(
    () => () => {
      active.current?.controller.abort();
      active.current = null;
    },
    [],
  );
  const observe = useCallback(
    async (kind: Kind) => {
      stop();
      const a = saved.current[kind];
      if (!a) return;
      const controller = new AbortController();
      const signal = controller.signal;
      active.current = { kind, controller };
      const current = () => active.current?.controller === controller && !signal.aborted;
      const patch = (fields: Partial<RunAttempt<WritingAssessment | PublishedPanel>>) => {
        if (current()) commit({ ...saved.current, [kind]: { ...saved.current[kind], ...fields } });
      };
      const get = () => saved.current[kind]!;
      let failures = 0;
      const once = async <T>(fn: (s: AbortSignal) => Promise<T>): Promise<T> => {
        const child = new AbortController();
        const abort = () => child.abort();
        signal.addEventListener("abort", abort, { once: true });
        const timeout = window.setTimeout(abort, 30000);
        try {
          const value = await fn(child.signal);
          signal.throwIfAborted();
          return value;
        } catch (e) {
          if (!signal.aborted && child.signal.aborted)
            throw new PanelApiError("Kết nối quá thời gian 30 giây.", 0, "CONNECTION_ERROR");
          throw e;
        } finally {
          clearTimeout(timeout);
          signal.removeEventListener("abort", abort);
        }
      };
      const read = async <T>(fn: (s: AbortSignal) => Promise<T>): Promise<T> => {
        while (true) {
          signal.throwIfAborted();
          try {
            const value = await once(fn);
            failures = 0;
            return value;
          } catch (e) {
            signal.throwIfAborted();
            if (!(retryable(e) || (e instanceof DOMException && e.name === "AbortError")) || failures++ >= 3) throw e;
            patch({ phase: "reconnecting" });
          }
          await sleep(options.retryMs * Math.min(failures, 4), signal);
        }
      };
      patch({ phase: a.runId ? "observing" : "submitting", error: null });
      try {
        if (!a.runId) {
          if (Date.now() >= a.startedAt + (kind === "single" ? ttl : 30 * ttl))
            throw new PanelApiError("Yêu cầu đã hết thời hạn lưu. Không tự nộp lại.", 410, "PANEL_EXPIRED");
          if (
            a.sourceRunId &&
            !a.creationAttempted &&
            saved.current.single &&
            Date.now() >= saved.current.single.startedAt + ttl
          )
            throw new PanelApiError("Nguồn A đã hết hạn 24 giờ. Không tự nộp lại.", 410, "SOURCE_EXPIRED");
          // An ambiguous POST is only retried explicitly, with this exact saved input/key.
          let id: string;
          try {
            patch({ creationAttempted: true });
            const create = () =>
              once((s) =>
                a.sourceRunId
                  ? transport.upgradeSingleRun(a.sourceRunId, a.key, s)
                  : (kind === "single" ? transport.createSingleRun : transport.createPanelRun)(
                      a.input,
                      a.key,
                      s,
                      a.image,
                    ),
              );
            let created: Awaited<ReturnType<typeof create>> | null = null;
            for (let waits = 1; created === null; waits++) {
              try {
                created = await create();
              } catch (e) {
                signal.throwIfAborted();
                if (!queueFull(e)) throw e;
                patch({ phase: "queued" });
                await sleep(options.retryMs * Math.min(waits, 4), signal);
                patch({ phase: "submitting" });
              }
            }
            id = created.run_id;
          } catch (e) {
            if (!(e instanceof PanelApiError && e.code === "SOURCE_ALREADY_UPGRADED" && e.runId && a.sourceRunId))
              throw e;
            id = e.runId;
          }
          signal.throwIfAborted();
          patch({ runId: id, phase: "observing" });
        }
        while (current()) {
          const run = get().runId!;
          const cursor = get().cursor;
          const v = await read((s) => transport.pollPanelRun(run, cursor, s, kind === "single"));
          if (!current()) return;
          if (
            v.run_id !== run ||
            v.next_seq < cursor ||
            (v.has_more && v.next_seq === cursor) ||
            v.events.some((e) => e.run_id !== run || e.seq <= cursor) ||
            (v.events.length ? v.events.at(-1)!.seq !== v.next_seq : v.next_seq !== cursor)
          )
            throw new PanelApiError("Cursor tiến độ không hợp lệ; giữ vị trí đã đọc.");
          if (kind === "panel" && v.reused_source_run_id !== get().sourceRunId)
            throw new PanelApiError("Hội đồng không khớp nguồn A đã lưu.");
          patch({ view: v, cursor: v.next_seq, events: [...get().events, ...v.events], phase: "observing" });
          if (v.has_more) continue;
          if (["failed", "interrupted", "regrade_required"].includes(v.processing_status))
            throw new PanelApiError(
              v.error?.detail ||
                (v.processing_status === "regrade_required"
                  ? "Cần chấm lại theo yêu cầu của giáo viên. Không tự nộp lại."
                  : "Lượt chấm dừng; không tự chấm lại."),
              409,
              v.error?.code || v.processing_status.toUpperCase(),
              run,
            );
          if (v.processing_status === "awaiting_teacher") {
            patch({ phase: "waiting", result: null });
            return;
          }
          if (v.processing_status === "completed" && v.publication_status !== "withheld") {
            try {
              const result =
                kind === "single"
                  ? await read((s) => transport.getSingleResult(run, get().input, s))
                  : await read((s) => transport.getPanelResult(run, get().input, s));
              if (kind === "panel" && (result as PublishedPanel).reused_source_run_id !== get().sourceRunId)
                throw new PanelApiError("Kết quả hội đồng không khớp nguồn A.");
              patch({ result, phase: "published" });
              return;
            } catch (e) {
              if (!(
                e instanceof PanelApiError &&
                e.status === 409 &&
                ["PANEL_NOT_PUBLISHED", "SOURCE_NOT_READY"].includes(e.code)
              ))
                throw e;
            }
          }
          await sleep(options.pollMs, signal);
        }
      } catch (caught) {
        if (!current()) return;
        const error =
          caught instanceof PanelApiError
            ? caught
            : new PanelApiError(
                caught instanceof Error ? caught.message : "Không thể kết nối dịch vụ.",
                0,
                "CONNECTION_ERROR",
              );
        patch({ phase: error.status === 410 ? "expired" : "error", result: null, error });
        if ((denied(error) || error.code === "AUTH_UNAVAILABLE") && (kind === "single" || a.sourceRunId)) {
          const source = saved.current.single;
          if (source)
            commit({
              ...saved.current,
              single: { ...source, result: null, phase: error.status === 410 ? "expired" : "error", error },
            });
        }
      } finally {
        if (current()) active.current = null;
        controller.abort();
      }
    },
    [commit, stop, transport, options.pollMs, options.retryMs],
  );
  const start = useCallback(
    (kind: Kind, input: WritingRequest, image?: File) => {
      stop();
      const a: RunAttempt<never> = {
        key: crypto.randomUUID(),
        input: Object.freeze({ ...input }),
        image,
        sourceRunId: null,
        runId: null,
        startedAt: Date.now(),
        creationAttempted: false,
        cursor: 0,
        events: [],
        view: null,
        phase: "submitting",
        result: null,
        error: null,
      };
      commit({ single: null, panel: null, [kind]: a });
      return observe(kind);
    },
    [commit, observe, stop],
  );
  const upgrade = useCallback(() => {
    const source = saved.current.single;
    if (!source?.runId || !source.result) return Promise.resolve();
    if (saved.current.panel?.sourceRunId === source.runId) return observe("panel");
    stop();
    commit({
      ...saved.current,
      panel: {
        key: crypto.randomUUID(),
        input: source.input,
        sourceRunId: source.runId,
        runId: null,
        startedAt: Date.now(),
        creationAttempted: false,
        cursor: 0,
        events: [],
        view: null,
        phase: "submitting",
        result: null,
        error: null,
      },
    });
    return observe("panel");
  }, [commit, observe, stop]);
  const retry = useCallback(
    (kind: Kind) => {
      const a = saved.current[kind];
      // Access/expiry/invalid contract/terminal failures need an explicit new action, never an automatic regrade.
      if (
        !a ||
        a.phase === "expired" ||
        (a.error &&
          (denied(a.error) ||
            (a.error.code !== "CONNECTION_ERROR" && !retryable(a.error) && a.error.code !== "HOST_NOT_CONNECTED")))
      )
        return Promise.resolve();
      return observe(kind);
    },
    [observe],
  );
  const refreshPublishedPanel = useCallback(
    async (signal: AbortSignal) => {
      const attempt = saved.current.panel;
      if (!attempt?.runId || !attempt.result) return;
      const result = await transport.getPanelResult(attempt.runId, attempt.input, signal);
      signal.throwIfAborted();
      if (saved.current.panel !== attempt) return;
      if (
        result.run_id !== attempt.runId ||
        result.reused_source_run_id !== attempt.sourceRunId ||
        result.publication_status !== "published_teacher" ||
        result.teacher_decision_summary?.action !== "adjust"
      ) {
        throw new PanelApiError("Kết quả đã điều chỉnh chưa sẵn sàng.");
      }
      commit({ ...saved.current, panel: { ...attempt, result } });
    },
    [commit, transport],
  );
  const pendingFeedbackRun = state.single?.result?.lexical_feedback_status === "pending" ? state.single.runId : null;
  useEffect(() => {
    if (!pendingFeedbackRun) return;
    const source = saved.current.single;
    if (source?.runId !== pendingFeedbackRun) return;
    const deadline = Date.now() + feedbackWaitMs;
    const controller = new AbortController();
    const signal = controller.signal;
    const applyFeedback = (updated?: WritingAssessment) => {
      const attempt = saved.current.single;
      if (signal.aborted || attempt?.runId !== pendingFeedbackRun || !attempt.result) return;
      commit({
        ...saved.current,
        single: {
          ...attempt,
          result: {
            ...attempt.result,
            lexical_feedback_status: updated?.lexical_feedback_status ?? "unavailable",
            lexical_issues: updated?.lexical_issues ?? attempt.result.lexical_issues,
          },
        },
      });
    };
    void (async () => {
      let failures = 0;
      while (!signal.aborted && Date.now() < deadline) {
        const interval = failures ? options.retryMs * Math.min(failures, 4) : options.pollMs;
        await sleep(Math.min(interval, deadline - Date.now()), signal);
        const remaining = deadline - Date.now();
        if (remaining <= 0) break;
        try {
          const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(Math.min(10000, remaining))]);
          const updated = await transport.getSingleResult(pendingFeedbackRun, source.input, requestSignal);
          if (updated.run_id !== pendingFeedbackRun) throw new PanelApiError("Góp ý từ vựng không khớp lượt chấm.");
          if (updated.lexical_feedback_status !== "pending") {
            applyFeedback(updated);
            return;
          }
          failures = 0;
        } catch (error) {
          if (signal.aborted) return;
          if (error instanceof PanelApiError && (denied(error) || error.code === "AUTH_UNAVAILABLE")) {
            const attempt = saved.current.single;
            if (attempt?.runId === pendingFeedbackRun)
              commit({
                ...saved.current,
                single: { ...attempt, result: null, phase: error.status === 410 ? "expired" : "error", error },
              });
            return;
          }
          const temporary = retryable(error) || (error instanceof DOMException && error.name === "TimeoutError");
          if (!temporary) {
            applyFeedback();
            return;
          }
          failures++;
        }
      }
      applyFeedback();
    })().catch(() => {
      if (!signal.aborted) applyFeedback();
    });
    return () => controller.abort();
  }, [commit, options.pollMs, options.retryMs, pendingFeedbackRun, transport]);
  const reset = useCallback(() => {
    stop();
    commit({ single: null, panel: null });
  }, [commit, stop]);
  return {
    ...state,
    startSingle: useCallback((input: WritingRequest, image?: File) => start("single", input, image), [start]),
    startPanel: useCallback((input: WritingRequest, image?: File) => start("panel", input, image), [start]),
    upgrade,
    retry,
    refresh: observe,
    refreshPublishedPanel,
    stop,
    reset,
  };
}
