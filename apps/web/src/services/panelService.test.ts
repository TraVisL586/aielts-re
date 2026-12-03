import { afterEach, describe, expect, it, vi } from "vitest";
import mean from "../test/fixtures/uc07-samples/mean_task2.json";
import reuse from "../test/fixtures/uc07-samples/reuse_mean_task2.json";
import {
  createPanelRun,
  createSingleRun,
  upgradeSingleRun,
  pollPanelRun,
  getSingleResult,
  PanelApiError,
} from "./panelService";
import { jsonResponse } from "../../tests/fixtures/http";
import type { WritingRequest } from "../types/writing";

afterEach(() => {
  vi.unstubAllGlobals();
  delete window.ieltsPanelHost;
});
describe("panel HTTP", () => {
  it("reads the lexical feedback header of the single result through services/http.ts", async () => {
    window.ieltsPanelHost = { getCredential: () => "test-only" };
    const input = reuse.single_request.json as unknown as WritingRequest;
    const runId = reuse.single_result.body.run_id;
    const fetcher = vi.fn(async (_url: RequestInfo | URL, _options?: RequestInit) =>
      jsonResponse(JSON.stringify(reuse.single_result.body), { headers: { "X-IELTS-Lexical-Feedback": "pending" } }),
    );
    vi.stubGlobal("fetch", fetcher);
    const result = await getSingleResult(runId, input, new AbortController().signal);
    expect(result.lexical_feedback_status).toBe("pending");
    expect(String(fetcher.mock.calls[0][0])).toContain(`/api/v1/writing/panel/single/runs/${runId}/result`);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse(JSON.stringify(reuse.single_result.body), { headers: { "X-IELTS-Lexical-Feedback": "bogus" } }),
      ),
    );
    await expect(getSingleResult(runId, input, new AbortController().signal)).rejects.toBeInstanceOf(PanelApiError);
  });
  it("maps a services/http.ts network failure to a retryable PanelApiError", async () => {
    window.ieltsPanelHost = { getCredential: () => "test-only" };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    await expect(pollPanelRun("run", 0, new AbortController().signal)).rejects.toMatchObject({
      code: "NETWORK_ERROR",
      status: 0,
      retryable: true,
    });
  });
  it("fails closed without host credentials", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    await expect(
      createPanelRun({ task_type: "task2", prompt: "p", essay: "e" }, "key", new AbortController().signal),
    ).rejects.toMatchObject({ code: "HOST_NOT_CONNECTED" });
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("separates direct/single/upgrade and sends only source ID with stable key", async () => {
    window.ieltsPanelHost = { getCredential: async () => "injected-test-credential" };
    const fetcher = vi.fn(async (_url: RequestInfo | URL, _options?: RequestInit) =>
      jsonResponse(JSON.stringify(mean.accepted.body), { status: 202 }),
    );
    vi.stubGlobal("fetch", fetcher);
    const input = { task_type: "task2" as const, prompt: "p", essay: "  😀\r\ne " };
    const signal = new AbortController().signal;
    await createPanelRun(input, "stable", signal);
    await createSingleRun(input, "single", signal);
    await upgradeSingleRun("source", "upgrade", signal);
    expect(fetcher.mock.calls.map((c) => String(c[0]))).toEqual(
      expect.arrayContaining([
        expect.stringContaining("/panel/runs"),
        expect.stringContaining("/panel/single/runs"),
        expect.stringContaining("/panel/runs/from-single"),
      ]),
    );
    const options = fetcher.mock.calls[2][1] as RequestInit;
    expect(JSON.parse(options.body as string)).toEqual({ source_run_id: "source" });
    const sent = new Headers(options.headers);
    expect(sent.get("Authorization")).toBe("Bearer injected-test-credential");
    expect(sent.get("Idempotency-Key")).toBe("upgrade");
  });
  it("preserves existing run ID and status on upgrade conflict; rejects regressing cursor", async () => {
    window.ieltsPanelHost = { getCredential: () => "test" };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse(JSON.stringify({ code: "SOURCE_ALREADY_UPGRADED", detail: "Đã nâng cấp", run_id: "old" }), {
          status: 409,
        }),
      ),
    );
    await expect(upgradeSingleRun("s", "k", new AbortController().signal)).rejects.toMatchObject({
      runId: "old",
      code: "SOURCE_ALREADY_UPGRADED",
      status: 409,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(JSON.stringify(mean.poll[0].body))),
    );
    await expect(pollPanelRun(mean.accepted.body.run_id, 999, new AbortController().signal)).rejects.toBeInstanceOf(
      PanelApiError,
    );
  });
  it("preserves mixed newlines and Unicode verbatim in multipart text bytes", async () => {
    window.ieltsPanelHost = { getCredential: () => "test-only" };
    let encoded = "";
    let boundary = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, options: RequestInit) => {
        boundary = new Headers(options.headers).get("Content-Type")?.split("boundary=")[1] ?? "";
        encoded = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = reject;
          reader.readAsText(options.body as Blob);
        });
        return jsonResponse(JSON.stringify(mean.accepted.body), { status: 202 });
      }),
    );
    const essay = "  😀 Tiếng Việt\r\nA\nB\rC  ";
    await createSingleRun(
      { task_type: "task1", prompt: "Đề\nbiểu đồ", essay },
      "k",
      new AbortController().signal,
      new File(["image-bytes"], "chart.png", { type: "image/png" }),
    );
    expect(boundary).not.toBe("");
    expect(encoded).toContain(`name="essay"\r\n\r\n${essay}\r\n--${boundary}\r\n`);
    expect(encoded).toContain("image-bytes");
  });
});
