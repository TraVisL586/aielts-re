import type { AgentStep } from "../../../design-system";
import { NETWORK_ERROR } from "../../../services/http";
import { WritingApiError } from "../../../services/writingService";
import type { CriterionName, WritingCorrection } from "../../../types/writing";
import type { RunEvent, RunStage } from "../../../types/writingRun";

const STAGE_LABELS: Record<RunStage, string> = {
  extraction: "Đọc dữ kiện ảnh",
  metrics: "Đếm từ và chỉ số bài viết",
  retrieval: "Tra rubric theo tiêu chí",
  generation: "AI chấm bốn tiêu chí",
  verification: "Kiểm chứng dẫn chứng và điểm",
  finalization: "Tổng hợp kết quả",
};
const MAIN_STAGES: RunStage[] = ["metrics", "retrieval", "generation", "verification", "finalization"];

/**
 * Bước hiển thị từ event thật của /writing/runs (docs/use-cases/uc02/backend-live-progress.md).
 * Không suy phần trăm từ StepBudget; stage có thể quay lại (verify bị từ chối → generation chạy lại).
 */
export function stepsFromEvents(events: ReadonlyArray<RunEvent>, finished = false): AgentStep[] {
  const stages: RunStage[] = events.some((event) => event.stage === "extraction")
    ? ["extraction", ...MAIN_STAGES]
    : MAIN_STAGES;
  const latest = new Map<RunStage, RunEvent>();
  for (const event of events) latest.set(event.stage, event);
  const current = events.at(-1)?.stage;
  const currentIndex = current ? stages.indexOf(current) : -1;
  return stages.map((stage, index) => {
    const event = latest.get(stage);
    const detail = event && event.attempt > 1 ? `Lần ${event.attempt}` : undefined;
    const step = (status: AgentStep["status"]): AgentStep => ({
      id: stage,
      label: STAGE_LABELS[stage],
      status,
      detail,
    });
    if (finished) return step("done");
    if (event?.status === "failed") return step("error");
    // Bước đã bị vượt qua thì coi là xong, kể cả khi server không phát event riêng cho nó.
    if (index < currentIndex) return step("done");
    if (!event) return step("pending");
    // Bước sau bước hiện tại sẽ chạy lại (ví dụ verify bị từ chối → generation chạy lại).
    if (index > currentIndex) return step("pending");
    if (event.status === "completed") return step("done");
    if (event.status === "rejected" || event.status === "retrying") return step("retrying");
    return step("running");
  });
}

const CRITERION_CODES: Record<CriterionName, string> = {
  "Task Achievement": "TA",
  "Task Response": "TR",
  "Coherence and Cohesion": "CC",
  "Lexical Resource": "LR",
  "Grammatical Range and Accuracy": "GRA",
};

export const criterionCode = (name: CriterionName) => CRITERION_CODES[name];

/** Cờ riêng của UC02 chưa có trong FLAG_LABELS chung. */
export const WRITING_FLAG_LABELS: Readonly<Record<string, string>> = {
  possible_off_topic: "Cần xem lại mức độ liên quan đến đề",
  plagiarism_not_checked: "Chưa đối chiếu với kho bài tham khảo",
};

export const CORRECTION_CATEGORY: Record<WritingCorrection["category"], string> = {
  grammar: "Ngữ pháp · GRA",
  lexis: "Từ vựng · LR",
  cohesion: "Liên kết · CC",
  task: "Đáp ứng đề · TA/TR",
};

export type DiffToken = { kind: "same" | "removed" | "added"; text: string };

/** Diff theo từ (port từ DiagnosticDetails cũ) khi backend trả corrections.diff = null. */
export function wordDiff(before: string, after: string): DiffToken[] {
  const left = before.match(/\s+|[^\s]+/gu) ?? [];
  const right = after.match(/\s+|[^\s]+/gu) ?? [];
  // Giữ bộ nhớ trong giới hạn với câu gợi ý dài bất thường.
  if (left.length * right.length > 250000) {
    return [
      { kind: "removed", text: before },
      { kind: "added", text: after },
    ];
  }
  const lengths = Array.from({ length: left.length + 1 }, () => new Uint16Array(right.length + 1));
  for (let i = left.length - 1; i >= 0; i--) {
    for (let j = right.length - 1; j >= 0; j--) {
      lengths[i][j] = left[i] === right[j] ? lengths[i + 1][j + 1] + 1 : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  }
  const tokens: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length || j < right.length) {
    if (i < left.length && j < right.length && left[i] === right[j]) {
      tokens.push({ kind: "same", text: left[i++] });
      j++;
    } else if (i < left.length && (j === right.length || lengths[i + 1][j] >= lengths[i][j + 1])) {
      tokens.push({ kind: "removed", text: left[i++] });
    } else {
      tokens.push({ kind: "added", text: right[j++] });
    }
  }
  return tokens;
}

/** Câu báo lỗi cho người học; luôn nhắc bài viết vẫn được giữ và không tự nộp lại. */
export function gradingErrorMessage(error: unknown): string {
  if (error instanceof WritingApiError) {
    if (error.code === NETWORK_ERROR)
      return "Không kết nối được tới dịch vụ chấm. Kiểm tra mạng hoặc backend rồi gửi lại.";
    // Mã lỗi chỉ để người hỗ trợ tra cứu, đặt sau câu tiếng Việt thay vì chen giữa thông báo.
    return `${error.message} (Mã hỗ trợ: ${error.code})`;
  }
  if (error instanceof DOMException && error.name === "AbortError") return "Đã dừng theo dõi lượt chấm.";
  if (error instanceof Error) return error.message;
  return "Không thể kết nối dịch vụ chấm bài.";
}

const FUNCTION_WORDS = new Set(
  "a an the of to in on at for and or but nor so is are was were be been am do does did have has had with by from that those this these it its as if than then there their they them he she we you i not no".split(
    " ",
  ),
);

/**
 * Từ mới trong câu gợi ý (phần được thêm vào khi so với câu gốc) đáng lưu vào sổ tay từ vựng.
 * Tính bằng code từ diff, không do model chọn; bỏ từ chức năng, từ ngắn dưới 3 chữ cái, và từ đã có trong câu gốc.
 */
export function wordsWorthSaving(before: string, after: string, limit = 4): string[] {
  const original = new Set(before.toLowerCase().match(/[a-z]+/g) ?? []);
  const found: string[] = [];
  for (const token of wordDiff(before, after)) {
    if (token.kind !== "added") continue;
    for (const raw of token.text.match(/[A-Za-z]+/g) ?? []) {
      const word = raw.toLowerCase();
      if (word.length < 3 || FUNCTION_WORDS.has(word) || original.has(word) || found.includes(word)) continue;
      found.push(word);
      if (found.length >= limit) return found;
    }
  }
  return found;
}
