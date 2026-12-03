import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assessment, essay, prompt } from "../../../tests/fixtures/writing";
import type { RunSnapshot } from "../../types/writingRun";
import { useWritingRun } from "./useWritingRun";

const input = { task_type: "task2" as const, prompt, essay };
const run = {
  run_id: "fixture-run",
  status: "queued",
  poll_url: "/runs/fixture-run",
  result_url: "/runs/fixture-run/result",
};
const jsonHeaders = { "content-type": "application/json" };
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: jsonHeaders });
// http.ts đọc body bằng text(); giả lập mất kết nối khi đang đọc body của phản hồi JSON 200.
const brokenBody = (error: Error) => ({
  ok: true,
  status: 200,
  headers: new Headers(jsonHeaders),
  text: () => Promise.reject(error),
});
function snapshot(done = false): RunSnapshot {
  return {
    run_id: run.run_id,
    status: done ? "succeeded" : "running",
    step_budget: { used: done ? 5 : 1, limit: 12 },
    events: [
      {
        run_id: run.run_id,
        seq: done ? 2 : 1,
        stage: done ? "finalization" : "metrics",
        node: done ? "package" : "tools",
        status: "completed",
        operation: null,
        attempt: 1,
        step_budget: { used: done ? 5 : 1, limit: 12 },
      },
    ],
    next_seq: done ? 2 : 1,
    has_more: false,
    result_url: done ? run.result_url : null,
    error: null,
  };
}
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("writing run body-read failures and cancellation", () => {
  for (const status of [502, 503, 429]) {
    it.each(["<html>Bad Gateway</html>", ""])(
      `retries HTTP ${status} with non-JSON body %j on the same run/cursor`,
      async (body) => {
        const fetch = vi
          .fn()
          .mockResolvedValueOnce(json(run, 202))
          .mockResolvedValueOnce(json(snapshot()))
          .mockResolvedValueOnce(new Response(body, { status }))
          .mockResolvedValueOnce(json(snapshot(true)))
          .mockResolvedValueOnce(json(assessment()));
        vi.stubGlobal("fetch", fetch);
        const { result } = renderHook(() => useWritingRun());
        let completion!: Promise<unknown>;
        await act(async () => {
          completion = result.current.execute(input, undefined, new AbortController().signal);
        });
        await act(async () => {
          await vi.advanceTimersByTimeAsync(1000);
        });
        expect(result.current.progress.reconnecting).toBe(true);
        expect(result.current.progress.snapshot?.run_id).toBe(run.run_id);
        await act(async () => {
          await vi.advanceTimersByTimeAsync(2000);
          await completion;
        });
        expect(result.current.progress.phase).toBe("succeeded");
        expect(fetch.mock.calls.filter(([, options]) => options?.method === "POST")).toHaveLength(1);
        expect(fetch.mock.calls[2][0]).toContain("fixture-run?after_seq=1");
        expect(fetch.mock.calls[3][0]).toBe(fetch.mock.calls[2][0]);
        expect(vi.getTimerCount()).toBe(0);
      },
    );
  }

  it.each([
    ["connection lost", new TypeError("Connection lost while reading body")],
    ["body aborted", new DOMException("Body read aborted", "AbortError")],
  ])("reconnects after %s with the same run and cursor, without another POST", async (_, error) => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(json(run, 202))
      .mockResolvedValueOnce(json(snapshot()))
      .mockResolvedValueOnce(brokenBody(error))
      .mockResolvedValueOnce(json(snapshot(true)))
      .mockResolvedValueOnce(json(assessment()));
    vi.stubGlobal("fetch", fetch);
    const { result } = renderHook(() => useWritingRun());
    let completion!: Promise<unknown>;
    await act(async () => {
      completion = result.current.execute(input, undefined, new AbortController().signal);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(result.current.progress.reconnecting).toBe(true);
    expect(result.current.progress.snapshot?.run_id).toBe(run.run_id);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
      await completion;
    });
    expect(result.current.progress.phase).toBe("succeeded");
    expect(fetch.mock.calls.filter(([, options]) => options?.method === "POST")).toHaveLength(1);
    expect(fetch.mock.calls[2][0]).toContain("fixture-run?after_seq=1");
    expect(fetch.mock.calls[3][0]).toBe(fetch.mock.calls[2][0]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reconnects when fetch itself fails (services/http.ts NETWORK_ERROR) on the same run and cursor", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(json(run, 202))
      .mockResolvedValueOnce(json(snapshot()))
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(json(snapshot(true)))
      .mockResolvedValueOnce(json(assessment()));
    vi.stubGlobal("fetch", fetch);
    const { result } = renderHook(() => useWritingRun());
    let completion!: Promise<unknown>;
    await act(async () => {
      completion = result.current.execute(input, undefined, new AbortController().signal);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(result.current.progress.reconnecting).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
      await completion;
    });
    expect(result.current.progress.phase).toBe("succeeded");
    expect(fetch.mock.calls.filter(([, options]) => options?.method === "POST")).toHaveLength(1);
    expect(fetch.mock.calls[3][0]).toBe(fetch.mock.calls[2][0]);
  });

  it("retries a lost POST body with the same idempotency key and payload", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(brokenBody(new TypeError("Lost create response")))
      .mockResolvedValueOnce(json(run, 202))
      .mockResolvedValueOnce(json(snapshot(true)))
      .mockResolvedValueOnce(json(assessment()));
    vi.stubGlobal("fetch", fetch);
    const { result } = renderHook(() => useWritingRun());
    let completion!: Promise<unknown>;
    await act(async () => {
      completion = result.current.execute(input, undefined, new AbortController().signal);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
      await completion;
    });
    const posts = fetch.mock.calls.filter(([, options]) => options?.method === "POST");
    expect(posts).toHaveLength(2);
    expect(new Headers(posts[0][1].headers).get("Idempotency-Key")).toBe(
      new Headers(posts[1][1].headers).get("Idempotency-Key"),
    );
    expect(posts[0][1].body).toBe(posts[1][1].body);
    expect(result.current.progress.phase).toBe("succeeded");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("treats malformed JSON as a non-retryable format error", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(json(run, 202))
      .mockResolvedValueOnce(new Response("not JSON", { headers: jsonHeaders }));
    vi.stubGlobal("fetch", fetch);
    const { result } = renderHook(() => useWritingRun());
    let outcome!: Promise<unknown>;
    await act(async () => {
      outcome = result.current.execute(input, undefined, new AbortController().signal).catch((error: unknown) => error);
    });
    expect(await outcome).toBeInstanceOf(Error);
    expect(await outcome).not.toBeInstanceOf(SyntaxError);
    expect(result.current.progress.phase).toBe("failed");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60000);
    });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  for (const action of ["abort", "unmount"] as const) {
    it.each(["body", "reconnect delay", "poll delay"])(
      `${action} cancels %s and leaves no requests or timers`,
      async (phase) => {
        let pollSignal: AbortSignal | undefined;
        const fetch = vi
          .fn()
          .mockResolvedValueOnce(json(run, 202))
          .mockImplementationOnce((_url: unknown, options: RequestInit) => {
            pollSignal = options.signal as AbortSignal;
            if (phase === "body")
              return Promise.resolve({
                ok: true,
                status: 200,
                headers: new Headers(jsonHeaders),
                text: () =>
                  new Promise((_resolve, reject) => {
                    pollSignal!.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), {
                      once: true,
                    });
                  }),
              });
            return Promise.resolve(
              phase === "reconnect delay" ? brokenBody(new TypeError("Offline")) : json(snapshot()),
            );
          });
        vi.stubGlobal("fetch", fetch);
        const caller = new AbortController();
        const { result, unmount } = renderHook(() => useWritingRun());
        let outcome!: Promise<unknown>;
        await act(async () => {
          outcome = result.current.execute(input, undefined, caller.signal).catch((error: unknown) => error);
        });
        expect(fetch).toHaveBeenCalledTimes(2);
        await act(async () => {
          if (action === "abort") caller.abort();
          else unmount();
        });
        expect(((await outcome) as DOMException).name).toBe("AbortError");
        // During a delay the previous HTTP request has already settled.
        if (phase === "body") expect(pollSignal?.aborted).toBe(true);
        expect(vi.getTimerCount()).toBe(0);
        await act(async () => {
          window.dispatchEvent(new Event("online"));
          await vi.advanceTimersByTimeAsync(60000);
        });
        expect(fetch).toHaveBeenCalledTimes(2);
      },
    );
  }
});

describe("writing run queue full", () => {
  it("shows queueFull while the server queue is full and resends the same submission", async () => {
    const full = {
      status: "error",
      code: "RUN_CAPACITY_EXCEEDED",
      message: "Hàng đợi chấm bài đang đầy; hãy thử lại sau.",
    };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(json(full, 503))
      .mockResolvedValueOnce(json(run, 202))
      .mockResolvedValueOnce(json(snapshot(true)))
      .mockResolvedValueOnce(json(assessment()));
    vi.stubGlobal("fetch", fetch);
    const { result } = renderHook(() => useWritingRun());
    let completion!: Promise<unknown>;
    await act(async () => {
      completion = result.current.execute(input, undefined, new AbortController().signal);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(result.current.progress.reconnecting).toBe(true);
    expect(result.current.progress.queueFull).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
      await completion;
    });
    expect(result.current.progress.phase).toBe("succeeded");
    expect(result.current.progress.queueFull).toBe(false);
    const posts = fetch.mock.calls.filter(([, options]) => options?.method === "POST");
    expect(posts).toHaveLength(2);
    expect(new Headers(posts[0][1].headers).get("Idempotency-Key")).toBe(
      new Headers(posts[1][1].headers).get("Idempotency-Key"),
    );
  });
});
