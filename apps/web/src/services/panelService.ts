import { writingImageMultipart } from "./writingMultipart";
import { ApiError, createHttpClient, http, type HttpClient } from "./http";
import {
  isPanelCreated,
  isPanelRunView,
  isPublishedPanel,
  type PanelCreated,
  type PanelRunView,
  type PublishedPanel,
} from "../types/panel";
import { isWritingAssessment, type WritingRequest, type WritingAssessment } from "../types/writing";
import { writingSubmission } from "./writingRunService";

export interface PanelHostAdapter {
  getCredential(signal: AbortSignal): string | null | Promise<string | null>;
}
declare global {
  interface Window {
    ieltsPanelHost?: PanelHostAdapter;
  }
}
/** Proxy cục bộ của Vite dev (localPanelProxy): cùng origin với web, không dùng VITE_API_BASE_URL. */
export const localPanelPath = "/__ielts_local_panel";
export const localPanelHeaders = { "X-IELTS-Local-Panel": "1" };
export const panelApiPath = "/api/v1/writing/panel";
let localPanelConnected = false;
let accountPanelConnected = false;
export function setAccountPanelConnected(connected: boolean) {
  accountPanelConnected = connected;
}
export const usesLocalPanel = () => localPanelConnected && !window.ieltsPanelHost;
export function setLocalPanelConnected(connected: boolean) {
  localPanelConnected = connected;
}
export const hasPanelHost = () =>
  accountPanelConnected || typeof window.ieltsPanelHost?.getCredential === "function" || usesLocalPanel();

/** Lỗi API của Hội đồng: là ApiError của services/http.ts, kèm run_id mà backend UC07 trả trong body lỗi. */
export class PanelApiError extends ApiError {
  constructor(
    message: string,
    status = 0,
    code = "INVALID_PANEL_RESPONSE",
    public runId: string | null = null,
    source?: ApiError,
  ) {
    super(
      status,
      code,
      message,
      source?.retryable ?? (status >= 500 || status === 429),
      source?.requestId,
      source?.payload,
    );
    this.name = "PanelApiError";
  }
}

export function toPanelApiError(error: unknown): unknown {
  if (!(error instanceof ApiError) || error instanceof PanelApiError) return error;
  const payload =
    typeof error.payload === "object" && error.payload !== null ? (error.payload as { run_id?: unknown }) : {};
  return new PanelApiError(
    error.message,
    error.status,
    error.code,
    typeof payload.run_id === "string" ? payload.run_id : null,
    error,
  );
}

export type PanelTarget = { base: string; headers: Record<string, string>; local: boolean };
const localHttp = createHttpClient({ baseUrl: "" });
/** Client phù hợp với đích: proxy cục bộ cùng origin hoặc API qua VITE_API_BASE_URL. */
export const panelHttp = (target: PanelTarget): HttpClient => (target.local ? localHttp : http);

