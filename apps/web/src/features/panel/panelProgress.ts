import type { AgentStep } from "../../design-system";
import type { PanelEvent, PublishedPanel } from "../../types/panel";
import type { CriterionName } from "../../types/writing";

type StepDef = readonly [stage: string, label: string];

export const EXAMINER_STEPS: readonly StepDef[] = [
  ["metrics", "Đếm từ và chỉ số bài viết"],
  ["retrieval", "Tra rubric theo tiêu chí"],
  ["generation", "Chấm bốn tiêu chí"],
  ["verification", "Kiểm chứng dẫn chứng và điểm"],
];

export const MODERATOR_STEPS: readonly StepDef[] = [
  ["comparison", "Đối chiếu kết quả A và B"],
  ["moderation", "Phân xử tiêu chí bất đồng"],
  ["finalization", "Chốt kết quả hội đồng"],
];

/**
 * Bước của một vai (A, B hoặc moderator/panel) lấy từ event thật của lượt hội đồng.
 * Bước sau bước hiện tại chờ chạy lại (verify bị từ chối thì generation chạy lại); không suy % từ ngân sách.
 */
export function roleSteps(
  events: ReadonlyArray<PanelEvent>,
  defs: readonly StepDef[],
  { reused = false, finished = false }: { reused?: boolean; finished?: boolean } = {},
): AgentStep[] {
  const stages = defs.map(([stage]) => stage);
  const own = events.filter((event) => stages.includes(event.stage));
  const latest = new Map<string, PanelEvent>();
  for (const event of own) latest.set(event.stage, event);
  const currentIndex = own.length ? stages.indexOf(own[own.length - 1].stage) : -1;
  const fallback = own.some((event) => event.operation === "fallback_model");
  return defs.map(([stage, label], index) => {
    const event = latest.get(stage);
    const detail = reused
      ? "Dùng lại bản chấm đơn"
      : fallback && index >= stages.indexOf("generation")
        ? "Đang chấm lại bằng model dự phòng"
        : event && event.attempt > 1
          ? `Lần ${event.attempt}`
          : undefined;
    const step = (status: AgentStep["status"]): AgentStep => ({ id: stage, label, status, detail });
    if (reused || finished) return step("done");
    if (event?.status === "failed") return step("error");
    // Bước đã bị vượt qua thì coi là xong, kể cả khi server không phát event riêng cho nó.
    if (index < currentIndex) return step("done");
    if (!event) return step("pending");
    if (index > currentIndex) return step("pending");
    if (event.status === "completed") return step("done");
    if (event.status === "rejected" || event.status === "retrying") return step("retrying");
    return step("running");
  });
}

export const isReusedSource = (events: ReadonlyArray<PanelEvent>) =>
  events.some((event) => event.role === "A" && event.operation === "source_reuse");

export const PANEL_STATUS_TEXT: Record<string, string> = {
  queued: "Bài đã được nhận, đang chờ tới lượt chấm.",
  running: "Hội đồng đang chấm bài của bạn.",
  awaiting_teacher: "Hội đồng chuyển bài cho giáo viên duyệt.",
  completed: "Đã chấm xong, đang tải kết quả.",
  regrade_required: "Giáo viên yêu cầu chấm lại. Hệ thống không tự nộp lại.",
  failed: "Lượt chấm không thành công.",
  interrupted: "Lượt chấm bị gián đoạn.",
};

const CODES: Record<CriterionName, string> = {
  "Task Achievement": "TA",
  "Task Response": "TR",
  "Coherence and Cohesion": "CC",
  "Lexical Resource": "LR",
  "Grammatical Range and Accuracy": "GRA",
};
export const panelCriterionCode = (name: CriterionName) => CODES[name];

export const DECISION_CRITERIA: Record<string, string> = {
  TA: "Task Achievement",
  TR: "Task Response",
  CC: "Coherence and Cohesion",
  LR: "Lexical Resource",
  GRA: "Grammatical Range and Accuracy",
  overall: "Điểm tổng",
};

export const DECISION_ACTIONS: Record<"keep_A" | "keep_B" | "reassess", string> = {
  keep_A: "Giữ điểm giám khảo A",
  keep_B: "Giữ điểm giám khảo B",
  reassess: "Đánh giá lại",
};

/** Nhãn nguồn của điểm cuối, luôn kèm chữ (không chỉ màu). */
export function panelSourceLabel(result: Pick<PublishedPanel, "source" | "policy_version">): string {
  if (result.source === "teacher") return "Giáo viên công bố";
  if (result.source === "moderator") return "Quyết định của moderator";
  return result.policy_version === "uc07-merge-whole-criteria-v2"
    ? "Đồng thuận giám khảo A/B"
    : "Trung bình giám khảo A/B";
}

/** Độ lệch là hiệu hai band, không phải một band: hiển thị số thường, không qua EstimateLabel. */
export const formatDelta = (value: number) => value.toFixed(1);

/**
 * Ngưỡng gọi moderator, giống `THRESHOLD_RULE` của backend (uc07_panel/coordination_trace.py).
 * Chỉ dùng để gắn chữ "Vượt ngưỡng" lên bảng; việc có gọi moderator hay không luôn lấy `moderator_called` từ server.
 */
export const MODERATOR_RULE =
  "Moderator được gọi khi điểm tổng của hai giám khảo lệch hơn 0.5 hoặc một tiêu chí lệch từ 1.0 trở lên.";
export const exceedsThreshold = (value: number, scope: "overall" | "criterion") =>
  scope === "overall" ? Math.abs(value) > 0.5 : Math.abs(value) >= 1;
