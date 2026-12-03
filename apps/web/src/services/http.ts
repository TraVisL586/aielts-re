/**
 * Client HTTP duy nhất của frontend (thay apiFetch.ts và các hàm request riêng của từng UC cũ).
 *
 * - Base URL lấy từ VITE_API_BASE_URL; để trống khi web và API cùng origin.
 * - Luôn gửi cookie (`credentials: "include"`): phiên UC10 và cookie thiết bị của khách dùng thử.
 * - Chuẩn hóa lỗi thành ApiError { status, code, message, retryable, requestId }.
 *   Backend trả hai dạng: `{ detail: "chuỗi" }` (FastAPI mặc định) và `{ detail: { code, request_id, message? } }`.
 * - 401 → phát sự kiện session-expired (shell chuyển /login); 429 + guest_trial_exhausted → GuestTrialExhaustedError.
 * - Không bao giờ ghi body request/response ra console (đề tài 4.4).
 *
 * Service của từng UC (writingService.ts, …) gọi `http.get/post/...` rồi tự kiểm dạng dữ liệu trả về.
 */

export type QueryValue = string | number | boolean | null | undefined;

export interface HttpRequestOptions extends Omit<RequestInit, "body" | "method"> {
  /** Object/array → JSON; FormData, Blob, URLSearchParams, string → gửi nguyên. */
  body?: unknown;
  /** Thêm vào query string; giá trị null/undefined bị bỏ qua. */
  query?: Record<string, QueryValue>;
  /** true: 401 không phát session-expired (dùng cho /auth/me, /auth/login). */
  silentUnauthorized?: boolean;
  /** Keep successful binary and streaming responses intact for the feature service. */
  responseType?: "response";
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly retryable: boolean,
    readonly requestId?: string,
    readonly payload?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** 429 với code guest_trial_exhausted: khách đã dùng hết lượt trên thiết bị này (ADR 0005). */
export class GuestTrialExhaustedError extends ApiError {
  constructor(source: ApiError) {
    super(source.status, source.code, source.message, false, source.requestId, source.payload);
    this.name = "GuestTrialExhaustedError";
  }
}

export const NETWORK_ERROR = "NETWORK_ERROR";
export const INVALID_RESPONSE = "INVALID_RESPONSE";
export const GUEST_TRIAL_EXHAUSTED_CODE = "guest_trial_exhausted";

// ---------------------------------------------------------------- session-expired

const sessionEvents = new EventTarget();
const SESSION_EXPIRED = "session-expired";

/** Shell đăng ký một lần để chuyển /login?next=…&reason=session-expired. Trả hàm hủy đăng ký. */
export function onSessionExpired(handler: () => void): () => void {
  sessionEvents.addEventListener(SESSION_EXPIRED, handler);
  return () => sessionEvents.removeEventListener(SESSION_EXPIRED, handler);
}

// ---------------------------------------------------------------- helpers (export để test)

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function buildUrl(baseUrl: string, path: string, query?: Record<string, QueryValue>): string {
  const base = baseUrl.replace(/\/+$/, "");
  const suffix = path.startsWith("/") ? path : `/${path}`;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== null && value !== undefined) params.append(key, String(value));
  }
  const qs = params.toString();
  return `${base}${suffix}${qs ? (suffix.includes("?") ? "&" : "?") + qs : ""}`;
}

function isRawBody(body: unknown): body is BodyInit {
  return (
    typeof body === "string" ||
    body instanceof FormData ||
    body instanceof Blob ||
    body instanceof URLSearchParams ||
    body instanceof ArrayBuffer
  );
}

export function isRetryableStatus(status: number): boolean {
  return status === 0 || status === 408 || status === 429 || (status >= 500 && status !== 501);
}