export async function panelRequestTarget(signal: AbortSignal): Promise<PanelTarget> {
  signal.throwIfAborted();
  if (accountPanelConnected) return { base: panelApiPath, headers: {}, local: false };
  if (usesLocalPanel()) return { base: localPanelPath, headers: localPanelHeaders, local: true };
  const host = window.ieltsPanelHost;
  if (!host) throw new PanelApiError("Hội đồng chưa kết nối: cần credential từ host.", 0, "HOST_NOT_CONNECTED");
  const credential = await host.getCredential(signal);
  signal.throwIfAborted();
  if (!credential?.trim())
    throw new PanelApiError("Hội đồng chưa kết nối: host chưa cấp credential.", 401, "HOST_NOT_CONNECTED");
  return { base: panelApiPath, headers: { Authorization: `Bearer ${credential}` }, local: false };
}
function submission(input: WritingRequest, image?: File): { body: BodyInit; headers: Record<string, string> } {
  if (!image) return writingSubmission(input);
  if (input.task_type !== "task1" || input.context_id || input.context_revision !== undefined)
    throw new PanelApiError("Ảnh và context đã xác nhận không được gửi cùng nhau.");
  return writingImageMultipart(input, image);
}
type PanelRequest = {
  method?: "GET" | "POST";
  body?: BodyInit;
  headers?: Record<string, string>;
  cache?: RequestCache;
};
async function request(
  path: string,
  signal: AbortSignal,
  init: PanelRequest = {},
): Promise<{ value: unknown; headers: Headers }> {
  const target = await panelRequestTarget(signal);
  let responseHeaders = new Headers();
  // http.ts chỉ trả payload; client riêng cho lượt này giữ header phản hồi (X-IELTS-Lexical-Feedback).
  const client = createHttpClient({
    baseUrl: target.local ? "" : undefined,
    fetchImpl: async (input, options) => {
      const response = await globalThis.fetch(input, options);
      responseHeaders = response.headers;
      return response;
    },
  });
  try {
    const value = await client.request<unknown>(init.method ?? "GET", target.base + path, {
      body: init.body,
      signal,
      headers: { ...init.headers, ...target.headers },
      ...(init.cache ? { cache: init.cache } : {}),
    });
    return { value, headers: responseHeaders };
  } catch (error) {
    throw toPanelApiError(error);
  }
}
async function create(
  path: string,
  input: WritingRequest | { source_run_id: string },
  key: string,
  signal: AbortSignal,
  image?: File,
): Promise<PanelCreated> {
  const body =
    "source_run_id" in input
      ? { body: JSON.stringify(input), headers: { "Content-Type": "application/json" } }
      : submission(input, image);
  const { value: v } = await request(path, signal, {
    method: "POST",
    ...body,
    headers: { ...body.headers, "Idempotency-Key": key },
  });
  if (!isPanelCreated(v)) throw new PanelApiError("Phản hồi tạo lượt chấm không đúng contract.");
  return v;
}
export const createPanelRun = (input: WritingRequest, key: string, signal: AbortSignal, image?: File) =>
  create("/runs", input, key, signal, image);
export const createSingleRun = (input: WritingRequest, key: string, signal: AbortSignal, image?: File) =>
  create("/single/runs", input, key, signal, image);
export const upgradeSingleRun = (source: string, key: string, signal: AbortSignal) =>
  create("/runs/from-single", { source_run_id: source }, key, signal);
export async function pollPanelRun(
  run: string,
  cursor: number,
  signal: AbortSignal,
  single = false,
): Promise<PanelRunView> {
  const { value: v } = await request(
    `${single ? "/single" : ""}/runs/${encodeURIComponent(run)}?after_seq=${cursor}`,
    signal,
  );
  if (
    !isPanelRunView(v) ||
    v.run_id !== run ||
    v.next_seq < cursor ||
    (v.has_more && v.next_seq === cursor) ||
    v.events.some((e) => e.seq <= cursor) ||
    (v.events.length ? v.events.at(-1)!.seq !== v.next_seq : v.next_seq !== cursor)
  )
    throw new PanelApiError("Tiến độ không khớp lượt chấm hoặc cursor.");
  return v;
}
export async function getPanelResult(run: string, input: WritingRequest, signal: AbortSignal): Promise<PublishedPanel> {
  const { value: v } = await request(`/runs/${encodeURIComponent(run)}/result`, signal);
  if (!isPublishedPanel(v, input.task_type, input.essay) || v.run_id !== run)
    throw new PanelApiError("Kết quả không khớp lượt hội đồng hoặc bản đã nộp.");
  return v;
}
export async function getSingleResult(
  run: string,
  input: WritingRequest,
  signal: AbortSignal,
): Promise<WritingAssessment> {
  const { value: v, headers } = await request(`/single/runs/${encodeURIComponent(run)}/result`, signal, {
    cache: "no-store",
  });
  if (!isWritingAssessment(v, input.task_type, input.essay) || v.run_id !== run)
    throw new PanelApiError("Kết quả single không khớp nguồn hoặc bản đã nộp.");
  const status = headers.get("X-IELTS-Lexical-Feedback");
  if (status === null) return v;
  if (status === "pending" || status === "complete" || status === "unavailable")
    return { ...v, lexical_feedback_status: status };
  throw new PanelApiError("Trạng thái góp ý từ vựng không hợp lệ.");
}
