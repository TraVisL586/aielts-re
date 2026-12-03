import type {
  CriterionName,
  Task1ContextReference,
  WritingAssessment,
  WritingCorrection,
  WritingCriterion,
  WritingTaskType,
} from "./writing";

export type ProcessingStatus =
  "queued" | "running" | "awaiting_teacher" | "completed" | "regrade_required" | "failed" | "interrupted";
export type PublicationStatus = "withheld" | "published_ai" | "published_teacher";
export type PanelEvent = {
  run_id: string;
  seq: number;
  role: "prepare" | "A" | "B" | "moderator" | "panel";
  stage: string;
  node: string;
  status: string;
  operation: string | null;
  attempt: number;
  step_budget: { used: number; limit: number };
};
export type PanelCreated = {
  run_id: string;
  processing_status: ProcessingStatus;
  publication_status: PublicationStatus;
  poll_url: string;
  result_url: string;
};
export type PanelRunView = {
  run_id: string;
  reused_source_run_id: string | null;
  processing_status: ProcessingStatus;
  publication_status: PublicationStatus;
  requires_teacher_approval: boolean;
  moderator_called: boolean;
  events: PanelEvent[];
  next_seq: number;
  has_more: boolean;
  result_url: string | null;
  error: { code: string; detail: string } | null;
};
export type PanelAssessment = {
  task_type: WritingTaskType;
  overall_band: number;
  criteria: WritingCriterion[];
  corrections: WritingCorrection[];
  feedback_status?: "complete" | "partial";
};
type EvidenceRef = { artifact_id: string; criterion: string; evidence_index: number };
type Resolution = {
  criterion: string;
  action: "keep_A" | "keep_B" | "reassess";
  reason: string;
  evidence_refs: EvidenceRef[];
  descriptor_refs: string[];
  outside_range_reason: string | null;
};
type Issue = { criterion: string; issue: string; impact_on_score: string; evidence_refs: EvidenceRef[] };
export type PublishedPanel = {
  run_id: string;
  reused_source_run_id: string | null;
  snapshot_id: string;
  task_type: WritingTaskType;
  contract_version: "uc07-writing-panel-v1";
  policy_version: string;
  processing_status: "completed";
  publication_status: "published_ai" | "published_teacher";
  source: "mean" | "moderator" | "teacher";
  requires_teacher_approval: false;
  moderator_called: boolean;
  final_score: { criteria: { criterion: CriterionName; band: number }[]; overall_band: number };
  examiner_assessments: { A: PanelAssessment; B: PanelAssessment };
  delta: { overall: number; criteria: Record<string, number> };
  moderator_decision: {
    decision: "resolve" | "refer_teacher";
    assessment: PanelAssessment | null;
    rationale: string;
    resolutions: Resolution[];
    unresolved_issues: Issue[];
  } | null;
  teacher_decision_summary: { action: "approve" | "adjust"; reason: string; revision: number } | null;
  visual_context: Task1ContextReference | null;
  pacing: WritingAssessment["pacing"];
  disclaimer: string;
};

const record = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const integer = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const band = (v: unknown, step = 2): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 9 && Number.isInteger(v * step);
const keys = (v: Record<string, unknown>, allowed: string) =>
  Object.keys(v).every((k) => allowed.split(" ").includes(k));
const nullableId = (v: unknown) => v === null || text(v);
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(text);
const processing = (v: unknown) =>
  ["queued", "running", "awaiting_teacher", "completed", "regrade_required", "failed", "interrupted"].includes(
    String(v),
  );
const publication = (v: unknown) => ["withheld", "published_ai", "published_teacher"].includes(String(v));
const names = (task: WritingTaskType) => [
  task === "task1" ? "Task Achievement" : "Task Response",
  "Coherence and Cohesion",
  "Lexical Resource",
  "Grammatical Range and Accuracy",
];
const codes = (task: WritingTaskType) => [task === "task1" ? "TA" : "TR", "CC", "LR", "GRA"];

