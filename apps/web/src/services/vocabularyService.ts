import { ApiError, http } from "./http";

export type Sense = {
  license?: string;
  attribution?: { url: string; license: string };
  sense_id: string;
  entry_id: string;
  word: string;
  pos: string;
  topic: string;
  definition_en: string;
  definition_vi: string;
  example: string;
  target: string;
  collocations: string[];
  family: string[];
  synonyms: string[];
  antonyms: string[];
  cefr: string | null;
  ipa_uk: string | null;
  ipa_us: string | null;
  source: string;
  forms: string[];
  suggested?: boolean;
};

export type Card = {
  card_id: string;
  sense_id: string;
  sense: Sense;
  due_date: string;
  paused: number;
  note: string;
  status: string;
  version: number;
  source_context: string;
  fail_count?: number;
  is_leech?: boolean;
  issue_type?: string;
  repetition?: number;
};

export type Stats = {
  active_session_id?: string | null;
  total: number;
  due: number;
  overdue: number;
  paused: number;
  leeches?: number;
  total_reviews: number;
  retention: number | null;
  by_mode?: Record<string, { reviews: number; remembered: number }>;
  self_assessed?: number;
  streak_days?: number | null;
};

export type Feedback = {
  label: string;
  grade: number;
  message: string;
  expected: string;
  word: string;
  definition_vi: string;
  example: string;
  target: string;
  due_date: string;
  event_id: string;
  automatic: boolean;
  sense_id?: string;
  mode?: string;
  fail_count?: number;
  is_leech?: boolean;
  pos?: string;
  collocations?: string[];
  family?: string[];
  forms?: string[];
};

export type Session = {
  session_id: string;
  status: string;
  cursor: number;
  total: number;
  mode: string;
  results: Feedback[];
  skipped?: number;
  challenge: {
    challenge_id: string;
    prompt: string;
    mode: string;
    topic: string;
    hinted: boolean;
    revealed: boolean;
    hint?: string;
    solution?: string;
    speech_text?: string;
    cue?: string;
    clarifications?: number;
    context_source?: "learner_writing" | "curated_example";
    is_leech?: boolean;
  } | null;
};

export type DictionaryEntry = {
  pos: string;
  definition_en: string;
  example: string;
};

export type DictionaryLookup = {
  word: string;
  corrected_from: string;
  lemma_suggestion?: string;
  entries: DictionaryEntry[];
  ipa: string | null;
  audio_uk: string | null;
  audio_us: string | null;
  source: { url: string; license: string } | null;
};

export type DictionaryDraft = {
  draft: {
    word: string;
    pos: string;
    definition_en: string;
    definition_vi: string;
    example: string;
    collocation: string;
    topic: string;
  };
  incomplete?: boolean;
  corrected_from?: string;
  dictionary?: { url: string; license: string };
};

export type CoachProposal = {
  sense_id: string;
  word: string;
  definition_vi: string;
  topic: string;
  reason: string;
  reviewed: boolean;
  already_saved?: boolean;
};

export type CoachRun = {
  approval_id?: string;
  run_id: string;
  status: string;
  proposals?: CoachProposal[];
  message?: string;
  summary?: string;
  saved?: { sense_id: string; due_date: string }[];
  errors?: string[];
};

export type Privacy = {
  retention_days: number;
  scope: string;
  location: string;
  trace: string;
};

export type InstantResult = {
  label: string;
  message: string;
  expected: string;
  applies_on_save: boolean;
  outcome: string | null;
  projected_due: string;
};

export interface VocabRequestOptions {
  signal?: AbortSignal;
  silentUnauthorized?: boolean;
}

export class VocabularyError extends Error {
  constructor(
    message: string,
    public code: string,
    public status = 0,
    public retryable = false,
  ) {
    super(message);
    this.name = "VocabularyError";
  }
}

export const isDemoDataEnabled = (): boolean => import.meta.env.VITE_DEMO_DATA === "true";

function timeoutFor(path: string): number {
  if (path === "/draft") return 60_000;
  if (path.startsWith("/coach")) return 90_000;
  if (path.endsWith("/answer")) return 45_000;
  return 10_000;
}

function mapApiError(error: ApiError): VocabularyError {
  if (error.status === 0) {
    return new VocabularyError(
      "Chưa kết nối được kho từ. Dữ liệu chưa được xác nhận; hãy thử lại.",
      "CONNECTION_ERROR",
      0,
      true,
    );
  }
  if (error.status === 401) {
    return new VocabularyError(error.message || "Hãy đăng nhập bằng tài khoản học viên.", "AUTH_REQUIRED", 401, false);
  }
  const lowerCode = error.code.toLowerCase();
  const lowerMsg = error.message.toLowerCase();
  if (error.status === 409 && (lowerCode.includes("erasure") || lowerMsg.includes("xóa lịch sử"))) {
    return new VocabularyError(
      error.message || "Đang xử lý yêu cầu xóa lịch sử học tập.",
      "PENDING_ERASURE",
      409,
      false,
    );
  }
  const code = error.code.startsWith("HTTP_") ? "INVALID_REQUEST" : error.code;
  return new VocabularyError(
    error.message || "Thông tin gửi chưa hợp lệ. Hãy kiểm tra lại.",
    code,
    error.status,
    error.retryable,
  );
}

export async function vocabApi<T>(path: string, body?: unknown, options: VocabRequestOptions = {}): Promise<T> {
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

  const endpoint = `/api/v1/vocabulary${path}`;
  try {
    return body === undefined
      ? await http.get<T>(endpoint, { signal: controller.signal, silentUnauthorized: options.silentUnauthorized })
      : await http.post<T>(endpoint, body, {
          signal: controller.signal,
          silentUnauthorized: options.silentUnauthorized,
        });
  } catch (error) {
    if (error instanceof VocabularyError) throw error;
    if (error instanceof ApiError) throw mapApiError(error);
    if (external?.aborted && !timedOut) throw error;
    throw new VocabularyError(
      "Chưa kết nối được kho từ. Dữ liệu chưa được xác nhận; hãy thử lại.",
      "CONNECTION_ERROR",
      0,
      true,
    );
  } finally {
    window.clearTimeout(timer);
    external?.removeEventListener("abort", onExternalAbort);
  }
}

export function lookupDictionary(word: string, signal?: AbortSignal): Promise<DictionaryLookup> {
  return vocabApi<DictionaryLookup>(`/dictionary?q=${encodeURIComponent(word)}`, undefined, {
    signal,
    silentUnauthorized: true,
  });
}