/** Chuẩn hóa response lỗi thành ApiError. Không đưa body vào message để tránh lộ bài làm. */
export function toApiError(status: number, payload: unknown, requestIdHeader?: string | null): ApiError {
  let code = `HTTP_${status}`;
  let message = `Máy chủ trả về lỗi HTTP ${status}.`;
  let requestId = requestIdHeader ?? undefined;

  if (isRecord(payload)) {
    const detail = payload.detail;
    if (typeof detail === "string" && detail.trim()) {
      message = detail;
    } else if (isRecord(detail)) {
      if (typeof detail.code === "string") code = detail.code;
      if (typeof detail.message === "string") message = detail.message;
      if (typeof detail.request_id === "string") requestId = detail.request_id;
    }
    if (typeof payload.code === "string") code = payload.code;
    if (typeof payload.message === "string") message = payload.message;
  }

  const error = new ApiError(status, code, message, isRetryableStatus(status), requestId, payload);
  if (status === 429 && code.toLowerCase() === GUEST_TRIAL_EXHAUSTED_CODE) return new GuestTrialExhaustedError(error);
  return error;
}

async function readPayload(response: Response): Promise<unknown> {
  if (response.status === 204 || response.status === 205) return undefined;
  const text = await response.text();
  if (!text) return undefined;
  const type = response.headers.get("content-type") ?? "";
  if (type.includes("json")) {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new ApiError(response.status, INVALID_RESPONSE, "Phản hồi của máy chủ không đúng định dạng.", false);
    }
  }
  return text;
}

// ---------------------------------------------------------------- client

export interface HttpClientConfig {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

export function createHttpClient(config: HttpClientConfig = {}) {
  const baseUrl = config.baseUrl ?? (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";

  async function request<T>(method: string, path: string, options: HttpRequestOptions = {}): Promise<T> {
    const { body, query, silentUnauthorized, responseType, headers, ...init } = options;
    const finalHeaders = new Headers(headers);
    if (!finalHeaders.has("Accept")) finalHeaders.set("Accept", "application/json");

    let finalBody: BodyInit | undefined;
    if (body !== undefined) {
      if (isRawBody(body)) {
        finalBody = body;
      } else {
        finalBody = JSON.stringify(body);
        if (!finalHeaders.has("Content-Type")) finalHeaders.set("Content-Type", "application/json");
      }
    }

    const fetchImpl = config.fetchImpl ?? globalThis.fetch.bind(globalThis);
    let response: Response;
    try {
      response = await fetchImpl(buildUrl(baseUrl, path, query), {
        cache: "no-store",
        ...init,
        method,
        headers: finalHeaders,
        body: finalBody,
        credentials: "include",
      });
    } catch (cause) {
      if (init.signal?.aborted) throw cause;
      throw new ApiError(0, NETWORK_ERROR, "Không kết nối được tới máy chủ. Kiểm tra mạng rồi thử lại.", true);
    }

    if (response.ok && responseType === "response") return response as T;
    const payload = await readPayload(response);
    if (!response.ok) {
      const error = toApiError(response.status, payload, response.headers.get("x-request-id"));
      if (response.status === 401 && !silentUnauthorized) sessionEvents.dispatchEvent(new Event(SESSION_EXPIRED));
      throw error;
    }
    return payload as T;
  }

  return {
    request,
    get: <T>(path: string, options?: HttpRequestOptions) => request<T>("GET", path, options),
    post: <T>(path: string, body?: unknown, options?: HttpRequestOptions) =>
      request<T>("POST", path, { ...options, body }),
    put: <T>(path: string, body?: unknown, options?: HttpRequestOptions) =>
      request<T>("PUT", path, { ...options, body }),
    patch: <T>(path: string, body?: unknown, options?: HttpRequestOptions) =>
      request<T>("PATCH", path, { ...options, body }),
    delete: <T>(path: string, options?: HttpRequestOptions) => request<T>("DELETE", path, options),
  };
}

export type HttpClient = ReturnType<typeof createHttpClient>;

/** Client mặc định cho mọi service. */
export const http = createHttpClient();