export function isPanelCreated(v: unknown): v is PanelCreated {
  return (
    record(v) &&
    keys(v, "run_id processing_status publication_status poll_url result_url") &&
    text(v.run_id) &&
    processing(v.processing_status) &&
    publication(v.publication_status) &&
    text(v.poll_url) &&
    text(v.result_url)
  );
}
export function isPanelRunView(v: unknown): v is PanelRunView {
  if (
    !record(v) ||
    !keys(
      v,
      "run_id reused_source_run_id processing_status publication_status requires_teacher_approval moderator_called events next_seq has_more result_url error",
    ) ||
    !text(v.run_id) ||
    !nullableId(v.reused_source_run_id) ||
    !processing(v.processing_status) ||
    !publication(v.publication_status) ||
    typeof v.requires_teacher_approval !== "boolean" ||
    typeof v.moderator_called !== "boolean" ||
    !integer(v.next_seq) ||
    typeof v.has_more !== "boolean" ||
    !nullableId(v.result_url) ||
    !(
      v.error === null ||
      (record(v.error) && keys(v.error, "code detail") && text(v.error.code) && text(v.error.detail))
    ) ||
    !Array.isArray(v.events) ||
    v.events.length > 100
  )
    return false;
  let last = 0;
  for (const e of v.events) {
    if (
      !record(e) ||
      !keys(e, "run_id seq role stage node status operation attempt step_budget") ||
      e.run_id !== v.run_id ||
      !integer(e.seq) ||
      e.seq <= last ||
      !["prepare", "A", "B", "moderator", "panel"].includes(String(e.role)) ||
      ![
        "prepare",
        "metrics",
        "retrieval",
        "generation",
        "verification",
        "comparison",
        "moderation",
        "finalization",
        "awaiting_teacher",
      ].includes(String(e.stage)) ||
      !text(e.node) ||
      !/^[a-z_]{1,48}$/.test(e.node) ||
      !["started", "completed", "rejected", "retrying", "failed"].includes(String(e.status)) ||
      !(e.operation === null || (text(e.operation) && /^[a-z_]{1,48}$/.test(e.operation))) ||
      !integer(e.attempt) ||
      e.attempt < 1 ||
      !record(e.step_budget) ||
      !keys(e.step_budget, "used limit") ||
      !integer(e.step_budget.used) ||
      !integer(e.step_budget.limit) ||
      e.step_budget.used > e.step_budget.limit
    )
      return false;
    last = e.seq;
  }
  return (
    last <= v.next_seq &&
    (v.publication_status === "withheld" ? v.result_url === null : v.processing_status === "completed") &&
    (v.processing_status === "awaiting_teacher"
      ? v.requires_teacher_approval && v.publication_status === "withheld"
      : !v.requires_teacher_approval) &&
    (!["failed", "interrupted"].includes(String(v.processing_status)) || v.error !== null)
  );
}

function assessment(v: unknown, task: WritingTaskType, essay: string): v is PanelAssessment {
  if (
    !record(v) ||
    !keys(v, "task_type overall_band criteria corrections feedback_status") ||
    v.task_type !== task ||
    (v.feedback_status !== undefined && v.feedback_status !== "complete" && v.feedback_status !== "partial") ||
    !band(v.overall_band) ||
    !Array.isArray(v.criteria) ||
    v.criteria.length !== 4 ||
    !Array.isArray(v.corrections) ||
    v.corrections.length > 12
  )
    return false;
  return (
    v.criteria.every(
      (c, i) =>
        record(c) &&
        keys(c, "criterion band comment evidence descriptor_refs strengths weaknesses how_to_improve") &&
        c.criterion === names(task)[i] &&
        band(c.band) &&
        text(c.comment) &&
        [c.strengths, c.weaknesses, c.how_to_improve].every(
          (x) => x === undefined || (Array.isArray(x) && x.every(text)),
        ) &&
        strings(c.descriptor_refs) &&
        c.descriptor_refs.length > 0 &&
        c.descriptor_refs.length <= 6 &&
        c.descriptor_refs.every((r) => r.startsWith(`${task === "task1" ? "T1" : "T2"}_${codes(task)[i]}_`)) &&
        Array.isArray(c.evidence) &&
        c.evidence.length > 0 &&
        c.evidence.length <= 5 &&
        c.evidence.every(
          (e) =>
            record(e) &&
            keys(e, "quote start_char end_char rationale") &&
            text(e.quote) &&
            (e.rationale === undefined || text(e.rationale)) &&
            integer(e.start_char) &&
            integer(e.end_char) &&
            e.end_char > e.start_char &&
            e.end_char <= essay.length &&
            essay.slice(e.start_char, e.end_char) === e.quote &&
            essay.indexOf(e.quote) === e.start_char,
        ),
    ) &&
    v.corrections.every(
      (c) =>
        record(c) &&
        keys(c, "original suggestion reason category diff") &&
        text(c.original) &&
        essay.includes(c.original) &&
        text(c.suggestion) &&
        text(c.reason) &&
        ["grammar", "lexis", "cohesion", "task"].includes(String(c.category)) &&
        (c.diff === undefined ||
          c.diff === null ||
          (record(c.diff) &&
            keys(c.diff, "before after") &&
            c.diff.before === c.original &&
            c.diff.after === c.suggestion)),
    )
  );
}

