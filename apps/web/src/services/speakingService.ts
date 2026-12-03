import { ApiError, buildUrl, http } from "./http";
import type {
  Assessment,
  Credential,
  GradeOptions,
  GradingEvent,
  HistoryFilter,
  HistoryPage,
  Part,
  ProviderConfiguration,
  Question,
  SpeakingState,
  Topic,
  TopicDetail,
  VoiceOption,
} from "../types/speaking";

export type * from "../types/speaking";
export type Trial = { limit: number; used: number; remaining: number };
const PREFIX = "/api/v1/speaking";

export function speakingLiveUrl() {
  const url = new URL(buildUrl(import.meta.env.VITE_API_BASE_URL ?? "", `${PREFIX}/live`), window.location.href);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString();
}

function submission(audio: Blob, consent: boolean) {
  const form = new FormData();
  form.set("consent", String(consent));
  form.set("audio", audio, "candidate.wav");
  return form;
}

function auth(credential?: Credential): Record<string, string> {
  return credential?.token ? { Authorization: `Bearer ${credential.token}` } : {};
}

type GradeFrame =
  GradingEvent | { type: "result"; result: Assessment } | { type: "error"; code: string; detail: string };

async function grade(
  path: string,
  body: FormData | Record<string, unknown>,
  options: GradeOptions,
): Promise<Assessment> {
  const fields = { grading_mode: options.gradingMode, target_band: options.targetBand };
  if (body instanceof FormData) {
    if (options.targetBand !== null) body.set("target_band", String(options.targetBand));
    body.set("grading_mode", options.gradingMode);
    if (options.attemptStartedAt !== undefined) body.set("attempt_started_at", String(options.attemptStartedAt));
    if (options.attemptFinishedAt !== undefined) body.set("attempt_finished_at", String(options.attemptFinishedAt));
    if (options.studyActivityId) body.set("study_activity_id", options.studyActivityId);
  } else Object.assign(body, fields);

  const response = await http.post<Response>(`${PREFIX}/${path}`, body, {
    headers: { Accept: "application/x-ndjson" },
    responseType: "response",
  });
  if (!response.headers.get("content-type")?.includes("application/x-ndjson"))
    return response.json() as Promise<Assessment>;
  const reader = response.body?.getReader();
  if (!reader) throw new ApiError(502, "EMPTY_RESULT", "Chưa nhận được kết quả chấm.", true);
  const decoder = new TextDecoder();
  let buffer = "";
  let result: Assessment | undefined;
  function consume(line: string) {
    if (!line.trim()) return;
    const event = JSON.parse(line) as GradeFrame;
    if (event.type === "progress") options.onProgress(event);
    if (event.type === "result") result = event.result;
    if (event.type === "error") throw new ApiError(422, event.code, event.detail, false);
  }
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      lines.forEach(consume);
      if (done) {
        consume(buffer);
        break;
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  if (!result) throw new ApiError(502, "INCOMPLETE_RESULT", "Kết nối chấm bị gián đoạn. Hãy thử lại.", true);
  return result;
}

export const speakingApi = {
  topics: (signal?: AbortSignal) => http.get<Topic[]>(`${PREFIX}/topics`, { signal }),
  topicDetail: (id: string, signal?: AbortSignal) =>
    http.get<TopicDetail>(`${PREFIX}/topics/${encodeURIComponent(id)}`, { signal }),
  voices: () => http.get<VoiceOption[]>(`${PREFIX}/voices`),
  voiceSample: async (voiceId?: string, signal?: AbortSignal) => {
    const response = await http.post<Response>(`${PREFIX}/voice-sample`, voiceId ? { voice_id: voiceId } : {}, {
      signal,
      silentUnauthorized: true,
      responseType: "response",
    });
    return response.blob();
  },
  configuration: () => http.get<ProviderConfiguration>(`${PREFIX}/configuration`),
  checkConnection: () => http.post<ProviderConfiguration>(`${PREFIX}/configuration/check`, {}),
  trial: (signal?: AbortSignal) =>
    http
      .get<{ features: { speaking: Trial } }>("/api/v1/guest/trial", { signal })
      .then((data) => data.features.speaking),
  practiceQuestion: (topic: string, part: Part, exclude: string[]) => {
    const params = new URLSearchParams({ topic_id: topic, part: String(part) });
    exclude.forEach((id) => params.append("exclude", id));
    return http.get<Question>(`${PREFIX}/practice-question?${params}`);
  },
  currentMock: (signal?: AbortSignal) =>
    http.get<SpeakingState | null>(`${PREFIX}/mock/current`, {
      signal,
      silentUnauthorized: true,
    }),
  startMock: (retain_audio: boolean, replace_session_id?: string, audio_required = true) =>
    http.post<{ state: SpeakingState; token: null }>(`${PREFIX}/mock/start`, {
      retain_audio,
      replace_session_id,
      audio_required,
      prepare_after_prompt: true,
    }),
  prepareMock: (state: SpeakingState) =>
    http.post<SpeakingState>(`${PREFIX}/mock/prepare`, { session_id: state.id, revision: state.revision }),
  resume: (session_id: string) => http.post<SpeakingState>(`${PREFIX}/resume`, { session_id }),
  discard: (session_id: string) => http.post<void>(`${PREFIX}/discard`, { session_id }),
  discardResult: (run_id: string, result_token: string) =>
    http.post<void>(`${PREFIX}/results/discard`, { run_id, result_token }),
  history: (filter: HistoryFilter = {}, signal?: AbortSignal, options?: { silentUnauthorized?: boolean }) =>
    http.get<HistoryPage>(`${PREFIX}/history`, {
      query: filter,
      signal,
      silentUnauthorized: options?.silentUnauthorized,
    }),
  historyResult: (runId: string) => http.get<Assessment>(`${PREFIX}/history/${encodeURIComponent(runId)}`),
  reportClasses: (signal: AbortSignal) =>
    http.get<{ classes: string[]; review_available: boolean; class_required?: boolean }>(
      `${PREFIX}/reporting/classes`,
      {
        signal,
      },
    ),
  publishReport: (run_id: string, class_id: string | null, request_review: boolean) =>
    http.post<{ submission_id: string }>(`${PREFIX}/reporting/publish`, { run_id, class_id, request_review }),
  questionAudio: async (questionId: string, signal: AbortSignal, credential?: Credential, voiceId?: string) => {
    const response = await http.post<Response>(
      `${PREFIX}/question-audio`,
      {
        question_id: questionId,
        session_id: credential?.session_id,
        voice_id: voiceId,
      },
      { signal, silentUnauthorized: !credential, headers: auth(credential), responseType: "response" },
    );
    return response.blob();
  },
  respond: (state: SpeakingState, answer: Blob | string, consent: boolean, timeLimit = false) => {
    const form = typeof answer === "string" ? new FormData() : submission(answer, consent);
    if (typeof answer === "string") {
      form.set("transcript", answer);
      form.set("consent", String(consent));
    }
    form.set("session_id", state.id);
    form.set("revision", String(state.revision));
    if (timeLimit) form.set("time_limit", "true");
    return http.post<SpeakingState>(`${PREFIX}/respond`, form);
  },
  evaluate: (session_id: string, consent: boolean, options: GradeOptions) =>
    grade("evaluate", { session_id, consent }, options),
  assessPractice: (questionId: string, audio: Blob, consent: boolean, options: GradeOptions) => {
    const body = submission(audio, consent);
    body.set("practice_question_id", questionId);
    return grade("assess", body, options);
  },
  assessPracticePart: (items: { questionId: string; audio: Blob }[], consent: boolean, options: GradeOptions) => {
    if (items.length === 1) {
      const body = submission(items[0].audio, consent);
      body.set("practice_question_id", items[0].questionId);
      return grade("assess", body, options);
    }
    const body = new FormData();
    body.set("consent", String(consent));
    items.forEach((item, index) => {
      body.append("practice_question_ids", item.questionId);
      body.append("audios", item.audio, `turn-${index + 1}.wav`);
    });
    return grade("assess-part", body, options);
  },
  assessRoom: (
    audio: Blob,
    consent: boolean,
    details: { question: string; part: Part; topicId?: string },
    options: GradeOptions,
  ) => {
    const body = submission(audio, consent);
    body.set("room_mode", "true");
    body.set("room_part", String(details.part));
    if (details.topicId) body.set("room_topic_id", details.topicId);
    if (details.question.trim()) body.set("question", details.question.trim().slice(0, 1000));
    return grade("assess", body, options);
  },
};
