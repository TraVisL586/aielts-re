import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import mean from "../../test/fixtures/uc07-samples/mean_task2.json";
import reuse from "../../test/fixtures/uc07-samples/reuse_mean_task2.json";
import { usePanelRun, type PanelTransport } from "./usePanelRun";
import { PanelApiError } from "../../services/panelService";
import type { WritingRequest } from "../../types/writing";
import type { PanelRunView, PublishedPanel } from "../../types/panel";
import type { WritingAssessment } from "../../types/writing";

const input: WritingRequest = { task_type: "task2", prompt: "p", essay: mean.request.json.essay };
const view = mean.poll[0].body as PanelRunView;
const published = mean.result.body as PublishedPanel;
function transport(): PanelTransport {
  let sourceReady = false;
  return {
    createPanelRun: vi.fn(async () => mean.accepted.body as never),
    createSingleRun: vi.fn(async () => reuse.single_accepted.body as never),
    upgradeSingleRun: vi.fn(async () => mean.accepted.body as never),
    pollPanelRun: vi.fn(async (_id, _cursor, _signal, single) => ({
      ...view,
      reused_source_run_id: !single && sourceReady ? reuse.single_accepted.body.run_id : null,
    })),
    getPanelResult: vi.fn(async () => ({
      ...published,
      reused_source_run_id: sourceReady ? reuse.single_accepted.body.run_id : null,
    })),
    getSingleResult: vi.fn(async () => {
      sourceReady = true;
      return reuse.single_result.body as WritingAssessment;
    }),
  };
}
const fast = { pollMs: 0, retryMs: 0 };
afterEach(cleanup);
describe("panel attempts", () => {
  it("publishes the score and later adds vocabulary using the same run", async () => {
    const api = transport();
    const score = reuse.single_result.body as WritingAssessment;
    const item = {
      type: "word_choice",
      original: "People",
      target: "Individuals",
      sentence: "People",
      severity: "minor",
      note: "Cụ thể hơn",
      level: "academic",
      source: "model",
      start_char: 0,
      end_char: 6,
    } as const;
    const first = { ...score, lexical_issues: [], lexical_feedback_status: "pending" as const };
    const later = { ...score, lexical_issues: [item], lexical_feedback_status: "complete" as const };
    let finishFeedback = () => {};
    vi.mocked(api.getSingleResult)
      .mockResolvedValueOnce(first)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishFeedback = () => resolve(later);
          }),
      );
    const { result } = renderHook(() => usePanelRun(api, fast));
    await act(() => result.current.startSingle(input));
    expect(result.current.single?.phase).toBe("published");
    expect(result.current.single?.result?.overall_band).toBe(score.overall_band);
    expect(result.current.single?.result?.lexical_issues).toEqual([]);
    await waitFor(() => expect(api.getSingleResult).toHaveBeenCalledTimes(2));
    await act(async () => finishFeedback());
    expect(result.current.single?.result?.lexical_issues).toEqual([item]);
    expect(result.current.single?.result?.overall_band).toBe(score.overall_band);
    expect(api.createSingleRun).toHaveBeenCalledTimes(1);
    expect(vi.mocked(api.getSingleResult).mock.calls.map((call) => call[0])).toEqual([score.run_id, score.run_id]);
  });

  it("keeps the score if vocabulary stays pending beyond its wait budget", async () => {
    const api = transport();
    const score = { ...(reuse.single_result.body as WritingAssessment), lexical_feedback_status: "pending" as const };
    let finishFeedback = () => {};
    vi.mocked(api.getSingleResult)
      .mockResolvedValue(score)
      .mockImplementationOnce(async () => score)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishFeedback = () => resolve(score);
          }),
      );
    const clock = vi.spyOn(Date, "now").mockReturnValue(10_000);
    try {
      const { result } = renderHook(() => usePanelRun(api, fast));
      await act(() => result.current.startSingle(input));
      await waitFor(() => expect(api.getSingleResult).toHaveBeenCalledTimes(2));
      clock.mockReturnValue(140_001);
      await act(async () => finishFeedback());
      await waitFor(() => expect(result.current.single?.result?.lexical_feedback_status).toBe("unavailable"));
      expect(result.current.single?.result?.overall_band).toBe(score.overall_band);
      expect(api.getSingleResult).toHaveBeenCalledTimes(2);
    } finally {
      clock.mockRestore();
    }
  });

  it("recovers vocabulary after several transient failures without regrading", async () => {
    const api = transport();
    const score = reuse.single_result.body as WritingAssessment;
    const feedback = vi.mocked(api.getSingleResult);
    feedback.mockResolvedValueOnce({ ...score, lexical_feedback_status: "pending" });
    for (let i = 0; i < 4; i++) feedback.mockRejectedValueOnce(new TypeError("Offline"));
    feedback.mockResolvedValue({ ...score, lexical_feedback_status: "complete" });
    const { result } = renderHook(() => usePanelRun(api, fast));
    await act(() => result.current.startSingle(input));
    await waitFor(() => expect(result.current.single?.result?.lexical_feedback_status).toBe("complete"));
    expect(result.current.single?.result?.overall_band).toBe(score.overall_band);
    expect(api.createSingleRun).toHaveBeenCalledTimes(1);
  });

  it("clears the protected result when the vocabulary request confirms access was revoked", async () => {
    const api = transport();
    const score = reuse.single_result.body as WritingAssessment;
    vi.mocked(api.getSingleResult)
      .mockResolvedValueOnce({ ...score, lexical_feedback_status: "pending" })
      .mockRejectedValueOnce(new PanelApiError("Quyền đã bị thu hồi", 403, "FORBIDDEN"));
    const { result } = renderHook(() => usePanelRun(api, fast));
    await act(() => result.current.startSingle(input));
    await waitFor(() => expect(result.current.single?.phase).toBe("error"));
    expect(result.current.single?.result).toBeNull();
  });

  it("keeps submitted source snapshot and upgrades using only its ID", async () => {
    const api = transport();
    const draft = { ...input };
    const { result } = renderHook(() => usePanelRun(api, fast));
    await act(() => result.current.startSingle(draft));
    draft.essay += " modified draft";
    await act(() => result.current.upgrade());
    expect(api.upgradeSingleRun).toHaveBeenCalledWith(
      reuse.single_accepted.body.run_id,
      expect.any(String),
      expect.any(AbortSignal),
    );
    expect(api.getPanelResult).toHaveBeenCalledWith(
      mean.accepted.body.run_id,
      expect.objectContaining({ essay: mean.request.json.essay }),
      expect.any(AbortSignal),
    );
    expect(api.createPanelRun).not.toHaveBeenCalled();
    expect(result.current.single?.result).not.toBeNull();
  });
  it("does not replay an ambiguous source creation after its 24h idempotency lifetime", async () => {
    const api = transport();
    vi.mocked(api.createSingleRun).mockRejectedValueOnce(new TypeError("lost response"));
    const { result } = renderHook(() => usePanelRun(api, fast));
    await act(() => result.current.startSingle(input));
    vi.spyOn(Date, "now").mockReturnValue(result.current.single!.startedAt + 25 * 3600000);
    await act(() => result.current.retry("single"));
    expect(api.createSingleRun).toHaveBeenCalledTimes(1);
    expect(result.current.single?.phase).toBe("expired");
  });
  it("can recover an already accepted upgrade key after source TTL without rerunning A", async () => {
    const api = transport();
    const { result } = renderHook(() => usePanelRun(api, fast));
    await act(() => result.current.startSingle(input));
    vi.mocked(api.upgradeSingleRun).mockRejectedValueOnce(new TypeError("accepted response lost"));
    await act(() => result.current.upgrade());
    const oldKey = result.current.panel!.key;
    vi.spyOn(Date, "now").mockReturnValue(result.current.single!.startedAt + 25 * 3600000);
    await act(() => result.current.retry("panel"));
    expect(result.current.panel?.phase).toBe("published");
    expect(vi.mocked(api.upgradeSingleRun).mock.calls[1][1]).toBe(oldKey);
    expect(api.createSingleRun).toHaveBeenCalledTimes(1);
  });
  it("removes cached source on unavailable authorization and preserves key for recovery", async () => {
    const api = transport();
    const { result } = renderHook(() => usePanelRun(api, fast));
    await act(() => result.current.startSingle(input));
    vi.mocked(api.upgradeSingleRun).mockRejectedValueOnce(
      new PanelApiError("Nguồn quyền chưa kết nối", 503, "AUTH_UNAVAILABLE"),
    );
    await act(() => result.current.upgrade());
    const key = result.current.panel!.key;
    expect(result.current.single?.result).toBeNull();
    await act(() => result.current.retry("panel"));
    expect(result.current.panel?.key).toBe(key);
    expect(result.current.panel?.phase).toBe("published");
  });
  it("unmount aborts a pending GET without deleting or recreating the backend job", async () => {
    const api = transport();
    let finish!: (v: PanelRunView) => void;
    vi.mocked(api.pollPanelRun).mockImplementationOnce(
      () =>
        new Promise((r) => {
          finish = r;
        }),
    );
    const { result, unmount } = renderHook(() => usePanelRun(api, fast));
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.startPanel(input);
    });
    await waitFor(() => expect(api.pollPanelRun).toHaveBeenCalledTimes(1));
    const signal = vi.mocked(api.pollPanelRun).mock.calls[0][2];
    unmount();
    expect(signal.aborted).toBe(true);
    await act(async () => {
      finish(view);
      await pending;
    });
    expect(api.createPanelRun).toHaveBeenCalledTimes(1);
    expect(api.getPanelResult).not.toHaveBeenCalled();
  });
  it("drains has_more before result and retries GET with monotonic cursor, without POST", async () => {
    const api = transport();
    const events = view.events;
    vi.mocked(api.pollPanelRun)
      .mockResolvedValueOnce({ ...view, events: events.slice(0, 2), next_seq: events[1].seq, has_more: true })
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce({ ...view, events: events.slice(2) });
    const { result } = renderHook(() => usePanelRun(api, fast));
    await act(() => result.current.startPanel(input));
    expect(api.createPanelRun).toHaveBeenCalledTimes(1);
    expect(vi.mocked(api.pollPanelRun).mock.calls.map((c) => c[1])).toEqual([0, 2, 2]);
    expect(result.current.panel?.cursor).toBe(view.next_seq);
    expect(result.current.panel?.events).toHaveLength(events.length);
    expect(result.current.panel?.phase).toBe("published");
  });
  it("retries a services/http.ts network error on GET with the same cursor, without POST", async () => {
    const api = transport();
    vi.mocked(api.pollPanelRun)
      .mockRejectedValueOnce(new PanelApiError("Không kết nối được tới máy chủ.", 0, "NETWORK_ERROR"))
      .mockResolvedValueOnce(view);
    const { result } = renderHook(() => usePanelRun(api, fast));
    await act(() => result.current.startPanel(input));
    expect(api.createPanelRun).toHaveBeenCalledTimes(1);
    expect(vi.mocked(api.pollPanelRun).mock.calls.map((c) => c[1])).toEqual([0, 0]);
    expect(result.current.panel?.phase).toBe("published");
  });
  it("retries an ambiguous POST using the same frozen input/key and opens conflict run", async () => {
    const api = transport();
    vi.mocked(api.createPanelRun).mockRejectedValueOnce(new TypeError("lost response"));
    const { result } = renderHook(() => usePanelRun(api, fast));
    await act(() => result.current.startPanel(input));
    const saved = result.current.panel!;
    await act(() => result.current.retry("panel"));
    const calls = vi.mocked(api.createPanelRun).mock.calls;
    expect(calls[1][0]).toEqual(saved.input);
    expect(calls[1][1]).toBe(calls[0][1]);
    await act(() => result.current.startSingle(input));
    vi.mocked(api.upgradeSingleRun).mockRejectedValueOnce(
      new PanelApiError("Đã nâng cấp", 409, "SOURCE_ALREADY_UPGRADED", published.run_id),
    );
    await act(() => result.current.upgrade());
    expect(result.current.panel?.phase).toBe("published");
    expect(api.upgradeSingleRun).toHaveBeenCalledTimes(1);
  });
  it.each([401, 403, 404, 410])("stops on access/expiry %s, clears results, never resubmits", async (status) => {
    const api = transport();
    const { result } = renderHook(() => usePanelRun(api, fast));
    await act(() => result.current.startSingle(input));
    vi.mocked(api.upgradeSingleRun).mockRejectedValueOnce(
      new PanelApiError("Nguồn không còn quyền hoặc hết hạn", status, status === 410 ? "PANEL_EXPIRED" : "FORBIDDEN"),
    );
    await act(() => result.current.upgrade());
    expect(result.current.single?.result).toBeNull();
    expect(result.current.panel?.phase).toBe(status === 410 ? "expired" : "error");
    expect(api.createSingleRun).toHaveBeenCalledTimes(1);
    await act(() => result.current.retry("panel"));
    expect(api.upgradeSingleRun).toHaveBeenCalledTimes(1);
  });
  it("rejects a backward cursor without fetching a result", async () => {
    const api = transport();
    vi.mocked(api.pollPanelRun)
      .mockResolvedValueOnce({ ...view, events: view.events.slice(0, 2), next_seq: 2, has_more: true })
      .mockResolvedValueOnce({ ...view, events: [], next_seq: 1, has_more: false });
    const { result } = renderHook(() => usePanelRun(api, fast));
    await act(() => result.current.startPanel(input));
    expect(result.current.panel?.cursor).toBe(2);
    expect(result.current.panel?.phase).toBe("error");
    expect(api.getPanelResult).not.toHaveBeenCalled();
  });
  it("unmount aborts observation and ignores a late response from an older attempt", async () => {
    const api = transport();
    let resolve!: (v: PanelRunView) => void;
    vi.mocked(api.pollPanelRun).mockImplementationOnce(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
    const { result, unmount } = renderHook(() => usePanelRun(api, fast));
    let first!: Promise<void>;
    act(() => {
      first = result.current.startPanel(input);
    });
    await waitFor(() => expect(api.pollPanelRun).toHaveBeenCalledTimes(1));
    const signal = vi.mocked(api.pollPanelRun).mock.calls[0][2];
    await act(() => result.current.startPanel({ ...input, essay: "new" }));
    await act(async () => {
      resolve(view);
      await first;
    });
    expect(signal.aborted).toBe(true);
    expect(result.current.panel?.input.essay).toBe("new");
    unmount();
  });
});

