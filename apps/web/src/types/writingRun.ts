/** Thao tác của một bước chấm; bộ chấm giám khảo A dùng thêm các lượt sửa dẫn chứng/chẩn đoán. */
export const RUN_OPERATIONS = [
  "assessment",
  "full_repair",
  "criteria_repair",
  "corrections_repair",
  "transport_retry",
  "evidence_repair",
  "evidence_corrections_repair",
  "diagnostics_repair",
  "mixed_repair",
] as const;
export type RunOperation = (typeof RUN_OPERATIONS)[number];

export type RunStatus = "queued" | "running" | "succeeded" | "failed" | "interrupted";
export type RunStage = "extraction" | "metrics" | "retrieval" | "generation" | "verification" | "finalization";
export type StepBudget = { used: number; limit: number };
export type RunEvent = {
  run_id: string;
  seq: number;
  stage: RunStage;
  node: string;
  status: "started" | "completed" | "rejected" | "retrying" | "failed";
  operation: RunOperation | null;
  attempt: number;
  step_budget: StepBudget;
};
export type RunCreated = { run_id: string; status: RunStatus; poll_url: string; result_url: string };
export type RunSnapshot = {
  run_id: string;
  status: RunStatus;
  step_budget: StepBudget;
  events: RunEvent[];
  next_seq: number;
  has_more: boolean;
  result_url: string | null;
  error: { code: string; detail: string } | null;
};

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}
function integer(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
function budget(value: unknown): value is StepBudget {
  return record(value) && integer(value.used) && integer(value.limit) && value.limit > 0 && value.used <= value.limit;
}
function status(value: unknown): value is RunStatus {
  return typeof value === "string" && ["queued", "running", "succeeded", "failed", "interrupted"].includes(value);
}
export function isRunCreated(value: unknown): value is RunCreated {
  return (
    record(value) &&
    typeof value.run_id === "string" &&
    value.run_id.length > 0 &&
    status(value.status) &&
    typeof value.poll_url === "string" &&
    typeof value.result_url === "string"
  );
}
export function isRunEvent(value: unknown): value is RunEvent {
  return (
    record(value) &&
    typeof value.run_id === "string" &&
    integer(value.seq) &&
    value.seq > 0 &&
    typeof value.node === "string" &&
    typeof value.stage === "string" &&
    ["extraction", "metrics", "retrieval", "generation", "verification", "finalization"].includes(value.stage) &&
    typeof value.status === "string" &&
    ["started", "completed", "rejected", "retrying", "failed"].includes(value.status) &&
    (value.operation === null ||
      (typeof value.operation === "string" && (RUN_OPERATIONS as readonly string[]).includes(value.operation))) &&
    integer(value.attempt) &&
    value.attempt > 0 &&
    budget(value.step_budget)
  );
}
export function isRunSnapshot(value: unknown): value is RunSnapshot {
  if (
    !record(value) ||
    typeof value.run_id !== "string" ||
    !status(value.status) ||
    !budget(value.step_budget) ||
    !Array.isArray(value.events) ||
    !value.events.every(isRunEvent) ||
    !integer(value.next_seq) ||
    typeof value.has_more !== "boolean"
  )
    return false;
  if (!(value.result_url === null || typeof value.result_url === "string")) return false;
  const error = value.error;
  if (!(error === null || (record(error) && typeof error.code === "string" && typeof error.detail === "string")))
    return false;
  if ((value.status === "failed" || value.status === "interrupted") && error === null) return false;
  if (value.status === "succeeded" && typeof value.result_url !== "string") return false;
  return value.events.every(
    (event, index, events) =>
      event.run_id === value.run_id &&
      event.seq <= (value.next_seq as number) &&
      (index === 0 || event.seq > events[index - 1].seq),
  );
}
