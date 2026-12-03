export type WritingTaskType = "task1" | "task2";

export type WritingRequest = {
  study_activity_id?: string;
  task_type: WritingTaskType;
  prompt: string;
  essay: string;
  time_spent_seconds?: number;
  context_id?: string;
  context_revision?: number;
};

export type Task1DataPoint = {
  category: string;
  value: number | null;
  precision: "exact" | "approximate" | "unknown";
};

export type Task1Series = {
  label: string;
  values: Task1DataPoint[];
};

export type Task1ChartPanel = {
  kind: "chart";
  chart_type: "bar" | "line" | "pie" | "table" | "other";
  title?: string | null;
  unit?: string | null;
  series: Task1Series[];
};

export type Task1ProcessStep = {
  id: string;
  label: string;
  next_steps: string[];
  details: string[];
};

export type Task1ProcessPanel = {
  kind: "process";
  title?: string | null;
  steps: Task1ProcessStep[];
};

export type Task1MapFeature = { name: string; position: string };
export type Task1MapSnapshot = { time_label: string; features: Task1MapFeature[] };

export type Task1MapPanel = {
  kind: "map";
  title?: string | null;
  orientation?: string | null;
  snapshots: Task1MapSnapshot[];
};

export type Task1VisualPanel = Task1ChartPanel | Task1ProcessPanel | Task1MapPanel;

export type Task1VisualData = {
  panels: Task1VisualPanel[];
  uncertainties: string[];
};

export type Task1ContextReference = {
  context_id: string;
  revision: number;
  context_sha256: string;
  source: "upload" | "preset";
  confirmation_kind: "user_confirmed" | "group_reviewed" | "server_validated";
};

export type Task1ContextResponse = {
  context_id: string;
  revision: number;
  schema_version: "task1-context-v1";
  source: "upload" | "preset";
  preset_id: string | null;
  status: "needs_review" | "confirmed";
  prompt: string;
  image_sha256: string;
  prompt_sha256: string;
  context_sha256: string;
  extractor_model: string;
  extractor_prompt_version: string;
  data: Task1VisualData;
  validation_issues: string[];
  confirmation_kind: "user_confirmed" | "group_reviewed" | "server_validated" | null;
  confirmed_at: string | null;
  created_at: string;
  expires_at: string | null;
};

export type Task1PresetSummary = {
  preset_id: string;
  context_id: string;
  revision: number;
  prompt: string;
};

export type CriterionName =
  | "Task Achievement"
  | "Task Response"
  | "Coherence and Cohesion"
  | "Lexical Resource"
  | "Grammatical Range and Accuracy";

export type AssessmentEvidence = {
  rationale?: string;
  quote: string;
  start_char: number;
  end_char: number;
};

export type WritingCriterion = {
  strengths?: string[];
  weaknesses?: string[];
  how_to_improve?: string[];
  criterion: CriterionName;
  band: number;
  comment: string;
  evidence: AssessmentEvidence[];
  descriptor_refs: string[];
};

export type WritingCorrection = {
  diff?: { before: string; after: string } | null;
  original: string;
  suggestion: string;
  reason: string;
  category: "grammar" | "lexis" | "cohesion" | "task";
};

export type AgentTraceStep = {
  name: string;
  status: string;
  duration_ms: number;
};

export type AgentTrace = {
  step_budget: { used: number; limit: number };
  tools_called: string[];
  steps: AgentTraceStep[];
  duration_ms?: number;
  model_calls?: number;
  input_tokens?: number;
  output_tokens?: number;
  usage_available?: boolean;
  estimated_cost_usd?: number | null;
};

export type LexicalIssue = {
  type: "spelling" | "word_form" | "collocation" | "word_choice" | "register" | "imprecise" | "repetition" | "cliche";
  original: string;
  target: string;
  sentence: string;
  severity: "minor" | "impedes";
  note: string;
  level: "basic" | "general" | "academic";
  source: "code" | "model";
  start_char: number;
  end_char: number;
};

