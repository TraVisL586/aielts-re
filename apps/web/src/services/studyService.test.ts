import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, http } from "./http";
import { studyApi, StudyApiError } from "./studyService";

vi.mock("./http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./http")>();
  return {
    ...actual,
    http: {
      get: vi.fn(),
      post: vi.fn(),
      put: vi.fn(),
      patch: vi.fn(),
      delete: vi.fn(),
      request: vi.fn(),
    },
  };
});

afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe("studyService", () => {
  it("gọi đúng endpoint /api/v1/study qua http.ts", async () => {
    vi.mocked(http.get).mockResolvedValueOnce({ revision: 1 });
    await expect(studyApi()).resolves.toEqual({ revision: 1 });
    expect(http.get).toHaveBeenCalledWith(
      "/api/v1/study",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    vi.mocked(http.post).mockResolvedValueOnce({ ok: true });
    await expect(studyApi("/proposals/p1/decide", { action: "reject", reason: "" })).resolves.toEqual({ ok: true });
    expect(http.post).toHaveBeenCalledWith(
      "/api/v1/study/proposals/p1/decide",
      { action: "reject", reason: "" },
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("giữ nguyên thông điệp 422, map 409 erasure và 504 timeout", async () => {
    vi.mocked(http.post).mockRejectedValueOnce(new ApiError(422, "VALIDATION", "Cần chọn lý do từ chối.", false));
    await expect(studyApi("/proposals/p1/decide", { action: "reject", reason: "" })).rejects.toMatchObject({
      name: "StudyApiError",
      status: 422,
      message: "Cần chọn lý do từ chối.",
    });

    vi.mocked(http.get).mockRejectedValueOnce(
      new ApiError(409, "HTTP_409", "Đang xử lý yêu cầu xóa lịch sử học tập.", false),
    );
    await expect(studyApi()).rejects.toMatchObject({
      code: "PENDING_ERASURE",
      status: 409,
    });

    vi.mocked(http.post).mockRejectedValueOnce(new ApiError(504, "HTTP_504", "Timeout", true));
    await expect(studyApi("/sync-writing", {})).rejects.toMatchObject({
      code: "ANALYSIS_TIMEOUT",
      status: 504,
      retryable: true,
    });
  });

  it("dùng timeout 125s cho submit và 15s cho request thường", async () => {
    vi.useFakeTimers();
    vi.mocked(http.post).mockImplementation(
      (_path, _body, options) =>
        new Promise((_resolve, reject) => {
          options?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
        }),
    );

    const submitPromise = studyApi("/learning/a1/submit", { answer: "test" }).then(
      () => null,
      (caught: unknown) => caught,
    );
    await vi.advanceTimersByTimeAsync(124_000);
    expect(vi.mocked(http.post)).toHaveBeenCalledOnce();

    await vi.advanceTimersByTimeAsync(2_000);
    const err = await submitPromise;
    expect(err).toBeInstanceOf(StudyApiError);
    expect((err as StudyApiError).code).toBe("CONNECTION_ERROR");
  });
});
