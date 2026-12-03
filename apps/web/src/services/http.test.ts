import { describe, expect, it, vi } from "vitest";
import {
  ApiError,
  buildUrl,
  createHttpClient,
  GuestTrialExhaustedError,
  NETWORK_ERROR,
  onSessionExpired,
  toApiError,
} from "./http";

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });

describe("buildUrl", () => {
  it("ghép base, path và query, bỏ giá trị rỗng", () => {
    expect(
      buildUrl("http://api/", "/api/v1/x", {
        a: 1,
        b: undefined,
        c: null,
        d: "y z",
      }),
    ).toBe("http://api/api/v1/x?a=1&d=y+z");
    expect(buildUrl("", "api/v1/x")).toBe("/api/v1/x");
    expect(buildUrl("", "/x?k=1", { a: true })).toBe("/x?k=1&a=true");
  });
});

describe("toApiError", () => {
  it("đọc detail dạng chuỗi của FastAPI", () => {
    const e = toApiError(400, { detail: "Đề không hợp lệ" });
    expect(e).toMatchObject({
      status: 400,
      code: "HTTP_400",
      message: "Đề không hợp lệ",
      retryable: false,
    });
  });

  it("đọc detail dạng object { code, request_id }", () => {
    const e = toApiError(403, {
      detail: { code: "FORBIDDEN_SCOPE", request_id: "r1" },
    });
    expect(e).toMatchObject({ code: "FORBIDDEN_SCOPE", requestId: "r1" });
  });

  it("429 guest_trial_exhausted thành GuestTrialExhaustedError, không thử lại", () => {
    const e = toApiError(429, { detail: { code: "guest_trial_exhausted" } });
    expect(e).toBeInstanceOf(GuestTrialExhaustedError);
    expect(e.retryable).toBe(false);
    expect(toApiError(429, {})).not.toBeInstanceOf(GuestTrialExhaustedError);
  });

  it("đánh dấu lỗi có thể thử lại", () => {
    expect(toApiError(503, {}).retryable).toBe(true);
    expect(toApiError(501, {}).retryable).toBe(false);
    expect(toApiError(422, {}).retryable).toBe(false);
  });
});

describe("createHttpClient", () => {
  it("gửi cookie, JSON body và trả payload", async () => {
    const fetchImpl = vi.fn(async () => json(200, { ok: 1 }));
    const client = createHttpClient({ baseUrl: "http://api", fetchImpl });
    await expect(client.post("/api/v1/x", { a: 1 })).resolves.toEqual({
      ok: 1,
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://api/api/v1/x");
    expect(init.credentials).toBe("include");
    expect(init.method).toBe("POST");
    expect(init.body).toBe('{"a":1}');
    expect(new Headers(init.headers).get("Content-Type")).toBe("application/json");
  });

  it("gửi nguyên FormData, không đặt Content-Type", async () => {
    const fetchImpl = vi.fn(async () => json(204, undefined));
    const client = createHttpClient({ baseUrl: "", fetchImpl });
    const form = new FormData();
    await expect(client.post("/u", form)).resolves.toBeUndefined();
    const init = (fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.body).toBe(form);
    expect(new Headers(init.headers).has("Content-Type")).toBe(false);
  });

  it("lỗi mạng thành ApiError NETWORK_ERROR", async () => {
    const client = createHttpClient({
      fetchImpl: vi.fn(async () => Promise.reject(new TypeError("x"))),
    });
    await expect(client.get("/x")).rejects.toMatchObject({
      status: 0,
      code: NETWORK_ERROR,
      retryable: true,
    });
  });

  it("401 phát session-expired, trừ khi silentUnauthorized", async () => {
    const handler = vi.fn();
    const off = onSessionExpired(handler);
    const client = createHttpClient({
      fetchImpl: vi.fn(async () => json(401, { detail: "Hết phiên" })),
    });
    await expect(client.get("/x")).rejects.toBeInstanceOf(ApiError);
    expect(handler).toHaveBeenCalledTimes(1);
    await expect(client.get("/auth/me", { silentUnauthorized: true })).rejects.toBeInstanceOf(ApiError);
    expect(handler).toHaveBeenCalledTimes(1);
    off();
  });

  it("JSON hỏng thành INVALID_RESPONSE", async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response("{", {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );
    await expect(createHttpClient({ fetchImpl }).get("/x")).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });
});
