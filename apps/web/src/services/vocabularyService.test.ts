import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, http } from "./http";
import { lookupDictionary, vocabApi, VocabularyError } from "./vocabularyService";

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

describe("vocabularyService", () => {
  it("gọi GET/POST qua http.ts với tiền tố /api/v1/vocabulary", async () => {
    vi.mocked(http.get).mockResolvedValueOnce({ total: 1 });
    await expect(vocabApi("/stats")).resolves.toEqual({ total: 1 });
    expect(http.get).toHaveBeenCalledWith(
      "/api/v1/vocabulary/stats",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    vi.mocked(http.post).mockResolvedValueOnce({ session_id: "s1" });
    await expect(vocabApi("/sessions", { limit: 5 })).resolves.toEqual({ session_id: "s1" });
    expect(http.post).toHaveBeenCalledWith(
      "/api/v1/vocabulary/sessions",
      { limit: 5 },
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("lookupDictionary bật silentUnauthorized=true để khách không bị đá sang /login", async () => {
    vi.mocked(http.get).mockResolvedValueOnce({ word: "mitigate", entries: [] });
    await lookupDictionary("mitigate");
    expect(http.get).toHaveBeenCalledWith(
      "/api/v1/vocabulary/dictionary?q=mitigate",
      expect.objectContaining({ silentUnauthorized: true }),
    );
  });

  it("map 401 -> AUTH_REQUIRED, 409 erasure -> PENDING_ERASURE, và lỗi mạng -> CONNECTION_ERROR", async () => {
    vi.mocked(http.get).mockRejectedValueOnce(new ApiError(401, "HTTP_401", "Hãy đăng nhập", false));
    await expect(vocabApi("/cards")).rejects.toMatchObject({
      name: "VocabularyError",
      code: "AUTH_REQUIRED",
      status: 401,
    });

    vi.mocked(http.get).mockRejectedValueOnce(
      new ApiError(409, "HTTP_409", "Đang xử lý yêu cầu xóa lịch sử học tập.", false),
    );
    await expect(vocabApi("/cards")).rejects.toMatchObject({
      code: "PENDING_ERASURE",
      status: 409,
    });

    vi.mocked(http.get).mockRejectedValueOnce(new ApiError(0, "NETWORK_ERROR", "offline", true));
    let err: unknown;
    try {
      await vocabApi("/cards");
    } catch (caught) {
      err = caught;
    }
    expect(err).toBeInstanceOf(VocabularyError);
    expect((err as VocabularyError).code).toBe("CONNECTION_ERROR");
    expect((err as VocabularyError).retryable).toBe(true);
  });

  it("hết thời gian chờ tự hủy request và báo CONNECTION_ERROR", async () => {
    vi.useFakeTimers();
    vi.mocked(http.get).mockImplementation(
      (_path, options) =>
        new Promise((_resolve, reject) => {
          options?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
        }),
    );
    const pending = vocabApi("/stats").then(
      () => null,
      (caught: unknown) => caught,
    );
    await vi.advanceTimersByTimeAsync(10_001);
    const err = await pending;
    expect(err).toBeInstanceOf(VocabularyError);
    expect((err as VocabularyError).code).toBe("CONNECTION_ERROR");
  });
});