describe("panel queue full", () => {
  const full = () => new PanelApiError("Hàng đợi hội đồng đã đầy.", 503, "PANEL_CAPACITY_EXCEEDED");

  it("waits and resends the same key while the panel queue is full, then publishes", async () => {
    const api = transport();
    const accepted = vi.mocked(api.createSingleRun).getMockImplementation()!;
    vi.mocked(api.createSingleRun)
      .mockRejectedValueOnce(full())
      .mockRejectedValueOnce(full())
      .mockImplementation(accepted);
    const { result } = renderHook(() => usePanelRun(api, fast));
    await act(() => result.current.startSingle(input));
    expect(result.current.single?.phase).toBe("published");
    const keys = vi.mocked(api.createSingleRun).mock.calls.map((call) => call[1]);
    expect(keys).toHaveLength(3);
    expect(new Set(keys).size).toBe(1);
  });

  it("still stops on other creation errors without resending", async () => {
    const api = transport();
    vi.mocked(api.createSingleRun).mockRejectedValueOnce(
      new PanelApiError("Không khả dụng.", 503, "PANEL_UNAVAILABLE"),
    );
    const { result } = renderHook(() => usePanelRun(api, fast));
    await act(() => result.current.startSingle(input));
    expect(result.current.single?.phase).toBe("error");
    expect(api.createSingleRun).toHaveBeenCalledTimes(1);
  });
});
