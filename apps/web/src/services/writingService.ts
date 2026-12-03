import { writingImageMultipart } from "./writingMultipart";
import { ApiError, buildUrl, http, type HttpClient } from "./http";
import {
  isWritingAssessment,
  type Task1ContextResponse,
  type Task1PresetSummary,
  type Task1VisualData,
  type WritingAssessment,
  type WritingRequest,
} from "../types/writing";
import { hasPanelHost, panelHttp, panelRequestTarget } from "./panelService";

/** Base cho thẻ <img> trỏ thẳng tới API; cùng nguồn với base mà services/http.ts dùng. */
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";
const WRITING_PATH = "/api/v1/writing";

type ContextTarget = { client: HttpClient; base: string; headers: Record<string, string> };

async function contextTarget(signal?: AbortSignal, usePanel = hasPanelHost()): Promise<ContextTarget> {
  if (!usePanel) return { client: http, base: WRITING_PATH, headers: {} };
  const target = await panelRequestTarget(signal ?? new AbortController().signal);
  return { client: panelHttp(target), base: target.base, headers: target.headers };
}

/** Lỗi API của Writing: là ApiError của services/http.ts, kèm run_id mà backend UC02 trả trong body lỗi. */
export class WritingApiError extends ApiError {
  constructor(
    message: string,
    status: number,
    code: string,
    public readonly runId: string,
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
    this.name = "WritingApiError";
  }
}

/** Đổi ApiError thành WritingApiError. Lỗi đọc body (TypeError, AbortError) giữ nguyên để hook tự quyết retry. */
export function toWritingApiError(error: unknown): unknown {
  if (!(error instanceof ApiError) || error instanceof WritingApiError) return error;
  const payload = isRecord(error.payload) ? error.payload : {};
  const runId = typeof payload.run_id === "string" ? payload.run_id : "unknown";
  return new WritingApiError(`${error.message} (run: ${runId})`, error.status, error.code, runId, error);
}

async function call<T>(request: () => Promise<T>): Promise<T> {
  try {
    return await request();
  } catch (error) {
    throw toWritingApiError(error);
  }
}

function isTask1VisualData(value: unknown): value is Task1VisualData {
  return (
    isRecord(value) &&
    Array.isArray(value.panels) &&
    value.panels.length > 0 &&
    value.panels.every((panel) => isRecord(panel) && ["chart", "process", "map"].includes(String(panel.kind))) &&
    Array.isArray(value.uncertainties) &&
    value.uncertainties.every((item) => typeof item === "string")
  );
}

function isTask1ContextResponse(value: unknown): value is Task1ContextResponse {
  return (
    isRecord(value) &&
    typeof value.context_id === "string" &&
    typeof value.revision === "number" &&
    Number.isInteger(value.revision) &&
    value.revision >= 1 &&
    value.schema_version === "task1-context-v1" &&
    (value.source === "upload" || value.source === "preset") &&
    (value.status === "needs_review" || value.status === "confirmed") &&
    typeof value.prompt === "string" &&
    typeof value.context_sha256 === "string" &&
    Array.isArray(value.validation_issues) &&
    value.validation_issues.every((item) => typeof item === "string") &&
    isTask1VisualData(value.data)
  );
}

function task1Context(payload: unknown): Task1ContextResponse {
  if (!isTask1ContextResponse(payload)) throw new Error("Phản hồi API dữ kiện ảnh không đúng định dạng.");
  return payload;
}

export async function evaluateWriting(input: WritingRequest, signal?: AbortSignal): Promise<WritingAssessment> {
  const payload = await call(() => http.post<unknown>(`${WRITING_PATH}/evaluate`, input, { signal }));

  if (!isWritingAssessment(payload, input.task_type, input.essay)) {
    const runId = isRecord(payload) && typeof payload.run_id === "string" ? ` (run: ${payload.run_id})` : "";
    throw new Error(`Phản hồi API không đúng định dạng kết quả Writing.${runId}`);
  }

  return payload;
}

export async function uploadTask1Context(
  prompt: string,
  image: File,
  signal?: AbortSignal,
  usePanel?: boolean,
): Promise<Task1ContextResponse> {
  const target = await contextTarget(signal, usePanel);
  const { body, headers } = writingImageMultipart({ prompt }, image);
  return task1Context(
    await call(() =>
      target.client.post<unknown>(`${target.base}/task1-context`, body, {
        headers: { ...target.headers, ...headers },
        signal,
      }),
    ),
  );
}

export async function getTask1Context(contextId: string, signal?: AbortSignal): Promise<Task1ContextResponse> {
  const target = await contextTarget(signal);
  return task1Context(
    await call(() =>
      target.client.get<unknown>(`${target.base}/task1-context/${encodeURIComponent(contextId)}`, {
        signal,
        headers: target.headers,
      }),
    ),
  );
}

export async function confirmTask1Context(
  contextId: string,
  revision: number,
  data: Task1VisualData,
  signal?: AbortSignal,
  usePanel?: boolean,
): Promise<Task1ContextResponse> {
  const target = await contextTarget(signal, usePanel);
  return task1Context(
    await call(() =>
      target.client.post<unknown>(
        `${target.base}/task1-context/${encodeURIComponent(contextId)}/confirm`,
        { revision, data },
        { signal, headers: target.headers },
      ),
    ),
  );
}

export async function listTask1Presets(signal?: AbortSignal): Promise<Task1PresetSummary[]> {
  const payload = await call(() => http.get<unknown>(`${WRITING_PATH}/task1-presets`, { signal }));
  if (
    !Array.isArray(payload) ||
    !payload.every(
      (item) =>
        isRecord(item) &&
        typeof item.preset_id === "string" &&
        typeof item.context_id === "string" &&
        typeof item.revision === "number" &&
        typeof item.prompt === "string",
    )
  ) {
    throw new Error("Phản hồi API danh sách đề ảnh không đúng định dạng.");
  }
  return payload as Task1PresetSummary[];
}

export async function getTask1Preset(
  presetId: string,
  signal?: AbortSignal,
  usePanel = false,
): Promise<Task1ContextResponse> {
  const target = await contextTarget(signal, usePanel);
  const path = usePanel ? "task1-context/presets" : "task1-presets";
  return task1Context(
    await call(() =>
      target.client.get<unknown>(`${target.base}/${path}/${encodeURIComponent(presetId)}`, {
        signal,
        headers: target.headers,
      }),
    ),
  );
}

export function task1ContextImageUrl(contextId: string): string {
  return buildUrl(API_BASE_URL, `${WRITING_PATH}/task1-context/${encodeURIComponent(contextId)}/image`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
