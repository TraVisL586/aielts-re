import { writingImageMultipart } from "./writingMultipart";
import { http } from "./http";
import { isWritingAssessment, type WritingAssessment, type WritingRequest } from "../types/writing";
import { isRunCreated, isRunSnapshot } from "../types/writingRun";
import { toWritingApiError } from "./writingService";

const RUNS_PATH = "/api/v1/writing/runs";

export function writingSubmission(
  input: WritingRequest,
  image?: File,
): { body: BodyInit; headers: Record<string, string> } {
  if (!image) return { body: JSON.stringify(input), headers: { "Content-Type": "application/json" } };
  if (input.task_type !== "task1" || input.context_id || input.context_revision !== undefined)
    throw new Error("Ảnh và context đã xác nhận không được gửi cùng nhau.");
  return writingImageMultipart(input, image);
}

// Lỗi HTTP (kể cả proxy trả HTML/body rỗng) thành WritingApiError giữ status để hook retry;
// lỗi mất kết nối khi đọc body (TypeError/AbortError) đi thẳng tới vòng retry của hook.
async function call(request: () => Promise<unknown>): Promise<unknown> {
  try {
    return await request();
  } catch (error) {
    throw toWritingApiError(error);
  }
}

export async function createWritingRun(input: WritingRequest, key: string, signal: AbortSignal, image?: File) {
  const submission = writingSubmission(input, image);
  const value = await call(() =>
    http.post(RUNS_PATH, submission.body, { headers: { ...submission.headers, "Idempotency-Key": key }, signal }),
  );
  if (!isRunCreated(value)) throw new Error("Phản hồi tạo lượt chấm không đúng contract.");
  return value;
}
export async function getWritingRun(runId: string, cursor: number, signal: AbortSignal) {
  const value = await call(() =>
    http.get(`${RUNS_PATH}/${encodeURIComponent(runId)}`, { query: { after_seq: cursor }, signal }),
  );
  if (
    !isRunSnapshot(value) ||
    value.run_id !== runId ||
    value.next_seq < cursor ||
    (value.has_more && value.next_seq === cursor) ||
    (value.events.length === 0
      ? value.next_seq !== cursor
      : value.events[value.events.length - 1].seq !== value.next_seq)
  )
    throw new Error("Snapshot tiến độ không đúng contract.");
  return value;
}
export async function getWritingRunResult(
  runId: string,
  input: WritingRequest,
  signal: AbortSignal,
): Promise<WritingAssessment> {
  const value = await call(() => http.get(`${RUNS_PATH}/${encodeURIComponent(runId)}/result`, { signal }));
  if (!isWritingAssessment(value, input.task_type, input.essay) || value.run_id !== runId)
    throw new Error("Kết quả không khớp lượt chấm hoặc bài đã nộp.");
  return value;
}
export async function evaluateWritingImage(input: WritingRequest, image: File, signal: AbortSignal) {
  const submission = writingSubmission(input, image);
  const value = await call(() =>
    http.post("/api/v1/writing/evaluate", submission.body, { headers: submission.headers, signal }),
  );
  if (!isWritingAssessment(value, input.task_type, input.essay)) throw new Error("Kết quả chấm không đúng contract.");
  return value;
}