export type WritingAssessment = {
  lexical_feedback_status?: "pending" | "complete" | "unavailable";
  pacing?: { time_spent_seconds: number; word_count: number; wpm: number } | null;
  status: "success";
  run_id: string;
  task_type: WritingTaskType;
  word_count: number;
  overall_band: number;
  criteria: WritingCriterion[];
  corrections: WritingCorrection[];
  /** "partial": điểm đã kiểm định nhưng một số gợi ý sửa sai đã bị bỏ (cứu điểm B2). */
  feedback_status?: "complete" | "partial";
  /** UC07 chấm đơn: model chính lỗi nên giám khảo A dùng model dự phòng. */
  model_fallback?: boolean;
  lexical_issues?: LexicalIssue[];
  flags: string[];
  disclaimer: string;
  policy_version: string;
  trace: AgentTrace;
  visual_context?: Task1ContextReference | null;
};

const COMMON_CRITERIA: CriterionName[] = [
  "Coherence and Cohesion",
  "Lexical Resource",
  "Grammatical Range and Accuracy",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isBand(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 9 &&
    value * 2 === Math.round(value * 2)
  );
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 4000;
}

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return isNonNegativeNumber(value) && Number.isInteger(value);
}

function isEvidence(value: unknown): value is AssessmentEvidence {
  return (
    isRecord(value) &&
    (value.rationale === undefined || typeof value.rationale === "string") &&
    isText(value.quote) &&
    typeof value.start_char === "number" &&
    Number.isInteger(value.start_char) &&
    value.start_char >= 0 &&
    typeof value.end_char === "number" &&
    Number.isInteger(value.end_char) &&
    value.end_char > value.start_char
  );
}

function isCriterion(value: unknown): value is WritingCriterion {
  return (
    isRecord(value) &&
    [value.strengths, value.weaknesses, value.how_to_improve].every(
      (items) => items === undefined || (Array.isArray(items) && items.every((item) => typeof item === "string")),
    ) &&
    typeof value.criterion === "string" &&
    isBand(value.band) &&
    isText(value.comment) &&
    Array.isArray(value.evidence) &&
    value.evidence.length >= 1 &&
    value.evidence.length <= 5 &&
    value.evidence.every(isEvidence) &&
    Array.isArray(value.descriptor_refs) &&
    value.descriptor_refs.length >= 1 &&
    value.descriptor_refs.length <= 6 &&
    value.descriptor_refs.every(isText)
  );
}

function isCorrection(value: unknown): value is WritingCorrection {
  return (
    isRecord(value) &&
    (value.diff === undefined ||
      value.diff === null ||
      (isRecord(value.diff) &&
        Object.keys(value.diff).length === 2 &&
        value.diff.before === value.original &&
        value.diff.after === value.suggestion)) &&
    isText(value.original) &&
    isText(value.suggestion) &&
    isText(value.reason) &&
    (value.category === "grammar" ||
      value.category === "lexis" ||
      value.category === "cohesion" ||
      value.category === "task")
  );
}

function isAgentTraceStep(value: unknown): value is AgentTraceStep {
  return (
    isRecord(value) &&
    typeof value.name === "string" &&
    typeof value.status === "string" &&
    isNonNegativeNumber(value.duration_ms)
  );
}

function isAgentTrace(value: unknown): value is AgentTrace {
  if (!isRecord(value) || !isRecord(value.step_budget)) return false;

  return (
    isNonNegativeInteger(value.step_budget.used) &&
    isNonNegativeInteger(value.step_budget.limit) &&
    value.step_budget.limit > 0 &&
    value.step_budget.used <= value.step_budget.limit &&
    Array.isArray(value.tools_called) &&
    value.tools_called.every((tool) => typeof tool === "string") &&
    Array.isArray(value.steps) &&
    value.steps.every(isAgentTraceStep) &&
    (value.duration_ms === undefined || isNonNegativeNumber(value.duration_ms)) &&
    (value.model_calls === undefined || isNonNegativeInteger(value.model_calls)) &&
    (value.input_tokens === undefined || isNonNegativeInteger(value.input_tokens)) &&
    (value.output_tokens === undefined || isNonNegativeInteger(value.output_tokens)) &&
    (value.usage_available === undefined || typeof value.usage_available === "boolean") &&
    (value.estimated_cost_usd === undefined ||
      value.estimated_cost_usd === null ||
      isNonNegativeNumber(value.estimated_cost_usd))
  );
}

