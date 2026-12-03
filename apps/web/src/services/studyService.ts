import { ApiError, http } from "./http";

export type MemoryEvidence = {
  attempt_id: string;
  quote: string;
  date: string;
  outcome?: "error" | "correct";
};

export type Memory = {
  id: string;
  kind: string;
  weakness: string;
  status: string;
  count: number;
  first_seen: string;
  last_seen: string;
  disputed: boolean;
  note: string;
  drills_completed?: number;
  completed_stages?: string[];
  evidence: MemoryEvidence[];
};

export type Activity = {
  id: string;
  date: string;
  week: string;
  minutes: number;
  title: string;
  instructions?: string;
  done_when?: string;
  memory_id?: string | null;
  link: string;
  status: string;
  completion_source?: string;
  completed?: string;
  stage?: string;
  format?: "practice" | "vocabulary" | "essay" | "report_practice" | "speaking";
  resource_id?: string;
  report_practice?: {
    skill: string;
    criterion: string;
    submission_id: string;
    publication_revision: number;
    exercise?: "practice" | "self_review";
  };
  prompt?: string;
  srs_card_ids?: string[];
  srs_due_on?: string;
  steps?: string[];
  why?: string;
  deliverable?: string;
  success_checks?: string[];
  evidence_ref?: { attempt_id: string; quote: string } | null;
  deleted?: boolean;
};

export type WeekSummary = {
  week: string;
  scheduled_minutes: number;
  already_allocated_minutes: number;
  unallocated_minutes: number;
  objective: string;
  note?: string;
};

export type Plan = {
  id: string;
  status: string;
  needs_review: boolean;
  reason: string;
  activities: Activity[];
  priorities: string[];
  reason_rejected?: string;
  decided_at?: string;
  policy_version?: string;
  weeks?: WeekSummary[];
  overdue_count?: number;
};

export type StudyGoal = {
  target_band: number | null;
  exam_date: string | null;
  weekly_minutes: number | null;
  study_days?: number[];
  session_minutes?: number;
  time_basis?: "daily" | "weekly";
  daily_minutes?: number | null;
  study_cue?: string;
};

export type StudySource = {
  id: string;
  essay: string;
  assessment?: {
    corrections?: { original: string; suggestion?: string; reason?: string }[];
  };
};

export type StudySnapshot = {
  revision: number;
  context: number;
  goal: StudyGoal | null;
  memories: Memory[];
  plans: Plan[];
  ledger: Activity[];
  pending_sources: number;
  today: string;
  expired?: boolean;
  budget_notice?: string;
  retention_days?: number;
  disclaimer: string;
  learning_summary?: {
    activity_id: string;
    status: string;
    completion_source?: string;
  }[];
};

export type LearningLesson = {
  focus?: { kind: string; description: string } | null;
  focus_feedback?: LearningLesson["feedback"];
  activity: Activity & {
    format?: string;
    resource_id?: string;
    prompt?: string;
    srs_card_ids?: string[];
  };
  planned: boolean;
  today?: string;
  can_reschedule?: boolean;
  can_start: boolean;
  blocked_reason: string;
  format: "practice" | "vocabulary" | "essay" | "report_practice" | "speaking";
  status: string;
  completion_source?: string;
  speaking_run_id?: string;
  version: number;
  revision: number;
  draft: string;
  steps: string[];
  title: string;
  min_words: number;
  practice_attempts?: number;
  pending?: boolean;
  analysis_status?: string;
  analysis_error?: string;
  plan_needs_review?: boolean;
  vocabulary_session?: string;
  destination?: string;
  source?: {
    id: string;
    quote: string;
    corrections: { original: string; suggestion: string; reason?: string }[];
  } | null;
  feedback?: {
    summary: string;
    next_step?: string;
    addresses_task?: boolean;
    product_met?: boolean;
    focus_outcome?: string;
    evidence?: string;
    corrections?: { original: string; suggestion: string; reason: string }[];
    disclaimer?: string;
    run_id?: string;
  } | null;
  assessment?: unknown;
  next_activity?: { id: string; title: string; date?: string; due_today?: boolean } | null;
};

export type StudySuggestion = {
  id: string;
  title: string;
  kind: "resume" | "resource";
  reason: string;
  href?: string;
  saved?: boolean;
  activity_id?: string;
};

export class StudyApiError extends Error {
  constructor(
    message: string,
    public code: string,
    public status: number,
    public retryable = false,
  ) {
    super(message);
    this.name = "StudyApiError";
  }
}

export const isDemoDataEnabled = (): boolean => import.meta.env.VITE_DEMO_DATA === "true";

function timeoutFor(path: string): number {
  if (path === "/sync-writing" || path.endsWith("/submit") || path.endsWith("/check-focus")) {
    return 125_000;
  }
  return 15_000;
}

function mapApiError(error: ApiError): StudyApiError {
  if (error.status === 0) {
    return new StudyApiError(
      "Chưa xác nhận được kết quả. Hãy tải lại để kiểm tra trước khi thử tiếp.",
      "CONNECTION_ERROR",
      0,
      true,
    );
  }
  if (error.status === 401) {
    return new StudyApiError(error.message || "Hãy đăng nhập bằng tài khoản học viên.", "AUTH_REQUIRED", 401, false);
  }
  const lowerCode = error.code.toLowerCase();
  const lowerMsg = error.message.toLowerCase();
  if (error.status === 409 && (lowerCode.includes("erasure") || lowerMsg.includes("xóa lịch sử"))) {
    return new StudyApiError(error.message || "Đang xử lý yêu cầu xóa lịch sử học tập.", "PENDING_ERASURE", 409, false);
  }
  if (error.status === 504) {
    return new StudyApiError(
      error.message || "Phân tích quá thời gian. Hồ sơ chưa được cập nhật; hãy thử lại.",
      "ANALYSIS_TIMEOUT",
      504,
      true,
    );
  }
  const code = error.code.startsWith("HTTP_") ? "INVALID_REQUEST" : error.code;
  return new StudyApiError(
    error.message || "Thông tin chưa hợp lệ. Hãy kiểm tra lại.",
    code,
    error.status,
    error.retryable,
  );
}

export async function studyApi<T>(
  path = "",
  body?: unknown,
  options: { signal?: AbortSignal; silentUnauthorized?: boolean } = {},
): Promise<T> {
  const controller = new AbortController();
  const external = options.signal;
  const onExternalAbort = () => controller.abort();
  if (external) {
    if (external.aborted) controller.abort();
    else external.addEventListener("abort", onExternalAbort, { once: true });
  }
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutFor(path));

  const endpoint = `/api/v1/study${path}`;
  try {
    return body === undefined
      ? await http.get<T>(endpoint, { signal: controller.signal, silentUnauthorized: options.silentUnauthorized })
      : await http.post<T>(endpoint, body, {
          signal: controller.signal,
          silentUnauthorized: options.silentUnauthorized,
        });
  } catch (error) {
    if (error instanceof StudyApiError) throw error;
    if (error instanceof ApiError) throw mapApiError(error);
    if (external?.aborted && !timedOut) throw error;
    throw new StudyApiError(
      "Chưa xác nhận được kết quả. Hãy tải lại để kiểm tra trước khi thử tiếp.",
      "CONNECTION_ERROR",
      0,
      true,
    );
  } finally {
    window.clearTimeout(timer);
    external?.removeEventListener("abort", onExternalAbort);
  }
}
