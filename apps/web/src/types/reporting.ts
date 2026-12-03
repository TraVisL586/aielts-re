import type { WritingCorrection } from "./writing";

export type PortalRole = "learner" | "teacher";
export type PortalIdentity = { actor_id: string; role: PortalRole; display_name: string };
export type Skill = "writing" | "speaking" | "reading" | "listening";

export type LearnerSubmission = {
  submission_id: string;
  skill: Skill;
  task_type: string;
  task_label: string;
  title: string | null;
  submitted_at: string;
  processing_status: string;
  overall_band: number | null;
  score_source: ScoreSource | null;
};

export type LearnerSubmissionPage = { items: LearnerSubmission[]; next_cursor: number | null };

export type WritingCriterionAnalysis = {
  source: string;
  comment: string;
  evidence: string[];
  strengths: string[];
  weaknesses: string[];
  how_to_improve: string[];
};

export type LearnerSubmissionDetail = {
  skill: Skill;
  task_type: string;
  submitted_at: string;
  status: string;
  overall_band?: number;
  score_source?: ScoreSource;
  under_review?: boolean;
  not_assessed?: string[];
  content: {
    writing_input?: { prompt?: string; essay?: string };
    transcript?: string;
    prompt?: string;
    answer?: string;
  } | null;
  criteria: Record<string, number> | null;
  comments: Record<string, string> | null;
  analysis?: Record<string, WritingCriterionAnalysis[]> | null;
  word_count?: number | null;
  flags?: string[] | null;
  corrections?: WritingCorrection[] | null;
  feedback_status?: "complete" | "partial" | null;
  model_fallback?: boolean | null;
  selected_revision: number | null;
  score_history: { revision: number; overall_band: number; score_source: ScoreSource; published_at: string }[];
};
export type ScoreSource = "ai_estimate" | "teacher_approved";
export type ReviewStatus =
  "pending_review" | "resume_pending" | "published_teacher" | "awaiting_reassessment" | "kept_ai";
export type PanelRereviewStatus = "not_requested" | "pending_review" | "adjusted" | "kept_ai";
export type Action = "approve" | "edit" | "reject";

export type Page<T> = { items: T[]; next_cursor: string | null };
export type QueueItem = {
  review_id: string;
  assessment_id: string;
  learner_id: string;
  submission_id: string;
  skill: Skill;
  status: ReviewStatus;
  revision: number;
  reasons_json: string;
  task_type?: string;
  assessed_at?: string;
  queue_band?: number | null;
};
export type Evidence = { quote: string; start_char: number; end_char: number };
export type PanelReview = {
  examiners: Record<"A" | "B", { overall_band: number; criteria: Record<string, number> }>;
  reason_codes: string[];
  candidate_available: boolean;
};
export type Review = QueueItem & {
  task_type: string;
  policy_version: string;
  overall_band: number | null;
  criteria_json: string;
  not_assessed: string[];
  direct_writing_review?: boolean;
  panel_review_required?: boolean;
  panel_review?: PanelReview | null;
  moderator_reason?: string | null;
  learner_rereview?: boolean;
  learner_reason?: string | null;
  source_snapshot: {
    writing_input?: { prompt?: string; essay?: string };
    transcript?: string;
    result?: { criteria: { criterion: string; comment: string; evidence: Evidence[] }[] };
  } | null;
  decision: {
    decision_id: string;
    action: Action;
    reason: string;
    replacement_json: string | null;
    created_at: string;
  } | null;
  publication: {
    assessment_id: string;
    decision_id: string | null;
    effective_score: number;
    score_source: ScoreSource;
  } | null;
};
export type DecisionBody = {
  review_id: string;
  assessment_id: string;
  expected_revision: number;
  action: Action;
  reason: string;
  replacement_criteria?: Record<string, number>;
};
export type DecisionReceipt = { decision_id: string; review_id: string; revision: number; status: "resume_pending" };
export type AuditEntry = {
  audit_id: string;
  actor_id: string;
  action: string;
  target_type: string;
  target_id: string;
  at: string;
  old_value_json: string | null;
  new_value_json: string | null;
  learner_id?: string | null;
  submission_id?: string | null;
  decision_reason?: string | null;
};
export type PublishedScore = {
  submission_id: string;
  assessment_id: string;
  overall_band: number;
  submitted_at: string;
  score_source: ScoreSource;
  source_uc?: string;
  task_type?: string | null;
};
export type ReportEvidence = {
  ref: string;
  submission_id: string;
  assessment_id: string;
  score_source: ScoreSource;
  skill: Skill;
  criterion: string;
  band: number;
  task_type?: string | null;
  review_id?: string | null;
};
export type ReportPlanSuggestion = {
  submission_id: string;
  assessment_id: string;
  decision_id: string | null;
  criterion: string;
  report_week: string;
  exercise?: "practice" | "self_review";
};

export type ChatPlanSuggestion = {
  source: "chat";
  skill: "writing" | "speaking";
  target_week: string;
  exercise: "practice" | "self_review";
  evidence?: Omit<ReportPlanSuggestion, "exercise" | "report_week"> | null;
  signature: string;
};

export type NextWeekRecommendation = {
  evidence_ref: string | null;
  exercise: string;
  minutes?: number | null;
  reason?: string | null;
  activity_id?: string | null;
  activity_date?: string | null;
  open_vocabulary?: boolean;
  plan_suggestion?: ReportPlanSuggestion | ChatPlanSuggestion | null;
};
export type ProgressSources = Record<"activity" | "plan", "connected" | "not_connected" | "unavailable">;
export type WeeklyReport = {
  learner_id: string;
  timezone: string;
  start_at: string;
  end_at: string;
  as_of: string;
  disclaimer: string;
  empty: boolean;
  submission_count: number;
  activity_count: number | null;
  progress_sources?: ProgressSources | null;
  processing_status_counts: Record<string, number>;
  scored_count: Record<Skill, number>;
  mean_band: Record<Skill, number | null>;
  prior_scored_count?: Record<Skill, number>;
  delta: Record<Skill, number | null>;
  trend: Record<Skill, PublishedScore[]>;
  plan_completion: {
    due: number | null;
    completed: number | null;
    completion_ratio: number | null;
    reason?: string | null;
  };
  weaknesses: { observation: string; evidence: ReportEvidence; supporting_evidence?: ReportEvidence[] }[];
  next_week_recommendations: NextWeekRecommendation[];
  insights: { status: "verified" | "fallback" | "insufficient_evidence" } | null;
};
export type TeacherWeeklyReport = Omit<WeeklyReport, "learner_id" | "trend" | "insights"> & {
  learner_count: number;
  progress_sources: ProgressSources;
  trend: Record<Skill, { date: string; mean_band: number; scored_count: number }[]>;
  score_source_counts: Record<Skill, Record<ScoreSource, number>>;
};