export function isPublishedPanel(v: unknown, task: WritingTaskType | string, essay: string): v is PublishedPanel {
  if (task !== "task1" && task !== "task2") return false;
  if (
    !record(v) ||
    !keys(
      v,
      "run_id reused_source_run_id snapshot_id task_type contract_version policy_version processing_status publication_status source requires_teacher_approval moderator_called final_score examiner_assessments delta moderator_decision teacher_decision_summary visual_context pacing disclaimer",
    ) ||
    !text(v.run_id) ||
    !nullableId(v.reused_source_run_id) ||
    !text(v.snapshot_id) ||
    v.task_type !== task ||
    v.contract_version !== "uc07-writing-panel-v1" ||
    !text(v.policy_version) ||
    v.processing_status !== "completed" ||
    !["published_ai", "published_teacher"].includes(String(v.publication_status)) ||
    v.requires_teacher_approval !== false ||
    typeof v.moderator_called !== "boolean" ||
    !text(v.disclaimer) ||
    !record(v.final_score) ||
    !keys(v.final_score, "criteria overall_band") ||
    !band(v.final_score.overall_band) ||
    !Array.isArray(v.final_score.criteria) ||
    v.final_score.criteria.length !== 4 ||
    !v.final_score.criteria.every(
      (c) => record(c) && keys(c, "criterion band") && names(task).includes(String(c.criterion)) && band(c.band, 4),
    ) ||
    new Set(v.final_score.criteria.map((c) => c.criterion)).size !== 4 ||
    !record(v.examiner_assessments) ||
    !keys(v.examiner_assessments, "A B") ||
    !assessment(v.examiner_assessments.A, task, essay) ||
    !assessment(v.examiner_assessments.B, task, essay) ||
    !record(v.delta) ||
    !keys(v.delta, "overall criteria") ||
    !band(v.delta.overall) ||
    !record(v.delta.criteria) ||
    Object.keys(v.delta.criteria).length !== 4 ||
    !codes(task).every((c) => band((v.delta as { criteria: Record<string, unknown> }).criteria[c]))
  )
    return false;
  const teacher = v.teacher_decision_summary;
  if (v.source === "teacher") {
    if (
      v.publication_status !== "published_teacher" ||
      !record(teacher) ||
      !keys(teacher, "action reason revision") ||
      !["approve", "adjust"].includes(String(teacher.action)) ||
      !text(teacher.reason) ||
      !integer(teacher.revision) ||
      teacher.revision < 1
    )
      return false;
  } else if (
    !["mean", "moderator"].includes(String(v.source)) ||
    v.publication_status !== "published_ai" ||
    teacher !== null
  )
    return false;
  const m = v.moderator_decision;
  if (m !== null) {
    if (
      !v.moderator_called ||
      !record(m) ||
      !keys(m, "decision assessment rationale resolutions unresolved_issues") ||
      !["resolve", "refer_teacher"].includes(String(m.decision)) ||
      !text(m.rationale) ||
      !(m.assessment === null || assessment(m.assessment, task, essay)) ||
      !Array.isArray(m.resolutions) ||
      !Array.isArray(m.unresolved_issues)
    )
      return false;
    const ref = (x: unknown) =>
      record(x) &&
      keys(x, "artifact_id criterion evidence_index") &&
      text(x.artifact_id) &&
      codes(task).includes(String(x.criterion)) &&
      integer(x.evidence_index);
    if (
      !m.resolutions.every(
        (r) =>
          record(r) &&
          keys(r, "criterion action reason evidence_refs descriptor_refs outside_range_reason") &&
          [...codes(task), "overall"].includes(String(r.criterion)) &&
          ["keep_A", "keep_B", "reassess"].includes(String(r.action)) &&
          text(r.reason) &&
          Array.isArray(r.evidence_refs) &&
          r.evidence_refs.every(ref) &&
          strings(r.descriptor_refs) &&
          nullableId(r.outside_range_reason),
      ) ||
      !m.unresolved_issues.every(
        (r) =>
          record(r) &&
          keys(r, "criterion issue impact_on_score evidence_refs") &&
          [...codes(task), "overall"].includes(String(r.criterion)) &&
          text(r.issue) &&
          text(r.impact_on_score) &&
          Array.isArray(r.evidence_refs) &&
          r.evidence_refs.every(ref),
      )
    )
      return false;
    if (
      m.decision === "resolve"
        ? m.assessment === null || m.unresolved_issues.length !== 0
        : m.unresolved_issues.length === 0
    )
      return false;
  }
  if (v.source === "mean" && (v.moderator_called || m !== null)) return false;
  if (v.source === "moderator" && (!record(m) || m.decision !== "resolve")) return false;
  const visual = v.visual_context;
  if (
    visual !== null &&
    (!record(visual) ||
      !keys(visual, "context_id revision context_sha256 source confirmation_kind") ||
      !text(visual.context_id) ||
      !integer(visual.revision) ||
      visual.revision < 1 ||
      !text(visual.context_sha256) ||
      !["upload", "preset"].includes(String(visual.source)) ||
      !["user_confirmed", "group_reviewed", "server_validated"].includes(String(visual.confirmation_kind)))
  )
    return false;
  const p = v.pacing;
  return (
    p === null ||
    (record(p) &&
      keys(p, "time_spent_seconds word_count wpm") &&
      integer(p.time_spent_seconds) &&
      p.time_spent_seconds > 0 &&
      p.time_spent_seconds <= 86400 &&
      integer(p.word_count) &&
      typeof p.wpm === "number" &&
      Number.isFinite(p.wpm) &&
      p.wpm >= 0)
  );
}
