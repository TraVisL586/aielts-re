export type Credential = { session_id: string; token: string | null };
export type Topic = {
  id: string;
  title: string;
  source?: string;
  author?: string;
  license?: string;
  source_label?: string;
  source_page?: number | null;
  source_date?: string | null;
  preview?: string;
  question_count?: number;
  part_counts?: Record<string, number>;
};
export type TopicDetail = Topic & { questions: Question[] };
export type VoiceOption = { id: string; name: string; lang: string };
export type ExaminerVoice = VoiceOption & { source: "browser" | "windows" };
export type Part = 1 | 2 | 3;
export type ProviderConfiguration = {
  provider: string;
  key_configured: boolean;
  ready: boolean;
  missing: string[];
  models: Record<string, string>;
  available_models?: Record<string, string[]>;
  reachable?: boolean;
  model_listed?: Record<string, boolean>;
  note?: string;
  assessment_verified?: boolean;
  provider_error?: { code: string; detail: string } | null;
};
export type FluencyMetrics = {
  method: string;
  speaking_wpm: number;
  articulation_wpm: number;
  voiced_seconds: number;
  pause_seconds: number;
  pause_count: number;
  longest_pause_seconds: number;
  filler_count: number;
  fillers_per_minute: number;
  repeated_word_count: number;
  pauses: { start_seconds: number; end_seconds: number }[];
};
export type Question = {
  id: string;
  part: Part;
  prompt: string;
  cues: string[];
  prepare_seconds: number;
};
export type Turn = {
  id: number;
  part: 1 | 2 | 3 | null;
  question: string;
  cues?: string[];
  transcript: string;
  audio: {
    seconds: number;
    words_per_minute: number;
    gaps_over_half_second: number;
    speech_seconds?: number;
    transcript_similarity: number | null;
    fluency?: FluencyMetrics | null;
    timing_source?: "stt" | "recording_window";
  } | null;
};
export type Assessment = {
  run_id: string;
  overall: number;
  mode: "text" | "audio" | "mixed";
  criteria: {
    criterion: "FC" | "LR" | "GRA" | "PR";
    band: number | null;
    feedback: string;
    source_url: string | null;
    descriptor_ref: string | null;
    evidence: { turn_id: number; start: number; end: number; quote: string } | null;
    audio_evidence: {
      turn_id: number;
      start_seconds: number;
      end_seconds: number;
      observation: string;
    } | null;
  }[];
  turns: Turn[];
  next_step: string;
  warnings: string[];
  stages?: { name: "stt" | "prepare" | "score" | "verify"; elapsed_ms: number }[];
  model?: string;
  result_token?: string | null;
  attempt?: AttemptMetadata | null;
  panel?: {
    examiners: ExaminerReview[];
    moderator: ExaminerReview | null;
    source: "mean" | "moderator";
    overall_delta: number;
    criterion_deltas: Record<string, number | null>;
  } | null;
};
export type ExaminerReview = {
  role: "A" | "B" | "moderator";
  run_id: string;
  model: string;
  overall: number;
  criteria: Assessment["criteria"];
  next_step: string;
};
export type GradingEvent = {
  type: "progress";
  stage: "stt" | "prepare" | "score" | "verify" | "examiner" | "finalize";
  status: "running" | "completed" | "failed";
  role: "single" | "A" | "B" | "moderator";
  elapsed_ms?: number;
  overall?: number;
  attempt?: number;
};
export type GradeOptions = {
  gradingMode: "single" | "panel";
  targetBand: number | null;
  attemptStartedAt?: number;
  attemptFinishedAt?: number;
  studyActivityId?: string;
  onProgress: (event: GradingEvent) => void;
};
export type SpeakingState = {
  id: string;
  topic_id?: string;
  part: 1 | 2 | 3;
  revision: number;
  retain_audio?: boolean;
  audio_required?: boolean;
  topic_available?: boolean;
  status: "active" | "ready" | "scored";
  question: Question | null;
  question_since: number;
  turns: Turn[];
  hint: string | null;
  result: Assessment | null;
};

export type AttemptMetadata = {
  topic_id: string | null;
  topic_title: string;
  mode: "mock" | "practice" | "recording" | "room";
  part: Part | null;
  started_at: number;
  finished_at: number;
  graded_at: number;
  duration_seconds: number;
  target_band: number | null;
  grading_mode: "single" | "panel";
};
export type HistoryEntry = Omit<AttemptMetadata, "graded_at" | "grading_mode"> & {
  run_id: string;
  overall: number | null;
  graded_at: number | null;
  grading_mode: AttemptMetadata["grading_mode"] | null;
};
export type TopicHistorySummary = {
  topic_id: string | null;
  mode: AttemptMetadata["mode"];
  part: Part | null;
  attempts: number;
  best_band: number;
  latest_band: number;
  latest_at: number;
  latest_duration: number;
};
export type HistoryPage = {
  entries: HistoryEntry[];
  total: number;
  mock_total?: number;
  summaries: TopicHistorySummary[];
};
export type HistoryFilter = {
  topic_id?: string;
  mode?: AttemptMetadata["mode"];
  part?: Part;
  offset?: number;
  limit?: number;
};
export type HistoricalResult = Assessment & { attempt: AttemptMetadata };