function isTask1ContextReference(value: unknown): value is Task1ContextReference {
  return (
    isRecord(value) &&
    typeof value.context_id === "string" &&
    value.context_id.length > 0 &&
    isNonNegativeInteger(value.revision) &&
    value.revision >= 1 &&
    typeof value.context_sha256 === "string" &&
    value.context_sha256.length > 0 &&
    (value.source === "upload" || value.source === "preset") &&
    (value.confirmation_kind === "user_confirmed" ||
      value.confirmation_kind === "group_reviewed" ||
      value.confirmation_kind === "server_validated")
  );
}

export function isWritingAssessment(
  value: unknown,
  expectedTaskType: WritingTaskType,
  submittedEssay: string,
): value is WritingAssessment {
  if (!isRecord(value)) return false;

  const taskCriterion = expectedTaskType === "task1" ? "Task Achievement" : "Task Response";
  const requiredCriteria = [taskCriterion, ...COMMON_CRITERIA];
  const criterionCodes = [expectedTaskType === "task1" ? "TA" : "TR", "CC", "LR", "GRA"];
  const taskPrefix = expectedTaskType === "task1" ? "T1_" : "T2_";

  return (
    value.status === "success" &&
    typeof value.run_id === "string" &&
    value.run_id.trim().length > 0 &&
    value.task_type === expectedTaskType &&
    typeof value.word_count === "number" &&
    Number.isInteger(value.word_count) &&
    value.word_count >= 0 &&
    isBand(value.overall_band) &&
    Array.isArray(value.criteria) &&
    value.criteria.length === requiredCriteria.length &&
    value.criteria.every(isCriterion) &&
    value.criteria.every(
      (item, index) =>
        item.criterion === requiredCriteria[index] &&
        item.descriptor_refs.every((reference) => reference.startsWith(taskPrefix + criterionCodes[index] + "_")) &&
        item.evidence.every(
          (evidence) =>
            evidence.end_char <= submittedEssay.length &&
            submittedEssay.slice(evidence.start_char, evidence.end_char) === evidence.quote &&
            submittedEssay.indexOf(evidence.quote) === evidence.start_char,
        ),
    ) &&
    new Set(value.criteria.map((item) => item.criterion)).size === requiredCriteria.length &&
    Array.isArray(value.corrections) &&
    value.corrections.length <= 12 &&
    value.corrections.every(isCorrection) &&
    value.corrections.every((correction) => submittedEssay.includes(correction.original)) &&
    (value.feedback_status === undefined ||
      value.feedback_status === "complete" ||
      value.feedback_status === "partial") &&
    (value.model_fallback === undefined || typeof value.model_fallback === "boolean") &&
    (value.lexical_issues === undefined || Array.isArray(value.lexical_issues)) &&
    Array.isArray(value.flags) &&
    value.flags.every((flag) => typeof flag === "string") &&
    typeof value.disclaimer === "string" &&
    value.disclaimer.trim().length > 0 &&
    typeof value.policy_version === "string" &&
    value.policy_version.trim().length > 0 &&
    isAgentTrace(value.trace) &&
    (value.pacing === undefined ||
      value.pacing === null ||
      (isRecord(value.pacing) &&
        isNonNegativeInteger(value.pacing.time_spent_seconds) &&
        value.pacing.time_spent_seconds > 0 &&
        value.pacing.time_spent_seconds <= 86400 &&
        isNonNegativeInteger(value.pacing.word_count) &&
        isNonNegativeNumber(value.pacing.wpm))) &&
    (value.visual_context === undefined ||
      value.visual_context === null ||
      isTask1ContextReference(value.visual_context))
  );
}
