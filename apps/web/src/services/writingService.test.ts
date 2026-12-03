import { afterEach, describe, expect, it, vi } from "vitest";
import { confirmTask1Context, evaluateWriting, uploadTask1Context, WritingApiError } from "./writingService";
import { assessment, essay, prompt } from "../../tests/fixtures/writing";
import { jsonResponse } from "../../tests/fixtures/http";

afterEach(() => {
  delete window.ieltsPanelHost;
  vi.unstubAllGlobals();
});

function context(status: "needs_review" | "confirmed" = "needs_review") {
  return {
    context_id: "ctx",
    revision: status === "confirmed" ? 2 : 1,
    schema_version: "task1-context-v1",
    source: "upload",
    status,
    prompt: "Question",
    context_sha256: "hash",
    validation_issues: [],
    data: { panels: [{ kind: "chart", chart_type: "bar", unit: "percent", series: [] }], uncertainties: [] },
  };
}

describe("writing service", () => {
  it("uses authenticated context endpoints and preserves exact multiline prompt bytes", async () => {
    window.ieltsPanelHost = { getCredential: () => "test-credential" };
    const fetcher = vi.fn().mockResolvedValue(jsonResponse(JSON.stringify(context())));
    vi.stubGlobal("fetch", fetcher);
    const exact = "  Đề 😀\nDòng hai\r\nCuối  ";
    await uploadTask1Context(exact, new File(["image"], "chart.png", { type: "image/png" }));
    const [url, options] = fetcher.mock.calls[0];
    expect(url).toContain("/writing/panel/task1-context");
    expect(new Headers(options.headers).get("Authorization")).toBe("Bearer test-credential");
    expect(options.body).toBeInstanceOf(Blob);
    const body = await new Promise<string>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.readAsText(options.body);
    });
    expect(body).toContain(exact);
  });
  it("sends exact whitespace/Unicode and forwards cancellation", async () => {
    const fetch = vi.fn().mockResolvedValue(jsonResponse(JSON.stringify(assessment())));
    vi.stubGlobal("fetch", fetch);
    const controller = new AbortController();
    await evaluateWriting({ task_type: "task2", prompt, essay }, controller.signal);
    const [url, options] = fetch.mock.calls[0];
    expect(url).toContain("/api/v1/writing/evaluate");
    expect(JSON.parse(options.body).essay).toBe(essay);
    expect(options.signal).toBe(controller.signal);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("reports backend errors with run id and does not retry automatically", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(JSON.stringify({ detail: "Chấm bài quá thời gian.", run_id: "run-timeout" }), { status: 504 }),
      );
    vi.stubGlobal("fetch", fetch);
    await expect(evaluateWriting({ task_type: "task2", prompt, essay })).rejects.toThrow("run-timeout");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("rejects a malformed successful response", async () => {
    const value = assessment();
    value.criteria[0].evidence = [];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(JSON.stringify(value))));
    await expect(evaluateWriting({ task_type: "task2", prompt, essay })).rejects.toThrow("không đúng định dạng");
  });

  it("uploads the image independently and preserves the exact multiline prompt bytes", async () => {
    window.ieltsPanelHost = { getCredential: () => "test-credential" };
    const payload = context();
    const fetch = vi.fn().mockResolvedValue(jsonResponse(JSON.stringify(payload), { status: 201 }));
    vi.stubGlobal("fetch", fetch);
    const image = new File(["png-image-bytes"], "chart.png", { type: "image/png" });
    const exact = "  Đề 😀\nDòng hai\r\nCuối  ";
    await uploadTask1Context(exact, image, undefined, false);
    const [url, options] = fetch.mock.calls[0];
    expect(url).toContain("/api/v1/writing/task1-context");
    expect(new Headers(options.headers).get("Content-Type")).toMatch(/^multipart\/form-data; boundary=/);
    expect(new Headers(options.headers).has("Authorization")).toBe(false);
    const body = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(options.body);
    });
    expect(body).toContain(exact);
    expect(body).toContain("png-image-bytes");
  });

  it("sends the complete edited context with its current revision", async () => {
    const payload = context("confirmed");
    const fetch = vi.fn().mockResolvedValue(jsonResponse(JSON.stringify(payload)));
    vi.stubGlobal("fetch", fetch);
    const data = {
      panels: [{ kind: "chart" as const, chart_type: "bar" as const, unit: "percent", series: [] }],
      uncertainties: [],
    };
    await confirmTask1Context("ctx", 1, data);
    const [, options] = fetch.mock.calls[0];
    expect(JSON.parse(options.body)).toEqual({ revision: 1, data });
  });

  it("preserves backend error code for context recovery decisions", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(
          JSON.stringify({
            code: "CONTEXT_REVISION_CONFLICT",
            detail: "Dữ kiện đã thay đổi.",
            run_id: "ctx-run",
          }),
          { status: 409 },
        ),
      ),
    );
    const error = await confirmTask1Context("ctx", 1, { panels: [], uncertainties: [] }).catch((caught) => caught);
    expect(error).toBeInstanceOf(WritingApiError);
    expect((error as WritingApiError).code).toBe("CONTEXT_REVISION_CONFLICT");
    expect((error as WritingApiError).runId).toBe("ctx-run");
  });
});
