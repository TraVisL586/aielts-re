import mockAssets from "./mockAssets.json";
import type { PanelAssessment, PanelCreated, PanelRunView, PublishedPanel } from "../types/panel";
import type {
  AuditEntry,
  DecisionBody,
  DecisionReceipt,
  LearnerSubmission,
  LearnerSubmissionDetail,
  LearnerSubmissionPage,
  Page,
  PortalIdentity,
  QueueItem,
  Review,
  WeeklyReport,
} from "../types/reporting";
import type {
  Assessment as SpeakingAssessment,
  HistoryEntry,
  HistoryPage,
  Part,
  ProviderConfiguration,
  Question,
  SpeakingState,
  Topic,
  TopicDetail,
  Turn,
} from "../types/speaking";
import type {
  CriterionName,
  Task1ContextResponse,
  Task1PresetSummary,
  Task1VisualData,
  WritingAssessment,
  WritingCorrection,
  WritingCriterion,
  WritingRequest,
  WritingTaskType,
} from "../types/writing";
import type { RunCreated, RunSnapshot } from "../types/writingRun";
import type {
  Activity,
  LearningLesson,
  Memory,
  Plan,
  StudyGoal,
  StudySnapshot,
  StudySource,
  StudySuggestion,
} from "./studyService";
import type {
  Card,
  CoachRun,
  DictionaryDraft,
  DictionaryLookup,
  Feedback as VocabFeedback,
  InstantResult,
  Privacy,
  Sense,
  Session as VocabSession,
  Stats as VocabStats,
} from "./vocabularyService";

const DISCLAIMER = "Điểm ước lượng do AI chấm, chỉ dùng để luyện tập, không thay thế điểm thi chính thức.";
const STORAGE_KEY = "aielts.mock_api_state.v1";

type MockWritingRunRecord = {
  run_id: string;
  request: WritingRequest;
  assessment: WritingAssessment;
  panel?: PublishedPanel;
  rereviewStatus: "not_requested" | "pending_review" | "adjusted" | "kept_ai";
};

type MockSpeakingTopic = {
  id: string;
  title: string;
  topic: string;
  source: string;
  source_label: string;
  author: string;
  license: string;
  p1: string[];
  p2: string;
  cues: string[];
  p3: string[];
};

type MockPresetAsset = {
  preset_id: string;
  prompt: string;
  prompt_sha256: string;
  image_sha256: string;
  data: Task1VisualData;
};

type MockState = {
  identity: PortalIdentity | null;
  guestTrial: { writing: number; speaking: number };
  writingRuns: Record<string, MockWritingRunRecord>;
  task1Contexts: Record<string, Task1ContextResponse>;
  speakingMock: SpeakingState | null;
  speakingHistory: { entry: HistoryEntry; assessment: SpeakingAssessment }[];
  studySnapshot: StudySnapshot;
  studyLessons: Record<string, LearningLesson>;
  vocabCards: Card[];
  vocabSenses: Sense[];
  vocabSessions: Record<string, VocabSession>;
  vocabCoachRuns: Record<string, CoachRun>;
  vocabPendingCoachRunId: string | null;
  submissions: LearnerSubmission[];
  submissionDetails: Record<string, LearnerSubmissionDetail>;
  reviews: Record<string, Review>;
  auditLogs: AuditEntry[];
  panelSubmissionMap: Record<string, string>;
};

const presetsData = mockAssets.task1Presets as MockPresetAsset[];
const speakingTopicsData = mockAssets.speakingTopics as MockSpeakingTopic[];

function isoNow(offsetDays = 0): string {
  const date = new Date(Date.now() + offsetDays * 86_400_000);
  return date.toISOString();
}

function dateOnly(offsetDays = 0): string {
  return isoNow(offsetDays).slice(0, 10);
}

function weekMondayIso(baseDate = new Date()): string {
  const copy = new Date(baseDate);
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy.toISOString().slice(0, 10);
}

function silentWavBlob(): Blob {
  const sampleRate = 16000;
  const numSamples = 1600;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, numSamples * 2, true);
  return new Blob([buffer], { type: "audio/wav" });
}

function createSeedSenses(): Sense[] {
  return [
    {
      sense_id: "sense-mitigate-1",
      entry_id: "entry-mitigate",
      word: "mitigate",
      pos: "verb",
      topic: "Environment & Policy",
      definition_en: "to make something less harmful, unpleasant, or bad",
      definition_vi: "giảm thiểu, làm dịu bớt tác động tiêu cực",
      example: "Expanding public transit can help mitigate urban air pollution.",
      target: "mitigate",
      collocations: ["mitigate the impact", "mitigate risks"],
      family: ["mitigation", "mitigated"],
      synonyms: ["alleviate", "reduce"],
      antonyms: ["aggravate", "worsen"],
      cefr: "C1",
      ipa_uk: "/ˈmɪt.ɪ.ɡeɪt/",
      ipa_us: "/ˈmɪt̬.ə.ɡeɪt/",
      source: "AIELTS Curated",
      license: "project-authored",
      forms: ["mitigate", "mitigates", "mitigated", "mitigating"],
    },
    {
      sense_id: "sense-sustainable-1",
      entry_id: "entry-sustainable",
      word: "sustainable",
      pos: "adjective",
      topic: "Environment & Policy",
      definition_en: "able to continue over a period of time without causing damage",
      definition_vi: "bền vững, duy trì lâu dài",
      example: "Cities need sustainable transport solutions rather than short-term fixes.",
      target: "sustainable",
      collocations: ["sustainable development", "environmentally sustainable"],
      family: ["sustain", "sustainability"],
      synonyms: ["viable", "long-term"],
      antonyms: ["unsustainable"],
      cefr: "B2",
      ipa_uk: "/səˈsteɪ.nə.bəl/",
      ipa_us: "/səˈsteɪ.nə.bəl/",
      source: "AIELTS Curated",
      license: "project-authored",
      forms: ["sustainable", "sustainably"],
    },
    {
      sense_id: "sense-fluctuate-1",
      entry_id: "entry-fluctuate",
      word: "fluctuate",
      pos: "verb",
      topic: "Trends & Data",
      definition_en: "to rise and fall irregularly in number or amount",
      definition_vi: "biến động, lên xuống thất thường",
      example: "Commuter numbers fluctuated slightly between 2005 and 2015.",
      target: "fluctuate",
      collocations: ["fluctuate wildly", "fluctuate around"],
      family: ["fluctuation", "fluctuating"],
      synonyms: ["vary", "oscillate"],
      antonyms: ["stabilise", "remain steady"],
      cefr: "B2",
      ipa_uk: "/ˈflʌk.tʃu.eɪt/",
      ipa_us: "/ˈflʌk.tʃu.eɪt/",
      source: "AIELTS Curated",
      license: "project-authored",
      forms: ["fluctuate", "fluctuates", "fluctuated", "fluctuating"],
    },
    {
      sense_id: "sense-allocate-1",
      entry_id: "entry-allocate",
      word: "allocate",
      pos: "verb",
      topic: "Society & Economy",
      definition_en: "to give something to someone as their share of a total amount",
      definition_vi: "phân bổ (ngân sách, nguồn lực)",
      example: "Governments should allocate greater funding to rail infrastructure.",
      target: "allocate",
      collocations: ["allocate funds", "allocate resources"],
      family: ["allocation", "allocated"],
      synonyms: ["assign", "distribute"],
      antonyms: ["withhold"],
      cefr: "C1",
      ipa_uk: "/ˈæl.ə.keɪt/",
      ipa_us: "/ˈæl.ə.keɪt/",
      source: "AIELTS Curated",
      license: "project-authored",
      forms: ["allocate", "allocates", "allocated", "allocating"],
    },
    {
      sense_id: "sense-cohesive-1",
      entry_id: "entry-cohesive",
      word: "cohesive",
      pos: "adjective",
      topic: "Academic Writing",
      definition_en: "united and working together effectively; forming a logical whole",
      definition_vi: "gắn kết, mạch lạc",
      example: "Clear topic sentences make an argument far more cohesive.",
      target: "cohesive",
      collocations: ["cohesive argument", "cohesive device"],
      family: ["cohesion", "cohesively"],
      synonyms: ["coherent", "unified"],
      antonyms: ["fragmented"],
      cefr: "C1",
      ipa_uk: "/kəʊˈhiː.sɪv/",
      ipa_us: "/koʊˈhiː.sɪv/",
      source: "AIELTS Curated",
      license: "project-authored",
      forms: ["cohesive"],
    },
  ];
}

function createInitialState(): MockState {
  const week = weekMondayIso();
  const sampleEssay =
    "Some people think governments should spend more money on public transport than on building new roads. I strongly agree with this view because improved rail and bus networks reduce traffic congestion and lower emissions in major cities.\n\nFirstly, expanding affordable public transport encourages commuters to leave private cars at home. When buses and trains run frequently and reliably, more residents choose shared transit, which immediately eases pressure on crowded city streets.\n\nSecondly, investing mainly in wider roads often induces extra car journeys rather than solving congestion in the long term. By contrast, electrified metro lines offer sustainable capacity and cut urban air pollution significantly.\n\nIn conclusion, prioritising public transport is a far more effective strategy for creating cleaner and less congested cities than constructing additional roads.";

  const writingAssess = buildMockWritingAssessment(
    {
      task_type: "task2",
      prompt:
        "Some people believe that governments should invest more in public transport than in building new roads. To what extent do you agree or disagree?",
      essay: sampleEssay,
      time_spent_seconds: 1620,
    },
    "run-writing-demo-1",
  );
  const writingPanel = buildMockPublishedPanel(
    {
      task_type: "task2",
      prompt:
        "Some people believe that governments should invest more in public transport than in building new roads. To what extent do you agree or disagree?",
      essay: sampleEssay,
      time_spent_seconds: 1620,
    },
    "run-panel-demo-1",
    writingAssess,
  );

  const senses = createSeedSenses();
  const cards: Card[] = senses.slice(0, 4).map((sense, idx) => ({
    card_id: `card-demo-${idx + 1}`,
    sense_id: sense.sense_id,
    sense,
    due_date: idx < 2 ? dateOnly(0) : dateOnly(idx),
    paused: 0,
    note: "",
    status: idx === 0 ? "learning" : "review",
    version: 1,
    source_context: sense.example,
    fail_count: 0,
    is_leech: false,
    repetition: idx + 1,
  }));

  const memories: Memory[] = [
    {
      id: "mem-1",
      kind: "lexical",
      weakness: "Lặp từ đơn giản khi diễn đạt nguyên nhân – hệ quả trong Task 2",
      status: "active",
      count: 2,
      first_seen: dateOnly(-7),
      last_seen: dateOnly(-1),
      disputed: false,
      note: "Thay lặp cụm 'reduce traffic' bằng collocation học thuật chính xác hơn.",
      drills_completed: 1,
      completed_stages: ["drill"],
      evidence: [
        {
          attempt_id: "sub-w-1",
          quote: "reduce traffic congestion and lower emissions",
          date: dateOnly(-1),
          outcome: "error",
        },
      ],
    },
    {
      id: "mem-2",
      kind: "coherence",
      weakness: "Cần làm rõ liên kết chuyển ý giữa hai đoạn thân bài",
      status: "improving",
      count: 1,
      first_seen: dateOnly(-5),
      last_seen: dateOnly(-1),
      disputed: false,
      note: "Dùng câu chủ đề gắn trực tiếp với lập trường ở mở bài.",
      drills_completed: 1,
      completed_stages: ["drill"],
      evidence: [
        {
          attempt_id: "sub-w-1",
          quote: "Firstly, expanding affordable public transport encourages commuters",
          date: dateOnly(-1),
          outcome: "correct",
        },
      ],
    },
  ];

  const activities: Activity[] = [
    {
      id: "act-1",
      date: dateOnly(0),
      week,
      minutes: 25,
      title: "Luyện viết lại đoạn thân bài Task 2 (Urban Transport)",
      instructions: "Viết lại đoạn thân bài tập trung vào câu chủ đề và từ nối chuyển tiếp.",
      done_when: "Đạt tối thiểu 120 từ và dùng đúng 2 collocation mục tiêu.",
      memory_id: "mem-2",
      link: "/study/learn/act-1",
      status: "planned",
      format: "practice",
      prompt: "Rewrite your second body paragraph explaining why public transit scales better than wider roads.",
      steps: [
        "Đọc lại trích dẫn lỗi trong hồ sơ điểm yếu.",
        "Viết câu chủ đề nêu rõ tương phản giữa mở rộng đường và phát triển tàu điện.",
        "Kiểm tra lại liên kết giữa các câu trước khi nộp.",
      ],
      why: "Củng cố tiêu chí Coherence & Cohesion ở mức 7.0+.",
      deliverable: "Đoạn văn chỉnh sửa (120+ từ)",
      success_checks: ["Có câu chủ đề rõ ràng", "Dùng ít nhất 2 từ nối tự nhiên"],
      evidence_ref: {
        attempt_id: "sub-w-1",
        quote: "Firstly, expanding affordable public transport encourages commuters",
      },
    },
    {
      id: "act-2",
      date: dateOnly(1),
      week,
      minutes: 15,
      title: "Ôn tập thẻ từ vựng SM-2 hôm nay",
      instructions: "Hoàn thành phiên ôn thẻ từ học thuật đến hạn.",
      done_when: "Ôn hết các thẻ đến hạn hôm nay.",
      memory_id: "mem-1",
      link: "/vocabulary",
      status: "planned",
      format: "vocabulary",
      srs_card_ids: cards.slice(0, 2).map((c) => c.card_id),
      srs_due_on: dateOnly(0),
    },
    {
      id: "act-3",
      date: dateOnly(2),
      week,
      minutes: 20,
      title: "Luyện nói Part 2 & 3 chủ đề Transport",
      instructions: "Trả lời đủ 4 gợi ý Part 2 trong 2 phút và 2 câu mở rộng Part 3.",
      done_when: "Hoàn thành lượt ghi âm và nhận đánh giá.",
      link: "/speaking?mode=review&section=parts",
      status: "planned",
      format: "speaking",
      resource_id: "transport",
    },
  ];

  const activePlan: Plan = {
    id: "plan-active-1",
    status: "active",
    needs_review: false,
    reason: "Lộ trình tuần hiện tại cân bằng Writing Task 2, ôn từ vựng và Speaking.",
    activities,
    priorities: ["Coherence & Cohesion (Task 2)", "Từ vựng chủ đề Đô thị & Môi trường"],
    weeks: [
      {
        week,
        scheduled_minutes: 60,
        already_allocated_minutes: 60,
        unallocated_minutes: 120,
        objective: "Nâng độ mạch lạc đoạn văn và phản xạ nói Part 2–3.",
      },
    ],
  };

  const studyLessons: Record<string, LearningLesson> = {
    "act-1": {
      focus: { kind: "coherence", description: "Liên kết câu chủ đề và dẫn chứng" },
      activity: activities[0],
      planned: true,
      today: dateOnly(0),
      can_reschedule: true,
      can_start: true,
      blocked_reason: "",
      format: "practice",
      status: "planned",
      version: 1,
      revision: 1,
      draft: "",
      steps: activities[0].steps ?? [],
      title: activities[0].title,
      min_words: 90,
      source: {
        id: "sub-w-1",
        quote: "Firstly, expanding affordable public transport encourages commuters",
        corrections: writingAssess.corrections,
      },
      feedback: null,
      next_activity: { id: "act-2", title: activities[1].title, date: dateOnly(1), due_today: false },
    },
    "act-2": {
      activity: activities[1],
      planned: true,
      today: dateOnly(0),
      can_reschedule: true,
      can_start: true,
      blocked_reason: "",
      format: "vocabulary",
      status: "planned",
      version: 1,
      revision: 1,
      draft: "",
      steps: ["Mở phiên ôn thẻ đến hạn", "Hoàn thành các thẻ được giao"],
      title: activities[1].title,
      min_words: 0,
      vocabulary_session: "vocab-sess-demo-1",
    },
    "act-3": {
      activity: activities[2],
      planned: true,
      today: dateOnly(0),
      can_reschedule: true,
      can_start: true,
      blocked_reason: "",
      format: "speaking",
      status: "planned",
      version: 1,
      revision: 1,
      draft: "",
      steps: ["Chọn chủ đề Getting around", "Ghi âm câu trả lời và bấm chấm"],
      title: activities[2].title,
      min_words: 0,
      destination: "/speaking?mode=review&section=parts",
    },
  };

  const submission1: LearnerSubmission = {
    submission_id: "sub-w-1",
    skill: "writing",
    task_type: "task2",
    task_label: "Writing Task 2",
    title: "Public Transport vs New Roads",
    submitted_at: isoNow(-1),
    processing_status: "completed",
    overall_band: writingAssess.overall_band,
    score_source: "ai_estimate",
  };

  const detail1: LearnerSubmissionDetail = {
    skill: "writing",
    task_type: "task2",
    submitted_at: isoNow(-1),
    status: "published",
    overall_band: writingAssess.overall_band,
    score_source: "ai_estimate",
    under_review: false,
    content: {
      writing_input: {
        prompt:
          writingPanel.task_type === "task2"
            ? "Some people believe that governments should invest more in public transport than in building new roads."
            : "",
        essay: sampleEssay,
      },
    },
    criteria: {
      TR: writingAssess.criteria[0].band,
      CC: writingAssess.criteria[1].band,
      LR: writingAssess.criteria[2].band,
      GRA: writingAssess.criteria[3].band,
    },
    comments: {
      TR: writingAssess.criteria[0].comment,
      CC: writingAssess.criteria[1].comment,
      LR: writingAssess.criteria[2].comment,
      GRA: writingAssess.criteria[3].comment,
    },
    word_count: writingAssess.word_count,
    flags: [],
    corrections: writingAssess.corrections,
    feedback_status: "complete",
    model_fallback: false,
    selected_revision: 1,
    score_history: [
      {
        revision: 1,
        overall_band: writingAssess.overall_band,
        score_source: "ai_estimate",
        published_at: isoNow(-1),
      },
    ],
  };

  const review1: Review = {
    review_id: "rev-demo-1",
    assessment_id: writingPanel.run_id,
    learner_id: "learner-demo",
    submission_id: "sub-w-1",
    skill: "writing",
    status: "pending_review",
    revision: 1,
    reasons_json: JSON.stringify(["panel_moderator_referral"]),
    task_type: "task2",
    assessed_at: isoNow(-1),
    queue_band: writingAssess.overall_band,
    policy_version: "mock-policy-v1",
    overall_band: writingAssess.overall_band,
    criteria_json: JSON.stringify({
      TR: Math.round(writingAssess.criteria[0].band),
      CC: Math.round(writingAssess.criteria[1].band),
      LR: Math.round(writingAssess.criteria[2].band),
      GRA: Math.round(writingAssess.criteria[3].band),
    }),
    not_assessed: [],
    panel_review_required: true,
    panel_review: {
      examiners: {
        A: {
          overall_band: 6.5,
          criteria: { TR: 6.5, CC: 7.0, LR: 6.5, GRA: 6.5 },
        },
        B: {
          overall_band: 7.5,
          criteria: { TR: 7.5, CC: 7.5, LR: 7.0, GRA: 7.5 },
        },
      },
      reason_codes: ["examiner_delta_over_threshold"],
      candidate_available: true,
    },
    moderator_reason: "Hai giám khảo lệch 1.0 điểm ở Task Response, cần giáo viên xác nhận mức band cuối.",
    learner_rereview: false,
    learner_reason: null,
    source_snapshot: {
      writing_input: {
        prompt:
          "Some people believe that governments should invest more in public transport than in building new roads. To what extent do you agree or disagree?",
        essay: sampleEssay,
      },
      result: {
        criteria: writingAssess.criteria.map((c, idx) => ({
          criterion: ["TR", "CC", "LR", "GRA"][idx],
          comment: c.comment,
          evidence: c.evidence.map((e) => ({
            quote: e.quote,
            start_char: e.start_char,
            end_char: e.end_char,
          })),
        })),
      },
    },
    decision: null,
    publication: null,
  };

  const speakingDemoAssess: SpeakingAssessment = {
    run_id: "spk-demo-1",
    overall: 6.5,
    mode: "audio",
    criteria: [
      {
        criterion: "FC",
        band: 6.5,
        feedback: "Trình bày trôi chảy ở phần lớn câu trả lời; có vài chỗ ngắt ngắn khi chuyển sang ý trừu tượng.",
        source_url: null,
        descriptor_ref: "SPK_FC_B6_B7",
        evidence: {
          turn_id: 1,
          start: 0,
          end: 42,
          quote: "I usually take the bus to university every",
        },
        audio_evidence: {
          turn_id: 1,
          start_seconds: 0.4,
          end_seconds: 3.2,
          observation: "Tốc độ nói ổn định (~128 từ/phút), ít ngập ngừng.",
        },
      },
      {
        criterion: "LR",
        band: 6.5,
        feedback: "Sử dụng được cụm từ phù hợp chủ đề giao thông, nên mở rộng thêm từ vựng ít gặp hơn.",
        source_url: null,
        descriptor_ref: "SPK_LR_B6_B7",
        evidence: {
          turn_id: 1,
          start: 43,
          end: 78,
          quote: "morning because it avoids heavy traffic",
        },
        audio_evidence: null,
      },
      {
        criterion: "GRA",
        band: 6.0,
        feedback: "Kiểm soát tốt câu ghép cơ bản; thỉnh thoảng còn sai thì ở câu tường thuật dài.",
        source_url: null,
        descriptor_ref: "SPK_GRA_B6",
        evidence: null,
        audio_evidence: null,
      },
      {
        criterion: "PR",
        band: 6.5,
        feedback: "Phát âm rõ các âm cuối chính, ngữ điệu tự nhiên khi nhấn mạnh ý kiến.",
        source_url: null,
        descriptor_ref: "SPK_PR_B6_B7",
        evidence: null,
        audio_evidence: {
          turn_id: 1,
          start_seconds: 1.0,
          end_seconds: 4.5,
          observation: "Ngắt nhịp rõ ở ranh giới mệnh đề.",
        },
      },
    ],
    turns: [
      {
        id: 1,
        part: 1,
        question: "How do you usually get to school or work?",
        transcript: "I usually take the bus to university every morning because it avoids heavy traffic.",
        audio: {
          seconds: 8.4,
          words_per_minute: 128,
          gaps_over_half_second: 1,
          speech_seconds: 7.2,
          transcript_similarity: 0.94,
        },
      },
    ],
    next_step: "Luyện thêm câu mở rộng Part 3 về chính sách giao thông công cộng.",
    warnings: [],
    stages: [
      { name: "stt", elapsed_ms: 420 },
      { name: "prepare", elapsed_ms: 110 },
      { name: "score", elapsed_ms: 680 },
      { name: "verify", elapsed_ms: 95 },
    ],
    model: "mock-speaking-v1",
    attempt: {
      topic_id: "transport",
      topic_title: "Getting around",
      mode: "practice",
      part: 1,
      started_at: Date.now() / 1000 - 3600,
      finished_at: Date.now() / 1000 - 3540,
      graded_at: Date.now() / 1000 - 3535,
      duration_seconds: 60,
      target_band: 7.0,
      grading_mode: "single",
    },
  };

  return {
    identity: null,
    guestTrial: { writing: 0, speaking: 0 },
    writingRuns: {
      "run-writing-demo-1": {
        run_id: "run-writing-demo-1",
        request: {
          task_type: "task2",
          prompt: writingPanel.task_type,
          essay: sampleEssay,
          time_spent_seconds: 1620,
        },
        assessment: writingAssess,
        panel: writingPanel,
        rereviewStatus: "not_requested",
      },
    },
    task1Contexts: {},
    speakingMock: null,
    speakingHistory: [
      { entry: { ...speakingDemoAssess.attempt!, run_id: "spk-demo-1", overall: 6.5 }, assessment: speakingDemoAssess },
    ],
    studySnapshot: {
      revision: 1,
      context: 1,
      goal: {
        target_band: 7.0,
        exam_date: dateOnly(45),
        weekly_minutes: 180,
        study_days: [1, 3, 5],
        session_minutes: 30,
        time_basis: "weekly",
      },
      memories,
      plans: [activePlan],
      ledger: activities,
      pending_sources: 0,
      today: dateOnly(0),
      disclaimer: DISCLAIMER,
      learning_summary: [],
    },
    studyLessons,
    vocabCards: cards,
    vocabSenses: senses,
    vocabSessions: {},
    vocabCoachRuns: {},
    vocabPendingCoachRunId: null,
    submissions: [submission1],
    submissionDetails: { "sub-w-1": detail1 },
    reviews: { "rev-demo-1": review1 },
    auditLogs: [
      {
        audit_id: "aud-1",
        actor_id: "system",
        action: "panel_referred",
        target_type: "review",
        target_id: "rev-demo-1",
        at: isoNow(-1),
        old_value_json: null,
        new_value_json: JSON.stringify({ status: "pending_review", overall_band: writingAssess.overall_band }),
        learner_id: "learner-demo",
        submission_id: "sub-w-1",
        decision_reason: "Chênh lệch giữa hai giám khảo vượt ngưỡng.",
      },
    ],
    panelSubmissionMap: { "run-panel-demo-1": "sub-w-1", "run-writing-demo-1": "sub-w-1" },
  };
}

function loadState(): MockState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as MockState;
    }
  } catch {
    // ignore storage parse issues and fall back to default state
  }
  return createInitialState();
}

let state: MockState = typeof window !== "undefined" ? loadState() : createInitialState();

export function resetMockState(): void {
  state = createInitialState();
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

function persist(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors in private mode
  }
}

function findQuoteInEssay(essay: string, preferredIndex: number): { quote: string; start: number; end: number } {
  const sentences = essay
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12);
  if (sentences.length > 0) {
    const target = sentences[Math.min(preferredIndex, sentences.length - 1)];
    const start = essay.indexOf(target);
    if (start >= 0) {
      const clipped = target.length > 160 ? target.slice(0, 160).trim() : target;
      const clippedStart = essay.indexOf(clipped);
      if (clippedStart >= 0) {
        return { quote: clipped, start: clippedStart, end: clippedStart + clipped.length };
      }
    }
  }
  const fallback = essay.trim().slice(0, Math.min(80, essay.trim().length)) || essay;
  const idx = essay.indexOf(fallback);
  const start = idx >= 0 ? idx : 0;
  const end = start + Math.max(1, fallback.length);
  return { quote: essay.slice(start, end), start, end };
}

function roundHalfBand(value: number): number {
  return Math.max(1, Math.min(9, Math.round(value * 2) / 2));
}

function buildMockWritingAssessment(input: WritingRequest, runId: string): WritingAssessment {
  const words = input.essay.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const baseBand = wordCount >= 240 ? 7.0 : wordCount >= 160 ? 6.5 : wordCount >= 80 ? 6.0 : 4.5;
  const taskPrefix = input.task_type === "task1" ? "T1" : "T2";
  const taskCriterion: CriterionName = input.task_type === "task1" ? "Task Achievement" : "Task Response";
  const taskCode = input.task_type === "task1" ? "TA" : "TR";

  const q0 = findQuoteInEssay(input.essay, 0);
  const q1 = findQuoteInEssay(input.essay, 1);
  const q2 = findQuoteInEssay(input.essay, 2);
  const q3 = findQuoteInEssay(input.essay, 3);

  const bands = [
    baseBand,
    roundHalfBand(baseBand),
    roundHalfBand(Math.max(4.5, baseBand - 0.5)),
    roundHalfBand(baseBand),
  ];
  const overall = roundHalfBand((bands[0] + bands[1] + bands[2] + bands[3]) / 4);

  const criteria: WritingCriterion[] = [
    {
      criterion: taskCriterion,
      band: bands[0],
      comment:
        input.task_type === "task1"
          ? "Bài viết nêu được xu hướng chính và có đối chiếu số liệu tiêu biểu."
          : "Lập trường rõ ràng và bám sát câu hỏi; phần phát triển ý có ví dụ minh họa.",
      evidence: [
        { quote: q0.quote, start_char: q0.start, end_char: q0.end, rationale: "Mở đầu và định hướng ý chính." },
      ],
      descriptor_refs: [`${taskPrefix}_${taskCode}_B6`, `${taskPrefix}_${taskCode}_B7`],
      strengths: ["Xác định đúng trọng tâm đề bài."],
      weaknesses: ["Có thể đào sâu thêm so sánh đối chiếu ở luận điểm thứ hai."],
      how_to_improve: ["Bổ sung một câu phân tích hệ quả cụ thể cho từng luận điểm."],
    },
    {
      criterion: "Coherence and Cohesion",
      band: bands[1],
      comment: "Bố cục chia đoạn mạch lạc, các câu chuyển ý rõ ràng.",
      evidence: [
        {
          quote: q1.quote,
          start_char: q1.start,
          end_char: q1.end,
          rationale: "Mạch liên kết giữa câu chủ đề và câu giải thích.",
        },
      ],
      descriptor_refs: [`${taskPrefix}_CC_B6`, `${taskPrefix}_CC_B7`],
      strengths: ["Chia đoạn hợp lý theo từng ý chính."],
      weaknesses: ["Một vài từ nối đầu câu lặp mô thức quen thuộc."],
      how_to_improve: ["Đa dạng hóa phép quy chiếu thay cho liên từ đứng đầu câu."],
    },
    {
      criterion: "Lexical Resource",
      band: bands[2],
      comment: "Từ vựng truyền đạt đúng ý; nên bổ sung thêm collocation học thuật tự nhiên hơn.",
      evidence: [
        { quote: q2.quote, start_char: q2.start, end_char: q2.end, rationale: "Cách dùng từ trong phần lập luận." },
      ],
      descriptor_refs: [`${taskPrefix}_LR_B6`],
      strengths: ["Từ ngữ rõ ràng, ít lỗi chính tả."],
      weaknesses: ["Còn lặp một số từ khóa chủ đề."],
      how_to_improve: ["Thay lặp từ bằng cụm đồng nghĩa sát văn phong học thuật."],
    },
    {
      criterion: "Grammatical Range and Accuracy",
      band: bands[3],
      comment: "Kết hợp được câu đơn và câu phức ở mức ổn định, độ chính xác ngữ pháp khá.",
      evidence: [
        { quote: q3.quote, start_char: q3.start, end_char: q3.end, rationale: "Cấu trúc mệnh đề trong bài làm." },
      ],
      descriptor_refs: [`${taskPrefix}_GRA_B6`, `${taskPrefix}_GRA_B7`],
      strengths: ["Mệnh đề quan hệ và câu ghép nhìn chung chính xác."],
      weaknesses: ["Có thể tăng đa dạng cấu trúc câu bị động hoặc đảo ngữ nhẹ."],
      how_to_improve: ["Kiểm tra lại sự hòa hợp chủ–vị ở các câu kéo dài nhiều mệnh đề."],
    },
  ];

  const corrections: WritingCorrection[] = [];
  if (q0.quote.length >= 10) {
    corrections.push({
      original: q0.quote,
      suggestion: q0.quote,
      reason: "Có thể tinh gọn cách diễn đạt để câu mở ý sắc nét hơn (gợi ý minh họa).",
      category: "lexis",
      diff: { before: q0.quote, after: q0.quote },
    });
  }

  const flags: string[] = [];
  if (wordCount < (input.task_type === "task1" ? 150 : 250)) {
    flags.push("under_length");
  }

  return {
    status: "success",
    run_id: runId,
    task_type: input.task_type,
    word_count: wordCount,
    overall_band: overall,
    criteria,
    corrections,
    feedback_status: "complete",
    lexical_feedback_status: "complete",
    lexical_issues: [],
    flags,
    disclaimer: DISCLAIMER,
    policy_version: "mock-policy-v1",
    pacing:
      input.time_spent_seconds && input.time_spent_seconds > 0
        ? {
            time_spent_seconds: input.time_spent_seconds,
            word_count: wordCount,
            wpm: Math.round((wordCount / input.time_spent_seconds) * 60),
          }
        : null,
    visual_context:
      input.context_id && input.context_revision
        ? {
            context_id: input.context_id,
            revision: input.context_revision,
            context_sha256: "mock-sha256",
            source: "preset",
            confirmation_kind: "server_validated",
          }
        : null,
    trace: {
      step_budget: { used: 4, limit: 12 },
      tools_called: ["word_counter", "rubric_matcher", "evidence_verifier"],
      steps: [
        { name: "metrics", status: "completed", duration_ms: 42 },
        { name: "retrieval", status: "completed", duration_ms: 65 },
        { name: "generation", status: "completed", duration_ms: 410 },
        { name: "verification", status: "completed", duration_ms: 38 },
      ],
      duration_ms: 555,
      model_calls: 1,
      usage_available: false,
      estimated_cost_usd: null,
    },
  };
}

function buildMockPublishedPanel(
  input: WritingRequest,
  runId: string,
  base: WritingAssessment,
  sourceRunId: string | null = null,
): PublishedPanel {
  const makeExaminer = (shift: number): PanelAssessment => {
    const shiftedCriteria = base.criteria.map((c) => ({
      ...c,
      band: roundHalfBand(c.band + shift),
    }));
    const overall = roundHalfBand(shiftedCriteria.reduce((sum, c) => sum + c.band, 0) / 4);
    return {
      task_type: input.task_type,
      overall_band: overall,
      criteria: shiftedCriteria,
      corrections: base.corrections,
      feedback_status: "complete",
    };
  };
  const examA = makeExaminer(0);
  const examB = makeExaminer(0.5);
  const codes = [input.task_type === "task1" ? "TA" : "TR", "CC", "LR", "GRA"];
  const finalCriteria = base.criteria.map((c, idx) => ({
    criterion: c.criterion,
    band: Number(((examA.criteria[idx].band + examB.criteria[idx].band) / 2).toFixed(2)),
  }));
  const finalOverall = roundHalfBand((examA.overall_band + examB.overall_band) / 2);

  return {
    run_id: runId,
    reused_source_run_id: sourceRunId,
    snapshot_id: `snap-${runId}`,
    task_type: input.task_type,
    contract_version: "uc07-writing-panel-v1",
    policy_version: "mock-policy-v1",
    processing_status: "completed",
    publication_status: "published_ai",
    source: "mean",
    requires_teacher_approval: false,
    moderator_called: false,
    final_score: {
      criteria: finalCriteria,
      overall_band: finalOverall,
    },
    examiner_assessments: { A: examA, B: examB },
    delta: {
      overall: Math.abs(examA.overall_band - examB.overall_band),
      criteria: Object.fromEntries(
        codes.map((code, idx) => [code, Math.abs(examA.criteria[idx].band - examB.criteria[idx].band)]),
      ),
    },
    moderator_decision: null,
    teacher_decision_summary: null,
    visual_context: base.visual_context ?? null,
    pacing: base.pacing ?? null,
    disclaimer: DISCLAIMER,
  };
}

function jsonRes(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...extraHeaders,
    },
  });
}

function errorRes(status: number, code: string, message: string, extra: Record<string, unknown> = {}): Response {
  return jsonRes({ detail: { code, message, request_id: `mock-${Date.now()}` }, code, message, ...extra }, status);
}

function readJsonBody(init?: RequestInit): Record<string, unknown> {
  if (!init?.body || typeof init.body !== "string") return {};
  try {
    return JSON.parse(init.body) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function parseWritingFormOrJson(init?: RequestInit): Promise<WritingRequest> {
  if (init?.body instanceof FormData) {
    const taskType = (String(init.body.get("task_type") ?? "task2") === "task1" ? "task1" : "task2") as WritingTaskType;
    const prompt = String(init.body.get("prompt") ?? "");
    const essay = String(init.body.get("essay") ?? "");
    const timeRaw = init.body.get("time_spent_seconds");
    const timeSpent = timeRaw ? Number(timeRaw) : undefined;
    return {
      task_type: taskType,
      prompt,
      essay,
      ...(Number.isFinite(timeSpent) ? { time_spent_seconds: timeSpent } : {}),
    };
  }
  const raw = readJsonBody(init);
  return {
    task_type: raw.task_type === "task1" ? "task1" : "task2",
    prompt: String(raw.prompt ?? ""),
    essay: String(raw.essay ?? ""),
    time_spent_seconds: typeof raw.time_spent_seconds === "number" ? raw.time_spent_seconds : undefined,
    context_id: typeof raw.context_id === "string" ? raw.context_id : undefined,
    context_revision: typeof raw.context_revision === "number" ? raw.context_revision : undefined,
    study_activity_id: typeof raw.study_activity_id === "string" ? raw.study_activity_id : undefined,
  };
}

function buildTopicDetail(item: MockSpeakingTopic): TopicDetail {
  const questions: Question[] = [
    ...item.p1.map((prompt, idx) => ({
      id: `${item.id}:p1:${idx + 1}`,
      part: 1 as Part,
      prompt,
      cues: [],
      prepare_seconds: 0,
    })),
    {
      id: `${item.id}:p2:1`,
      part: 2 as Part,
      prompt: item.p2,
      cues: item.cues,
      prepare_seconds: 60,
    },
    ...item.p3.map((prompt, idx) => ({
      id: `${item.id}:p3:${idx + 1}`,
      part: 3 as Part,
      prompt,
      cues: [],
      prepare_seconds: 0,
    })),
  ];
  return {
    id: item.id,
    title: item.title,
    source: item.source,
    source_label: item.source_label,
    author: item.author,
    license: item.license,
    preview: item.p1[0] ?? item.p2,
    question_count: questions.length,
    part_counts: { "1": item.p1.length, "2": 1, "3": item.p3.length },
    questions,
  };
}

function buildMockSpeakingAssessment(
  turns: Turn[],
  mode: "practice" | "mock" | "room",
  part: Part | null,
  topicTitle: string,
  targetBand: number | null,
  gradingMode: "single" | "panel",
): SpeakingAssessment {
  const runId = `spk-run-${Date.now()}`;
  const firstTranscript = turns[0]?.transcript || "I enjoy practising English speaking regularly to build confidence.";
  const quote = firstTranscript.slice(0, Math.min(60, firstTranscript.length));
  return {
    run_id: runId,
    overall: 6.5,
    mode: "audio",
    criteria: [
      {
        criterion: "FC",
        band: 6.5,
        feedback: "Diễn đạt liền mạch và duy trì được độ dài câu trả lời phù hợp với yêu cầu.",
        source_url: null,
        descriptor_ref: "SPK_FC_B6_B7",
        evidence: { turn_id: turns[0]?.id ?? 1, start: 0, end: quote.length, quote },
        audio_evidence: {
          turn_id: turns[0]?.id ?? 1,
          start_seconds: 0.3,
          end_seconds: 3.0,
          observation: "Nhịp nói tương đối đều.",
        },
      },
      {
        criterion: "LR",
        band: 6.5,
        feedback: "Từ vựng đúng chủ đề và diễn đạt được ý cá nhân rõ ràng.",
        source_url: null,
        descriptor_ref: "SPK_LR_B6_B7",
        evidence: { turn_id: turns[0]?.id ?? 1, start: 0, end: quote.length, quote },
        audio_evidence: null,
      },
      {
        criterion: "GRA",
        band: 6.0,
        feedback: "Kết hợp được câu ghép; chú ý thêm độ chính xác ở mệnh đề phụ.",
        source_url: null,
        descriptor_ref: "SPK_GRA_B6",
        evidence: null,
        audio_evidence: null,
      },
      {
        criterion: "PR",
        band: 6.5,
        feedback: "Phát âm dễ nghe và nhấn trọng âm tương đối tự nhiên.",
        source_url: null,
        descriptor_ref: "SPK_PR_B6_B7",
        evidence: null,
        audio_evidence: {
          turn_id: turns[0]?.id ?? 1,
          start_seconds: 0.5,
          end_seconds: 2.8,
          observation: "Âm cuối rõ ràng ở các từ khóa.",
        },
      },
    ],
    turns,
    next_step: "Ghi âm lại câu trả lời và bổ sung thêm một ví dụ thực tế để nâng band.",
    warnings: [],
    stages: [
      { name: "stt", elapsed_ms: 210 },
      { name: "prepare", elapsed_ms: 80 },
      { name: "score", elapsed_ms: 340 },
      { name: "verify", elapsed_ms: 70 },
    ],
    model: "mock-speaking-v1",
    attempt: {
      topic_id: topicTitle.toLowerCase().replace(/\s+/g, "-"),
      topic_title: topicTitle,
      mode,
      part,
      started_at: Date.now() / 1000 - 45,
      finished_at: Date.now() / 1000,
      graded_at: Date.now() / 1000,
      duration_seconds: 45,
      target_band: targetBand,
      grading_mode: gradingMode,
    },
  };
}

function buildNdjsonSpeakingResponse(assessment: SpeakingAssessment): Response {
  const frames = [
    { type: "progress", stage: "stt", status: "completed", role: "single", elapsed_ms: 180 },
    { type: "progress", stage: "prepare", status: "completed", role: "single", elapsed_ms: 70 },
    { type: "progress", stage: "score", status: "completed", role: "single", elapsed_ms: 280 },
    { type: "progress", stage: "verify", status: "completed", role: "single", elapsed_ms: 60 },
    { type: "result", result: assessment },
  ];
  const ndjson = frames.map((f) => JSON.stringify(f)).join("\n") + "\n";
  return new Response(ndjson, {
    status: 200,
    headers: { "Content-Type": "application/x-ndjson" },
  });
}

function computeVocabStats(): VocabStats {
  const today = dateOnly(0);
  const due = state.vocabCards.filter((c) => !c.paused && c.due_date <= today).length;
  const overdue = state.vocabCards.filter((c) => !c.paused && c.due_date < today).length;
  const paused = state.vocabCards.filter((c) => Boolean(c.paused)).length;
  const activeSession = Object.values(state.vocabSessions).find((s) => s.status === "active");
  return {
    active_session_id: activeSession?.session_id ?? null,
    total: state.vocabCards.length,
    due,
    overdue,
    paused,
    leeches: state.vocabCards.filter((c) => c.is_leech).length,
    total_reviews: state.vocabCards.reduce((sum, c) => sum + (c.repetition ?? 0), 0),
    retention: state.vocabCards.length ? 86 : null,
    streak_days: 3,
  };
}

function makeVocabChallenge(card: Card, mode = "recall"): NonNullable<VocabSession["challenge"]> {
  return {
    challenge_id: `ch-${card.card_id}-${Date.now()}`,
    prompt: `Điền từ tiếng Anh có nghĩa "${card.sense.definition_vi}" trong câu: "${card.sense.example.replace(new RegExp(card.sense.word, "i"), "_____")}"`,
    mode,
    topic: card.sense.topic,
    hinted: false,
    revealed: false,
    hint: `Bắt đầu bằng "${card.sense.word[0]}" (${card.sense.word.length} chữ cái, ${card.sense.pos}).`,
    solution: card.sense.word,
    speech_text: card.sense.word,
    cue: card.sense.ipa_uk ?? undefined,
    context_source: "curated_example",
    is_leech: Boolean(card.is_leech),
  };
}

function buildWeeklyReport(weekStart: string): WeeklyReport {
  return {
    learner_id: state.identity?.actor_id ?? "learner-demo",
    timezone: "Asia/Ho_Chi_Minh",
    start_at: `${weekStart}T00:00:00+07:00`,
    end_at: `${dateOnly(6)}T23:59:59+07:00`,
    as_of: isoNow(),
    disclaimer: DISCLAIMER,
    empty: state.submissions.length === 0,
    submission_count: state.submissions.length,
    activity_count: state.studySnapshot.ledger.length,
    progress_sources: { activity: "connected", plan: "connected" },
    processing_status_counts: {
      completed: state.submissions.length,
      awaiting_teacher: Object.values(state.reviews).filter((r) => r.status === "pending_review").length,
    },
    scored_count: {
      writing: state.submissions.filter((s) => s.skill === "writing").length,
      speaking: state.submissions.filter((s) => s.skill === "speaking").length,
      reading: 0,
      listening: 0,
    },
    mean_band: {
      writing: 6.5,
      speaking: state.speakingHistory.length ? 6.5 : null,
      reading: null,
      listening: null,
    },
    delta: { writing: 0.5, speaking: null, reading: null, listening: null },
    trend: {
      writing: state.submissions
        .filter((s) => s.skill === "writing" && typeof s.overall_band === "number")
        .map((s) => ({
          submission_id: s.submission_id,
          assessment_id: s.submission_id,
          overall_band: s.overall_band!,
          submitted_at: s.submitted_at,
          score_source: s.score_source ?? "ai_estimate",
          task_type: s.task_type,
        })),
      speaking: state.speakingHistory.map((h, i) => ({
        submission_id: `spk-sub-${i + 1}`,
        assessment_id: h.entry.run_id,
        overall_band: h.entry.overall ?? 6.5,
        submitted_at: new Date((h.entry.graded_at ?? Date.now() / 1000) * 1000).toISOString(),
        score_source: "ai_estimate",
        task_type: `part${h.entry.part ?? 1}`,
      })),
      reading: [],
      listening: [],
    },
    plan_completion: {
      due: state.studySnapshot.ledger.length,
      completed: state.studySnapshot.ledger.filter((a) => a.status === "completed").length,
      completion_ratio:
        state.studySnapshot.ledger.length > 0
          ? state.studySnapshot.ledger.filter((a) => a.status === "completed").length /
            state.studySnapshot.ledger.length
          : 0,
    },
    weaknesses: [
      {
        observation: "Cần nâng tính liên kết giữa câu chủ đề và dẫn chứng ở Writing Task 2.",
        evidence: {
          ref: "W1",
          submission_id: state.submissions[0]?.submission_id ?? "sub-w-1",
          assessment_id: "run-writing-demo-1",
          score_source: "ai_estimate",
          skill: "writing",
          criterion: "CC",
          band: 6.5,
          task_type: "task2",
        },
      },
    ],
    next_week_recommendations: [
      {
        evidence_ref: "W1",
        exercise: "Viết lại đoạn thân bài tập trung vào câu chủ đề và từ nối chuyển tiếp.",
        minutes: 25,
        reason: "Cải thiện tiêu chí Coherence & Cohesion dựa trên bài gần nhất.",
        plan_suggestion: {
          submission_id: state.submissions[0]?.submission_id ?? "sub-w-1",
          assessment_id: "run-writing-demo-1",
          decision_id: null,
          criterion: "CC",
          report_week: weekStart,
          exercise: "practice",
        },
      },
    ],
    insights: { status: "verified" },
  };
}

function requireLearnerOrTeacher(): Response | null {
  if (!state.identity) {
    return errorRes(401, "UNAUTHORIZED", "Hãy đăng nhập để tiếp tục.");
  }
  return null;
}

export async function handleMockRequest(input: RequestInfo | URL, init?: RequestInit): Promise<Response | null> {
  const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  const parsed = new URL(rawUrl, window.location.origin);
  const path = parsed.pathname;

  const isLocalPanel = path.startsWith("/__ielts_local_panel");
  const isApi = path.startsWith("/api/v1");
  if (!isLocalPanel && !isApi) return null;

  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  const normalized = isLocalPanel ? `/api/v1/writing/panel${path.slice("/__ielts_local_panel".length)}` : path;

  // --- Auth & Guest Trial ---
  if (normalized === "/api/v1/auth/me" && method === "GET") {
    if (!state.identity) return errorRes(401, "UNAUTHORIZED", "Chưa đăng nhập.");
    return jsonRes(state.identity);
  }
  if (normalized === "/api/v1/auth/login" && method === "POST") {
    const body = readJsonBody(init);
    const username = String(body.username ?? "").trim();
    const password = String(body.password ?? "");
    if (!username || !password) return errorRes(422, "INVALID_CREDENTIALS", "Tên đăng nhập hoặc mật khẩu chưa đúng.");
    const isTeacher = /^(teacher|giaovien|gv)/i.test(username);
    state.identity = {
      actor_id: isTeacher ? "teacher-demo" : "learner-demo",
      role: isTeacher ? "teacher" : "learner",
      display_name: isTeacher ? "Giáo viên IELTS (Demo)" : username,
    };
    persist();
    return jsonRes(state.identity);
  }
  if (normalized === "/api/v1/auth/register" && method === "POST") {
    return jsonRes({ status: "created" });
  }
  if (normalized === "/api/v1/auth/logout" && method === "POST") {
    state.identity = null;
    persist();
    return jsonRes({ status: "ok" });
  }
  if (normalized === "/api/v1/auth/change-password" && method === "POST") {
    state.identity = null;
    persist();
    return jsonRes({ status: "ok" });
  }
  if (normalized === "/api/v1/auth/learning-erasure") {
    if (!state.identity) return errorRes(401, "UNAUTHORIZED", "Chưa đăng nhập.");
    if (method === "GET") return jsonRes({ status: "none" });
    if (method === "POST") {
      const fresh = createInitialState();
      state = { ...fresh, identity: null };
      persist();
      return jsonRes({ status: "completed", receipt: `erasure-${Date.now()}` });
    }
  }
  if (normalized === "/api/v1/guest/trial" && method === "GET") {
    return jsonRes({
      features: {
        writing: { limit: 3, used: state.guestTrial.writing, remaining: Math.max(0, 3 - state.guestTrial.writing) },
        speaking: { limit: 3, used: state.guestTrial.speaking, remaining: Math.max(0, 3 - state.guestTrial.speaking) },
      },
    });
  }

  // --- Writing & Panel ---
  if (normalized === "/api/v1/writing/task1-presets" && method === "GET") {
    const summaries: Task1PresetSummary[] = presetsData.map((p) => ({
      preset_id: p.preset_id,
      context_id: `ctx-${p.preset_id}`,
      revision: 1,
      prompt: p.prompt,
    }));
    return jsonRes(summaries);
  }
  const presetMatch = normalized.match(/^\/api\/v1\/writing(?:\/panel\/task1-context)?\/(?:task1-)?presets\/([^/]+)$/);
  if (presetMatch && method === "GET") {
    const presetId = decodeURIComponent(presetMatch[1]);
    const preset = presetsData.find((p) => p.preset_id === presetId);
    if (!preset) return errorRes(404, "PRESET_NOT_FOUND", "Không tìm thấy đề mẫu Task 1.");
    const ctx: Task1ContextResponse = {
      context_id: `ctx-${preset.preset_id}`,
      revision: 1,
      schema_version: "task1-context-v1",
      source: "preset",
      preset_id: preset.preset_id,
      status: "confirmed",
      prompt: preset.prompt,
      image_sha256: preset.image_sha256,
      prompt_sha256: preset.prompt_sha256,
      context_sha256: `ctx-sha-${preset.preset_id}`,
      extractor_model: "mock-vision-v1",
      extractor_prompt_version: "task1-extractor-v1",
      data: preset.data,
      validation_issues: [],
      confirmation_kind: "server_validated",
      confirmed_at: isoNow(-1),
      created_at: isoNow(-1),
      expires_at: null,
    };
    return jsonRes(ctx);
  }
  if (
    (normalized === "/api/v1/writing/task1-context" || normalized === "/api/v1/writing/panel/task1-context") &&
    method === "POST"
  ) {
    const prompt = init?.body instanceof FormData ? String(init.body.get("prompt") ?? "") : "";
    const id = `ctx-upload-${Date.now()}`;
    const ctx: Task1ContextResponse = {
      context_id: id,
      revision: 1,
      schema_version: "task1-context-v1",
      source: "upload",
      preset_id: null,
      status: "needs_review",
      prompt: prompt || "Custom Task 1 Chart",
      image_sha256: "upload-sha256",
      prompt_sha256: "prompt-sha256",
      context_sha256: `sha-${id}`,
      extractor_model: "mock-vision-v1",
      extractor_prompt_version: "task1-extractor-v1",
      data: presetsData[0].data,
      validation_issues: [],
      confirmation_kind: null,
      confirmed_at: null,
      created_at: isoNow(),
      expires_at: null,
    };
    state.task1Contexts[id] = ctx;
    persist();
    return jsonRes(ctx);
  }
  const ctxConfirmMatch = normalized.match(/^\/api\/v1\/writing(?:\/panel)?\/task1-context\/([^/]+)\/confirm$/);
  if (ctxConfirmMatch && method === "POST") {
    const id = decodeURIComponent(ctxConfirmMatch[1]);
    const body = readJsonBody(init);
    const existing = state.task1Contexts[id];
    if (!existing) return errorRes(404, "CONTEXT_NOT_FOUND", "Không tìm thấy ngữ cảnh Task 1.");
    const updated: Task1ContextResponse = {
      ...existing,
      revision: existing.revision + 1,
      status: "confirmed",
      confirmation_kind: "user_confirmed",
      confirmed_at: isoNow(),
      data: (body.data as Task1VisualData | undefined) ?? existing.data,
    };
    state.task1Contexts[id] = updated;
    persist();
    return jsonRes(updated);
  }
  const ctxGetMatch = normalized.match(/^\/api\/v1\/writing(?:\/panel)?\/task1-context\/([^/]+)$/);
  if (ctxGetMatch && method === "GET") {
    const id = decodeURIComponent(ctxGetMatch[1]);
    const existing = state.task1Contexts[id];
    if (!existing) return errorRes(404, "CONTEXT_NOT_FOUND", "Không tìm thấy ngữ cảnh Task 1.");
    return jsonRes(existing);
  }

  if (normalized === "/api/v1/writing/panel/capabilities" && method === "GET") {
    return jsonRes({ configured: Boolean(state.identity), auth_mode: state.identity ? "account-cookie" : "none" });
  }
  if (normalized === "/api/v1/writing/panel/access" && method === "GET") {
    return jsonRes({ connected: true });
  }

  if (normalized === "/api/v1/writing/evaluate" && method === "POST") {
    const inputReq = await parseWritingFormOrJson(init);
    const runId = `run-eval-${Date.now()}`;
    const assessment = buildMockWritingAssessment(inputReq, runId);
    if (!state.identity) state.guestTrial.writing += 1;
    persist();
    return jsonRes(assessment);
  }

  if (normalized === "/api/v1/writing/runs" && method === "POST") {
    if (!state.identity && state.guestTrial.writing >= 3) {
      return errorRes(429, "guest_trial_exhausted", "Bạn đã dùng hết 3 lượt chấm thử Writing.");
    }
    const inputReq = await parseWritingFormOrJson(init);
    const runId = `run-w-${Date.now()}`;
    const assessment = buildMockWritingAssessment(inputReq, runId);
    state.writingRuns[runId] = { run_id: runId, request: inputReq, assessment, rereviewStatus: "not_requested" };
    if (!state.identity) {
      state.guestTrial.writing += 1;
    } else {
      const subId = `sub-${runId}`;
      state.submissions.unshift({
        submission_id: subId,
        skill: "writing",
        task_type: inputReq.task_type,
        task_label: inputReq.task_type === "task1" ? "Writing Task 1" : "Writing Task 2",
        title: inputReq.prompt.slice(0, 60) || "Bài viết mới",
        submitted_at: isoNow(),
        processing_status: "completed",
        overall_band: assessment.overall_band,
        score_source: "ai_estimate",
      });
      state.submissionDetails[subId] = {
        skill: "writing",
        task_type: inputReq.task_type,
        submitted_at: isoNow(),
        status: "published",
        overall_band: assessment.overall_band,
        score_source: "ai_estimate",
        content: { writing_input: { prompt: inputReq.prompt, essay: inputReq.essay } },
        criteria: Object.fromEntries(
          assessment.criteria.map((c, idx) => [
            [inputReq.task_type === "task1" ? "TA" : "TR", "CC", "LR", "GRA"][idx],
            c.band,
          ]),
        ),
        comments: Object.fromEntries(
          assessment.criteria.map((c, idx) => [
            [inputReq.task_type === "task1" ? "TA" : "TR", "CC", "LR", "GRA"][idx],
            c.comment,
          ]),
        ),
        word_count: assessment.word_count,
        flags: assessment.flags,
        corrections: assessment.corrections,
        feedback_status: "complete",
        selected_revision: 1,
        score_history: [
          { revision: 1, overall_band: assessment.overall_band, score_source: "ai_estimate", published_at: isoNow() },
        ],
      };
      state.panelSubmissionMap[runId] = subId;
    }
    persist();
    const created: RunCreated = {
      run_id: runId,
      status: "queued",
      poll_url: `/api/v1/writing/runs/${runId}`,
      result_url: `/api/v1/writing/runs/${runId}/result`,
    };
    return jsonRes(created, 202);
  }
  const writingRunResultMatch = normalized.match(/^\/api\/v1\/writing\/runs\/([^/]+)\/result$/);
  if (writingRunResultMatch && method === "GET") {
    const runId = decodeURIComponent(writingRunResultMatch[1]);
    const rec = state.writingRuns[runId];
    if (!rec) return errorRes(404, "RUN_NOT_FOUND", "Không tìm thấy lượt chấm.");
    return jsonRes(rec.assessment);
  }
  const writingRunPollMatch = normalized.match(/^\/api\/v1\/writing\/runs\/([^/]+)$/);
  if (writingRunPollMatch && method === "GET") {
    const runId = decodeURIComponent(writingRunPollMatch[1]);
    const rec = state.writingRuns[runId];
    if (!rec) return errorRes(404, "RUN_NOT_FOUND", "Không tìm thấy lượt chấm.");
    const cursor = Number(parsed.searchParams.get("after_seq") ?? "0");
    const allEvents: RunSnapshot["events"] = [
      {
        run_id: runId,
        seq: 1,
        stage: "metrics",
        node: "metrics",
        status: "completed",
        operation: "assessment",
        attempt: 1,
        step_budget: { used: 1, limit: 12 },
      },
      {
        run_id: runId,
        seq: 2,
        stage: "generation",
        node: "evaluate",
        status: "completed",
        operation: "assessment",
        attempt: 1,
        step_budget: { used: 2, limit: 12 },
      },
      {
        run_id: runId,
        seq: 3,
        stage: "finalization",
        node: "finalize",
        status: "completed",
        operation: "assessment",
        attempt: 1,
        step_budget: { used: 3, limit: 12 },
      },
    ];
    const events = allEvents.filter((e) => e.seq > cursor);
    const snap: RunSnapshot = {
      run_id: runId,
      status: "succeeded",
      step_budget: { used: 3, limit: 12 },
      events,
      next_seq: events.length ? events[events.length - 1].seq : cursor,
      has_more: false,
      result_url: `/api/v1/writing/runs/${runId}/result`,
      error: null,
    };
    return jsonRes(snap);
  }

  if (
    (normalized === "/api/v1/writing/panel/single/runs" ||
      normalized === "/api/v1/writing/panel/runs" ||
      normalized === "/api/v1/writing/panel/runs/from-single") &&
    method === "POST"
  ) {
    const isFromSingle = normalized.endsWith("/from-single");
    const isSingle = normalized.includes("/single/runs");
    if (isFromSingle) {
      const body = readJsonBody(init);
      const sourceRunId = String(body.source_run_id ?? "");
      const sourceRec = state.writingRuns[sourceRunId];
      if (!sourceRec) return errorRes(404, "RUN_NOT_FOUND", "Không tìm thấy lượt chấm nguồn.");
      const panelId = `panel-${Date.now()}`;
      const panel = buildMockPublishedPanel(sourceRec.request, panelId, sourceRec.assessment, sourceRunId);
      state.writingRuns[panelId] = {
        run_id: panelId,
        request: sourceRec.request,
        assessment: sourceRec.assessment,
        panel,
        rereviewStatus: "not_requested",
      };
      if (state.panelSubmissionMap[sourceRunId]) {
        state.panelSubmissionMap[panelId] = state.panelSubmissionMap[sourceRunId];
      }
      persist();
      const created: PanelCreated = {
        run_id: panelId,
        processing_status: "queued",
        publication_status: "withheld",
        poll_url: `/api/v1/writing/panel/runs/${panelId}`,
        result_url: `/api/v1/writing/panel/runs/${panelId}/result`,
      };
      return jsonRes(created, 202);
    }
    const inputReq = await parseWritingFormOrJson(init);
    const runId = `${isSingle ? "single" : "panel"}-${Date.now()}`;
    const assessment = buildMockWritingAssessment(inputReq, runId);
    const panel = buildMockPublishedPanel(inputReq, runId, assessment);
    state.writingRuns[runId] = { run_id: runId, request: inputReq, assessment, panel, rereviewStatus: "not_requested" };
    if (state.identity) {
      const subId = `sub-${runId}`;
      state.submissions.unshift({
        submission_id: subId,
        skill: "writing",
        task_type: inputReq.task_type,
        task_label: inputReq.task_type === "task1" ? "Writing Task 1" : "Writing Task 2",
        title: inputReq.prompt.slice(0, 60) || "Bài viết mới",
        submitted_at: isoNow(),
        processing_status: "completed",
        overall_band: assessment.overall_band,
        score_source: "ai_estimate",
      });
      state.submissionDetails[subId] = {
        skill: "writing",
        task_type: inputReq.task_type,
        submitted_at: isoNow(),
        status: "published",
        overall_band: assessment.overall_band,
        score_source: "ai_estimate",
        content: { writing_input: { prompt: inputReq.prompt, essay: inputReq.essay } },
        criteria: Object.fromEntries(
          assessment.criteria.map((c, idx) => [
            [inputReq.task_type === "task1" ? "TA" : "TR", "CC", "LR", "GRA"][idx],
            c.band,
          ]),
        ),
        comments: Object.fromEntries(
          assessment.criteria.map((c, idx) => [
            [inputReq.task_type === "task1" ? "TA" : "TR", "CC", "LR", "GRA"][idx],
            c.comment,
          ]),
        ),
        word_count: assessment.word_count,
        flags: assessment.flags,
        corrections: assessment.corrections,
        feedback_status: "complete",
        selected_revision: 1,
        score_history: [
          { revision: 1, overall_band: assessment.overall_band, score_source: "ai_estimate", published_at: isoNow() },
        ],
      };
      state.panelSubmissionMap[runId] = subId;
    }
    persist();
    const created: PanelCreated = {
      run_id: runId,
      processing_status: "queued",
      publication_status: "withheld",
      poll_url: `/api/v1/writing/panel${isSingle ? "/single" : ""}/runs/${runId}`,
      result_url: `/api/v1/writing/panel${isSingle ? "/single" : ""}/runs/${runId}/result`,
    };
    return jsonRes(created, 202);
  }

  const panelResultMatch = normalized.match(/^\/api\/v1\/writing\/panel(\/single)?\/runs\/([^/]+)\/result$/);
  if (panelResultMatch && method === "GET") {
    const isSingle = Boolean(panelResultMatch[1]);
    const runId = decodeURIComponent(panelResultMatch[2]);
    const rec = state.writingRuns[runId];
    if (!rec) return errorRes(404, "RUN_NOT_FOUND", "Không tìm thấy lượt hội đồng.");
    if (isSingle) {
      return jsonRes(rec.assessment, 200, { "X-IELTS-Lexical-Feedback": "complete" });
    }
    return jsonRes(rec.panel ?? buildMockPublishedPanel(rec.request, runId, rec.assessment));
  }

  const panelPollMatch = normalized.match(/^\/api\/v1\/writing\/panel(\/single)?\/runs\/([^/]+)$/);
  if (panelPollMatch && method === "GET") {
    const isSingle = Boolean(panelPollMatch[1]);
    const runId = decodeURIComponent(panelPollMatch[2]);
    const rec = state.writingRuns[runId];
    if (!rec) return errorRes(404, "RUN_NOT_FOUND", "Không tìm thấy lượt hội đồng.");
    const cursor = Number(parsed.searchParams.get("after_seq") ?? "0");
    const role = isSingle ? "A" : "panel";
    const allEvents: PanelRunView["events"] = [
      {
        run_id: runId,
        seq: 1,
        role: "prepare",
        stage: "prepare",
        node: "prepare_input",
        status: "completed",
        operation: "assessment",
        attempt: 1,
        step_budget: { used: 1, limit: 12 },
      },
      {
        run_id: runId,
        seq: 2,
        role,
        stage: "finalization",
        node: "finalize_score",
        status: "completed",
        operation: "assessment",
        attempt: 1,
        step_budget: { used: 2, limit: 12 },
      },
    ];
    const events = allEvents.filter((e) => e.seq > cursor);
    const view: PanelRunView = {
      run_id: runId,
      reused_source_run_id: rec.panel?.reused_source_run_id ?? null,
      processing_status: "completed",
      publication_status: "published_ai",
      requires_teacher_approval: false,
      moderator_called: false,
      events,
      next_seq: events.length ? events[events.length - 1].seq : cursor,
      has_more: false,
      result_url: `/api/v1/writing/panel${isSingle ? "/single" : ""}/runs/${runId}/result`,
      error: null,
    };
    return jsonRes(view);
  }

  // --- Speaking ---
  if (normalized === "/api/v1/speaking/topics" && method === "GET") {
    const topics: Topic[] = speakingTopicsData.map((t) => ({
      id: t.id,
      title: t.title,
      source: t.source,
      source_label: t.source_label,
      author: t.author,
      license: t.license,
      preview: t.p1[0] ?? t.p2,
      question_count: t.p1.length + 1 + t.p3.length,
      part_counts: { "1": t.p1.length, "2": 1, "3": t.p3.length },
    }));
    return jsonRes(topics);
  }
  const spkTopicMatch = normalized.match(/^\/api\/v1\/speaking\/topics\/([^/]+)$/);
  if (spkTopicMatch && method === "GET") {
    const id = decodeURIComponent(spkTopicMatch[1]);
    const found = speakingTopicsData.find((t) => t.id === id);
    if (!found) return errorRes(404, "TOPIC_NOT_FOUND", "Không tìm thấy chủ đề.");
    return jsonRes(buildTopicDetail(found));
  }
  if (normalized === "/api/v1/speaking/voices" && method === "GET") {
    return jsonRes([{ id: "mock-uk-1", name: "Examiner (Demo)", lang: "en-GB" }]);
  }
  if (
    (normalized === "/api/v1/speaking/voice-sample" || normalized === "/api/v1/speaking/question-audio") &&
    method === "POST"
  ) {
    return new Response(silentWavBlob(), { status: 200, headers: { "Content-Type": "audio/wav" } });
  }
  if (normalized === "/api/v1/speaking/configuration" || normalized === "/api/v1/speaking/configuration/check") {
    const cfg: ProviderConfiguration = {
      provider: "mock",
      key_configured: true,
      ready: true,
      missing: [],
      models: { chat: "mock-speaking-v1" },
      reachable: true,
      assessment_verified: true,
      provider_error: null,
    };
    return jsonRes(cfg);
  }
  if (normalized === "/api/v1/speaking/practice-question" && method === "GET") {
    const topicId = parsed.searchParams.get("topic_id") ?? speakingTopicsData[0].id;
    const part = Number(parsed.searchParams.get("part") ?? "1") as Part;
    const found = speakingTopicsData.find((t) => t.id === topicId) ?? speakingTopicsData[0];
    const detail = buildTopicDetail(found);
    const match = detail.questions.find((q) => q.part === part) ?? detail.questions[0];
    return jsonRes(match);
  }
  if (normalized === "/api/v1/speaking/mock/current" && method === "GET") {
    return jsonRes(state.speakingMock);
  }
  if (normalized === "/api/v1/speaking/mock/start" && method === "POST") {
    const body = readJsonBody(init);
    const topic = speakingTopicsData[0];
    const q: Question = { id: `${topic.id}:p1:1`, part: 1, prompt: topic.p1[0], cues: [], prepare_seconds: 0 };
    state.speakingMock = {
      id: `spk-mock-${Date.now()}`,
      topic_id: topic.id,
      part: 1,
      revision: 1,
      retain_audio: Boolean(body.retain_audio),
      audio_required: body.audio_required !== false,
      topic_available: true,
      status: "active",
      question: q,
      question_since: Date.now() / 1000,
      turns: [],
      hint: null,
      result: null,
    };
    persist();
    return jsonRes({ state: state.speakingMock, token: null });
  }
  if (normalized === "/api/v1/speaking/mock/prepare" && method === "POST") {
    if (!state.speakingMock) return errorRes(404, "SESSION_NOT_FOUND", "Không có phiên thi thử.");
    state.speakingMock = { ...state.speakingMock, revision: state.speakingMock.revision + 1 };
    persist();
    return jsonRes(state.speakingMock);
  }
  if (normalized === "/api/v1/speaking/respond" && method === "POST") {
    if (!state.speakingMock) return errorRes(404, "SESSION_NOT_FOUND", "Không có phiên thi thử.");
    const mock = state.speakingMock;
    const topic = speakingTopicsData.find((t) => t.id === mock.topic_id) ?? speakingTopicsData[0];
    const turnId = mock.turns.length + 1;
    const transcript =
      init?.body instanceof FormData && typeof init.body.get("transcript") === "string"
        ? String(init.body.get("transcript"))
        : "In my daily routine, I usually commute by bus because it is affordable and lets me read along the way.";
    const newTurn: Turn = {
      id: turnId,
      part: mock.part,
      question: mock.question?.prompt ?? topic.p1[0],
      cues: mock.question?.cues,
      transcript,
      audio: {
        seconds: 12.5,
        words_per_minute: 126,
        gaps_over_half_second: 1,
        speech_seconds: 10.8,
        transcript_similarity: 0.92,
      },
    };
    const nextTurns = [...mock.turns, newTurn];
    let nextPart = mock.part;
    let nextQ: Question | null = null;
    let nextStatus: SpeakingState["status"] = "active";
    if (mock.part === 1 && nextTurns.length < 2) {
      nextQ = { id: `${topic.id}:p1:2`, part: 1, prompt: topic.p1[1] ?? topic.p1[0], cues: [], prepare_seconds: 0 };
    } else if (mock.part === 1) {
      nextPart = 2;
      nextQ = { id: `${topic.id}:p2:1`, part: 2, prompt: topic.p2, cues: topic.cues, prepare_seconds: 60 };
    } else if (mock.part === 2) {
      nextPart = 3;
      nextQ = { id: `${topic.id}:p3:1`, part: 3, prompt: topic.p3[0], cues: [], prepare_seconds: 0 };
    } else {
      nextStatus = "ready";
      nextQ = null;
    }
    state.speakingMock = {
      ...mock,
      part: nextPart,
      revision: mock.revision + 1,
      status: nextStatus,
      question: nextQ,
      question_since: Date.now() / 1000,
      turns: nextTurns,
    };
    persist();
    return jsonRes(state.speakingMock);
  }
  if (normalized === "/api/v1/speaking/resume" && method === "POST") {
    return jsonRes(state.speakingMock);
  }
  if (normalized === "/api/v1/speaking/discard" && method === "POST") {
    state.speakingMock = null;
    persist();
    return jsonRes(undefined, 204);
  }
  if (
    (normalized === "/api/v1/speaking/evaluate" ||
      normalized === "/api/v1/speaking/assess" ||
      normalized === "/api/v1/speaking/assess-part") &&
    method === "POST"
  ) {
    if (!state.identity && state.guestTrial.speaking >= 3) {
      return errorRes(429, "guest_trial_exhausted", "Bạn đã dùng hết 3 lượt chấm thử Speaking.");
    }
    const body = init?.body instanceof FormData ? null : readJsonBody(init);
    const mode: "practice" | "mock" | "room" = normalized.endsWith("/evaluate") ? "mock" : "practice";
    const gradingMode: "single" | "panel" = body?.grading_mode === "panel" ? "panel" : "single";
    const turns: Turn[] =
      mode === "mock" && state.speakingMock?.turns.length
        ? state.speakingMock.turns
        : [
            {
              id: 1,
              part: 1,
              question: "Practice question",
              transcript: "I enjoy learning practical skills with structured daily practice and feedback.",
              audio: {
                seconds: 10.2,
                words_per_minute: 124,
                gaps_over_half_second: 1,
                speech_seconds: 9.0,
                transcript_similarity: 0.93,
              },
            },
          ];
    const assess = buildMockSpeakingAssessment(turns, mode, turns[0]?.part ?? 1, "Speaking Demo", 7.0, gradingMode);
    if (!state.identity) {
      state.guestTrial.speaking += 1;
    } else {
      state.speakingHistory.unshift({
        entry: { ...assess.attempt!, run_id: assess.run_id, overall: assess.overall },
        assessment: assess,
      });
    }
    if (mode === "mock" && state.speakingMock) {
      state.speakingMock = { ...state.speakingMock, status: "scored", result: assess };
    }
    persist();
    return buildNdjsonSpeakingResponse(assess);
  }
  if (normalized === "/api/v1/speaking/history" && method === "GET") {
    const authErr = requireLearnerOrTeacher();
    if (authErr) return authErr;
    const page: HistoryPage = {
      entries: state.speakingHistory.map((h) => h.entry),
      total: state.speakingHistory.length,
      mock_total: state.speakingHistory.filter((h) => h.entry.mode === "mock").length,
      summaries: [],
    };
    return jsonRes(page);
  }
  const spkHistMatch = normalized.match(/^\/api\/v1\/speaking\/history\/([^/]+)$/);
  if (spkHistMatch && method === "GET") {
    const runId = decodeURIComponent(spkHistMatch[1]);
    const found = state.speakingHistory.find((h) => h.entry.run_id === runId);
    if (!found) return errorRes(404, "NOT_FOUND", "Không tìm thấy kết quả Speaking.");
    return jsonRes(found.assessment);
  }
  if (normalized === "/api/v1/speaking/results/discard" && method === "POST") {
    return jsonRes(undefined, 204);
  }
  if (normalized === "/api/v1/speaking/reporting/classes" && method === "GET") {
    return jsonRes({ classes: ["IELTS-Demo-A1"], review_available: true, class_required: false });
  }
  if (normalized === "/api/v1/speaking/reporting/publish" && method === "POST") {
    const subId = `sub-spk-${Date.now()}`;
    return jsonRes({ submission_id: subId });
  }

  // --- Vocabulary ---
  if (normalized === "/api/v1/vocabulary/stats" && method === "GET") {
    return jsonRes(computeVocabStats());
  }
  if (normalized === "/api/v1/vocabulary/cards" && method === "GET") {
    return jsonRes({ cards: state.vocabCards });
  }
  if (normalized === "/api/v1/vocabulary/privacy" && method === "GET") {
    const privacy: Privacy = {
      retention_days: 365,
      scope: "Thẻ từ vựng và lịch sử ôn tập trên trình duyệt",
      location: "Demo Local Storage",
      trace: "masked",
    };
    return jsonRes(privacy);
  }
  if (normalized === "/api/v1/vocabulary/topic-words" && method === "GET") {
    return jsonRes({
      words: state.vocabSenses.map((s) => ({ word: s.word, topic: s.topic })),
    });
  }
  if (normalized === "/api/v1/vocabulary/catalog/search" && method === "POST") {
    const body = readJsonBody(init);
    const q = String(body.q ?? "")
      .trim()
      .toLowerCase();
    const senses = q
      ? state.vocabSenses.filter(
          (s) =>
            s.word.toLowerCase().includes(q) ||
            s.definition_vi.toLowerCase().includes(q) ||
            s.topic.toLowerCase().includes(q),
        )
      : state.vocabSenses;
    return jsonRes({ senses });
  }
  if (normalized === "/api/v1/vocabulary/dictionary" && method === "GET") {
    const q = (parsed.searchParams.get("q") ?? "").trim().toLowerCase();
    const matched = state.vocabSenses.find((s) => s.word.toLowerCase() === q);
    const lookup: DictionaryLookup = matched
      ? {
          word: matched.word,
          corrected_from: "",
          entries: [{ pos: matched.pos, definition_en: matched.definition_en, example: matched.example }],
          ipa: matched.ipa_uk,
          audio_uk: null,
          audio_us: null,
          source: { url: "https://dictionary.cambridge.org/", license: "Demo Lookup" },
        }
      : {
          word: q || "example",
          corrected_from: "",
          entries: q
            ? [
                {
                  pos: "noun / verb",
                  definition_en: `Academic usage entry for "${q}" in IELTS context.`,
                  example: `Using "${q}" accurately improves lexical precision in formal essays.`,
                },
              ]
            : [],
          ipa: q ? "/ˈsæm.pəl/" : null,
          audio_uk: null,
          audio_us: null,
          source: q ? { url: "https://dictionaryapi.dev/", license: "Demo Lookup" } : null,
        };
    return jsonRes(lookup);
  }
  if (normalized === "/api/v1/vocabulary/draft" && method === "POST") {
    const body = readJsonBody(init);
    const word = String(body.word ?? "academic").trim() || "academic";
    const found = state.vocabSenses.find((s) => s.word.toLowerCase() === word.toLowerCase());
    const draft: DictionaryDraft = {
      draft: {
        word,
        pos: found?.pos ?? "verb",
        definition_en: found?.definition_en ?? `Academic usage of "${word}".`,
        definition_vi: found?.definition_vi ?? `Nghĩa tiếng Việt minh họa cho "${word}"`,
        example: found?.example ?? `This ${word} approach supports sustainable urban development.`,
        collocation: found?.collocations[0] ?? `${word} strategy`,
        topic: found?.topic ?? "General Academic",
      },
      dictionary: { url: "https://dictionaryapi.dev/", license: "Demo Lookup" },
    };
    return jsonRes(draft);
  }
  if (normalized === "/api/v1/vocabulary/catalog/custom" && method === "POST") {
    const body = readJsonBody(init);
    const word = String(body.word ?? "custom").trim();
    const existing = state.vocabSenses.find((s) => s.word.toLowerCase() === word.toLowerCase());
    if (existing) return jsonRes(existing);
    const created: Sense = {
      sense_id: `sense-custom-${Date.now()}`,
      entry_id: `entry-${Date.now()}`,
      word,
      pos: String(body.pos ?? "noun"),
      topic: String(body.topic ?? "General"),
      definition_en: String(body.definition_en ?? ""),
      definition_vi: String(body.definition_vi ?? ""),
      example: String(body.example ?? ""),
      target: word,
      collocations: body.collocation ? [String(body.collocation)] : [],
      family: [],
      synonyms: [],
      antonyms: [],
      cefr: "B2",
      ipa_uk: null,
      ipa_us: null,
      source: "Tự thêm",
      license: "project-authored",
      forms: [word],
    };
    state.vocabSenses.push(created);
    persist();
    return jsonRes(created);
  }
  if (normalized === "/api/v1/vocabulary/add" && method === "POST") {
    const body = readJsonBody(init);
    const senseId = String(body.sense_id ?? "");
    const existing = state.vocabCards.find((c) => c.sense_id === senseId);
    if (existing) {
      return errorRes(409, "DUPLICATE_CARD", "Từ này đã có trong sổ tay của bạn.");
    }
    const sense = state.vocabSenses.find((s) => s.sense_id === senseId) ?? state.vocabSenses[0];
    const card: Card = {
      card_id: `card-${Date.now()}`,
      sense_id: sense.sense_id,
      sense,
      due_date: dateOnly(0),
      paused: 0,
      note: "",
      status: "learning",
      version: 1,
      source_context: String(body.source_context ?? sense.example),
      fail_count: 0,
      is_leech: false,
      repetition: 0,
    };
    state.vocabCards.unshift(card);
    persist();
    return jsonRes(card);
  }
  const vocabManageMatch = normalized.match(/^\/api\/v1\/vocabulary\/cards\/([^/]+)\/manage$/);
  if (vocabManageMatch && method === "POST") {
    const cardId = decodeURIComponent(vocabManageMatch[1]);
    const body = readJsonBody(init);
    const card = state.vocabCards.find((c) => c.card_id === cardId);
    if (!card) return errorRes(404, "CARD_NOT_FOUND", "Không tìm thấy thẻ.");
    if (body.action === "pause") card.paused = 1;
    if (body.action === "resume") card.paused = 0;
    if (body.action === "delete") state.vocabCards = state.vocabCards.filter((c) => c.card_id !== cardId);
    if (typeof body.note === "string") card.note = body.note;
    persist();
    return jsonRes({ card });
  }
  if (normalized === "/api/v1/vocabulary/instant" && method === "POST") {
    const body = readJsonBody(init);
    const answer = String(body.answer ?? "")
      .trim()
      .toLowerCase();
    const expected = String(body.expected ?? "")
      .trim()
      .toLowerCase();
    const correct = Boolean(expected) && answer === expected;
    const result: InstantResult = {
      label: correct ? "Chính xác" : "Chưa khớp",
      message: correct ? "Khớp chính xác với từ mục tiêu." : `Từ đúng là "${expected}".`,
      expected,
      applies_on_save: true,
      outcome: correct ? "remembered" : "again",
      projected_due: dateOnly(correct ? 3 : 1),
    };
    return jsonRes(result);
  }
  if (normalized === "/api/v1/vocabulary/sessions" && method === "POST") {
    const body = readJsonBody(init);
    const limit = typeof body.limit === "number" ? body.limit : 5;
    const mode = typeof body.mode === "string" ? body.mode : "recall";
    const cards = state.vocabCards.filter((c) => !c.paused).slice(0, Math.max(1, limit));
    const sid = `vocab-sess-${Date.now()}`;
    const sess: VocabSession = {
      session_id: sid,
      status: cards.length ? "active" : "completed",
      cursor: 0,
      total: cards.length,
      mode,
      results: [],
      challenge: cards[0] ? makeVocabChallenge(cards[0], mode) : null,
    };
    state.vocabSessions[sid] = sess;
    persist();
    return jsonRes(sess);
  }
  const vocabSessAnswerMatch = normalized.match(/^\/api\/v1\/vocabulary\/sessions\/([^/]+)\/answer$/);
  if (vocabSessAnswerMatch && method === "POST") {
    const sid = decodeURIComponent(vocabSessAnswerMatch[1]);
    const sess = state.vocabSessions[sid];
    if (!sess) return errorRes(404, "SESSION_NOT_FOUND", "Không tìm thấy phiên ôn.");
    const body = readJsonBody(init);
    const action = String(body.action ?? "answer");
    const activeCards = state.vocabCards.filter((c) => !c.paused);
    const currentCard = activeCards[sess.cursor] ?? activeCards[0];
    if (!currentCard || !sess.challenge) {
      sess.status = "completed";
      sess.challenge = null;
      persist();
      return jsonRes({ session: sess, feedback: null });
    }
    if (action === "hint") {
      sess.challenge = { ...sess.challenge, hinted: true };
      persist();
      return jsonRes({ session: sess, feedback: null });
    }
    if (action === "reveal") {
      sess.challenge = { ...sess.challenge, revealed: true };
      persist();
      return jsonRes({ session: sess, feedback: null });
    }
    const userAns = String(body.answer ?? "")
      .trim()
      .toLowerCase();
    const expected = currentCard.sense.word.toLowerCase();
    const correct = action !== "skip" && userAns === expected;
    const fb: VocabFeedback = {
      label: correct ? "Nhớ tốt" : action === "skip" ? "Đã bỏ qua" : "Cần ôn lại",
      grade: correct ? 4 : 2,
      message: correct
        ? "Tuyệt vời! Lịch ôn tiếp theo đã được giãn cách theo SM-2."
        : `Đáp án đúng: ${currentCard.sense.word}.`,
      expected: currentCard.sense.word,
      word: currentCard.sense.word,
      definition_vi: currentCard.sense.definition_vi,
      example: currentCard.sense.example,
      target: currentCard.sense.target,
      due_date: dateOnly(correct ? 4 : 1),
      event_id: `ev-${Date.now()}`,
      automatic: true,
      sense_id: currentCard.sense_id,
      mode: sess.mode,
    };
    currentCard.due_date = fb.due_date;
    currentCard.repetition = (currentCard.repetition ?? 0) + 1;
    sess.results.push(fb);
    sess.cursor += 1;
    if (sess.cursor >= sess.total || sess.cursor >= activeCards.length) {
      sess.status = "completed";
      sess.challenge = null;
    } else {
      sess.challenge = makeVocabChallenge(activeCards[sess.cursor], sess.mode);
    }
    persist();
    return jsonRes({ session: sess, feedback: fb });
  }
  const vocabSessEndMatch = normalized.match(/^\/api\/v1\/vocabulary\/sessions\/([^/]+)\/end$/);
  if (vocabSessEndMatch && method === "POST") {
    const sid = decodeURIComponent(vocabSessEndMatch[1]);
    const sess = state.vocabSessions[sid];
    if (!sess) return errorRes(404, "SESSION_NOT_FOUND", "Không tìm thấy phiên ôn.");
    sess.status = "ended";
    sess.challenge = null;
    persist();
    return jsonRes(sess);
  }
  const vocabSessGetMatch = normalized.match(/^\/api\/v1\/vocabulary\/sessions\/([^/]+)$/);
  if (vocabSessGetMatch && method === "GET") {
    const sid = decodeURIComponent(vocabSessGetMatch[1]);
    const sess = state.vocabSessions[sid];
    if (!sess) {
      const cards = state.vocabCards.filter((c) => !c.paused).slice(0, 5);
      const fallback: VocabSession = {
        session_id: sid,
        status: cards.length ? "active" : "completed",
        cursor: 0,
        total: cards.length,
        mode: "recall",
        results: [],
        challenge: cards[0] ? makeVocabChallenge(cards[0]) : null,
      };
      state.vocabSessions[sid] = fallback;
      persist();
      return jsonRes(fallback);
    }
    return jsonRes(sess);
  }
  if (normalized === "/api/v1/vocabulary/coach/runs/pending" && method === "GET") {
    const run = state.vocabPendingCoachRunId ? (state.vocabCoachRuns[state.vocabPendingCoachRunId] ?? null) : null;
    return jsonRes({ run });
  }
  if (normalized === "/api/v1/vocabulary/coach/runs" && method === "POST") {
    const runId = `coach-${Date.now()}`;
    const proposals = state.vocabSenses.slice(0, 2).map((s) => ({
      sense_id: s.sense_id,
      word: s.word,
      definition_vi: s.definition_vi,
      topic: s.topic,
      reason: `Phù hợp để nâng độ chính xác từ vựng trong chủ đề ${s.topic}.`,
      reviewed: true,
      already_saved: state.vocabCards.some((c) => c.sense_id === s.sense_id),
    }));
    const run: CoachRun = {
      run_id: runId,
      approval_id: `apr-${runId}`,
      status: "waiting_approval",
      proposals,
      summary: "Chọn các từ bạn muốn thêm vào sổ tay ôn tập.",
    };
    state.vocabCoachRuns[runId] = run;
    state.vocabPendingCoachRunId = runId;
    persist();
    return jsonRes(run);
  }
  const coachResumeMatch = normalized.match(/^\/api\/v1\/vocabulary\/coach\/runs\/([^/]+)\/resume$/);
  if (coachResumeMatch && method === "POST") {
    const runId = decodeURIComponent(coachResumeMatch[1]);
    const body = readJsonBody(init);
    const decisions = (body.decisions as Record<string, string> | undefined) ?? {};
    const saved: { sense_id: string; due_date: string }[] = [];
    for (const [senseId, act] of Object.entries(decisions)) {
      if (act === "approve" && !state.vocabCards.some((c) => c.sense_id === senseId)) {
        const sense = state.vocabSenses.find((s) => s.sense_id === senseId);
        if (sense) {
          const due = dateOnly(0);
          state.vocabCards.unshift({
            card_id: `card-${Date.now()}-${senseId}`,
            sense_id: sense.sense_id,
            sense,
            due_date: due,
            paused: 0,
            note: "",
            status: "learning",
            version: 1,
            source_context: sense.example,
            repetition: 0,
          });
          saved.push({ sense_id: senseId, due_date: due });
        }
      }
    }
    const finished: CoachRun = {
      ...(state.vocabCoachRuns[runId] ?? { run_id: runId }),
      status: "completed",
      saved,
      message: saved.length ? `Đã lưu ${saved.length} thẻ vào sổ tay.` : "Đã đóng đề xuất.",
    };
    state.vocabCoachRuns[runId] = finished;
    state.vocabPendingCoachRunId = null;
    persist();
    return jsonRes(finished);
  }
  if (normalized === "/api/v1/vocabulary/learner-data/erase" && method === "POST") {
    const count = state.vocabCards.length;
    state.vocabCards = [];
    state.vocabSessions = {};
    persist();
    return jsonRes({ cards: count, reviews: 0 });
  }
  if (normalized === "/api/v1/vocabulary/reports" && method === "POST") {
    return jsonRes({ status: "recorded" });
  }

  // --- Study ---
  if (normalized === "/api/v1/study" && method === "GET") {
    return jsonRes(state.studySnapshot);
  }
  if (normalized === "/api/v1/study/goal" && method === "POST") {
    const body = readJsonBody(init);
    state.studySnapshot.goal = { ...(state.studySnapshot.goal ?? {}), ...(body as StudyGoal) };
    state.studySnapshot.revision += 1;
    persist();
    return jsonRes(state.studySnapshot);
  }
  if (normalized === "/api/v1/study/proposals" && method === "POST") {
    const week = weekMondayIso();
    const proposalId = `prop-${Date.now()}`;
    const newAct: Activity = {
      id: `act-prop-${Date.now()}`,
      date: dateOnly(1),
      week,
      minutes: 25,
      title: "Luyện Task 2: Mở rộng luận điểm phản biện",
      link: "/study/learn/act-1",
      status: "planned",
      format: "practice",
    };
    const prop: Plan = {
      id: proposalId,
      status: "proposed",
      needs_review: true,
      reason: "Đề xuất điều chỉnh nhẹ nhịp luyện dựa trên quỹ thời gian hiện tại.",
      activities: [newAct],
      priorities: ["Task Response", "Coherence & Cohesion"],
    };
    state.studySnapshot.plans = [prop, ...state.studySnapshot.plans.filter((p) => p.status !== "proposed")];
    state.studySnapshot.revision += 1;
    persist();
    return jsonRes(state.studySnapshot);
  }
  const planDecisionMatch = normalized.match(/^\/api\/v1\/study\/plans\/([^/]+)\/decision$/);
  if (planDecisionMatch && method === "POST") {
    const planId = decodeURIComponent(planDecisionMatch[1]);
    const body = readJsonBody(init);
    const decision = String(body.decision ?? "approve");
    const target = state.studySnapshot.plans.find((p) => p.id === planId);
    if (target) {
      if (decision === "approve" || decision === "accept") {
        target.status = "active";
        target.needs_review = false;
        state.studySnapshot.ledger.push(...target.activities);
      } else {
        target.status = "rejected";
        target.needs_review = false;
      }
      state.studySnapshot.revision += 1;
      persist();
    }
    return jsonRes(state.studySnapshot);
  }
  const studyActRescheduleMatch = normalized.match(/^\/api\/v1\/study\/activities\/([^/]+)\/reschedule$/);
  if (studyActRescheduleMatch && method === "POST") {
    const actId = decodeURIComponent(studyActRescheduleMatch[1]);
    const body = readJsonBody(init);
    const act = state.studySnapshot.ledger.find((a) => a.id === actId);
    if (act && typeof body.date === "string") {
      act.date = body.date;
      state.studySnapshot.revision += 1;
      persist();
    }
    return jsonRes(state.studySnapshot);
  }
  const studyActMatch = normalized.match(/^\/api\/v1\/study\/activities\/([^/]+)$/);
  if (studyActMatch && method === "POST") {
    const actId = decodeURIComponent(studyActMatch[1]);
    const body = readJsonBody(init);
    const act = state.studySnapshot.ledger.find((a) => a.id === actId);
    if (act && typeof body.status === "string") {
      act.status = body.status;
      if (state.studyLessons[actId]) state.studyLessons[actId].status = body.status;
      state.studySnapshot.revision += 1;
      persist();
    }
    return jsonRes(state.studySnapshot);
  }
  const memEditMatch = normalized.match(/^\/api\/v1\/study\/memories\/([^/]+)\/edit$/);
  if (memEditMatch && method === "POST") {
    const memId = decodeURIComponent(memEditMatch[1]);
    const body = readJsonBody(init);
    const mem = state.studySnapshot.memories.find((m) => m.id === memId);
    if (mem) {
      if (typeof body.note === "string") mem.note = body.note;
      if (typeof body.status === "string") mem.status = body.status;
      if (typeof body.disputed === "boolean") mem.disputed = body.disputed;
      state.studySnapshot.revision += 1;
      persist();
    }
    return jsonRes(state.studySnapshot);
  }
  const memDelMatch = normalized.match(/^\/api\/v1\/study\/memories\/([^/]+)\/delete$/);
  if (memDelMatch && method === "POST") {
    const memId = decodeURIComponent(memDelMatch[1]);
    state.studySnapshot.memories = state.studySnapshot.memories.filter((m) => m.id !== memId);
    state.studySnapshot.revision += 1;
    persist();
    return jsonRes(state.studySnapshot);
  }
  if (normalized === "/api/v1/study/sync-writing" || normalized === "/api/v1/study/export") {
    return jsonRes(state.studySnapshot);
  }
  if (normalized === "/api/v1/study/srs-status" && method === "GET") {
    const vStats = computeVocabStats();
    return jsonRes({
      total_cards: vStats.total,
      active_cards: vStats.total - vStats.paused,
      paused_cards: vStats.paused,
      due_cards: vStats.due,
      next_due_date: dateOnly(0),
      due_not_in_plan: 0,
      plan_needs_review: false,
      sessions: state.studySnapshot.ledger
        .filter((a) => a.format === "vocabulary")
        .map((a) => ({
          id: a.id,
          title: a.title,
          date: a.date,
          week: a.week,
          status: a.status,
          card_count: a.srs_card_ids?.length ?? 2,
        })),
    });
  }
  if (normalized === "/api/v1/study/suggestions" && method === "GET") {
    const suggestions: StudySuggestion[] = [
      {
        id: "sug-1",
        title: "Luyện Task 1: Biểu đồ đường Riverton Commuters",
        kind: "resource",
        reason: "Bổ sung kỹ năng mô tả xu hướng và chọn số liệu nổi bật.",
        href: "/writing/ai-task1-01",
      },
    ];
    return jsonRes({ suggestions });
  }
  const resAddMatch = normalized.match(/^\/api\/v1\/study\/resources\/([^/]+)$/);
  if (resAddMatch && method === "POST") {
    return jsonRes({ activity_id: "act-1", href: "/writing/ai-task1-01" });
  }
  const studySrcMatch = normalized.match(/^\/api\/v1\/study\/sources\/([^/]+)$/);
  if (studySrcMatch && method === "GET") {
    const src: StudySource = {
      id: decodeURIComponent(studySrcMatch[1]),
      essay:
        state.submissionDetails["sub-w-1"]?.content?.writing_input?.essay ?? "Sample IELTS essay paragraph for review.",
      assessment: { corrections: state.submissionDetails["sub-w-1"]?.corrections ?? [] },
    };
    return jsonRes(src);
  }
  const learnActionMatch = normalized.match(/^\/api\/v1\/study\/learning\/([^/]+)\/(launch|draft|submit|check-focus)$/);
  if (learnActionMatch && method === "POST") {
    const actId = decodeURIComponent(learnActionMatch[1]);
    const op = learnActionMatch[2];
    const lesson = state.studyLessons[actId];
    if (!lesson) return errorRes(404, "LESSON_NOT_FOUND", "Không tìm thấy buổi học.");
    const body = readJsonBody(init);
    if (op === "launch") {
      lesson.status = "active";
      lesson.revision += 1;
    } else if (op === "draft") {
      lesson.draft = String(body.answer ?? "");
      lesson.version += 1;
    } else if (op === "submit") {
      lesson.draft = String(body.answer ?? lesson.draft);
      lesson.status = "completed";
      lesson.version += 1;
      lesson.feedback = {
        summary: "Đoạn viết bám sát mục tiêu sửa lỗi liên kết và dùng được collocation phù hợp.",
        next_step: "Chuyển sang hoạt động ôn từ vựng hoặc luyện Speaking tiếp theo.",
        addresses_task: true,
        product_met: true,
        focus_outcome: "achieved",
        disclaimer: DISCLAIMER,
      };
      const act = state.studySnapshot.ledger.find((a) => a.id === actId);
      if (act) act.status = "completed";
    } else if (op === "check-focus") {
      lesson.focus_feedback = {
        summary: "Đã kiểm tra tiến độ trọng tâm: đoạn nháp có câu chủ đề rõ.",
        focus_outcome: "on_track",
      };
    }
    persist();
    return jsonRes(lesson);
  }
  const learnGetMatch = normalized.match(/^\/api\/v1\/study\/learning\/([^/]+)$/);
  if (learnGetMatch && method === "GET") {
    const actId = decodeURIComponent(learnGetMatch[1]);
    const lesson = state.studyLessons[actId];
    if (!lesson) return errorRes(404, "LESSON_NOT_FOUND", "Không tìm thấy buổi học.");
    return jsonRes(lesson);
  }
  if (normalized === "/api/v1/study/learner-data/erase" && method === "POST") {
    state.studySnapshot.memories = [];
    state.studySnapshot.plans = [];
    state.studySnapshot.ledger = [];
    persist();
    return jsonRes(state.studySnapshot);
  }

  // --- Reporting & Teacher Portal ---
  if (normalized === "/api/v1/reports/weekly" && method === "GET") {
    const weekStart = parsed.searchParams.get("week_start") ?? weekMondayIso();
    return jsonRes(buildWeeklyReport(weekStart));
  }
  if (normalized === "/api/v1/reports/study-overview" && method === "GET") {
    const weekStart = parsed.searchParams.get("week_start") ?? weekMondayIso();
    const start = new Date(`${weekStart}T00:00:00`);
    const secs = [1800, 900, 2400, 0, 1500, 2100, 600];
    const days = secs.map((seconds, idx) => {
      const d = new Date(start);
      d.setDate(start.getDate() + idx);
      return { date: d.toISOString().slice(0, 10), seconds };
    });
    return jsonRes({ days, measured: state.submissions.length, missing: 0 });
  }
  if (normalized === "/api/v1/reports/submissions" && method === "GET") {
    const skillFilter = parsed.searchParams.get("skill");
    const items = skillFilter ? state.submissions.filter((s) => s.skill === skillFilter) : state.submissions;
    const page: LearnerSubmissionPage = { items, next_cursor: null };
    return jsonRes(page);
  }
  const subDetailMatch = normalized.match(/^\/api\/v1\/submissions\/([^/]+)\/detail$/);
  if (subDetailMatch && method === "GET") {
    const id = decodeURIComponent(subDetailMatch[1]);
    const detail = state.submissionDetails[id];
    if (!detail) return errorRes(404, "SUBMISSION_NOT_FOUND", "Không tìm thấy bài nộp.");
    return jsonRes(detail);
  }
  if (normalized === "/api/v1/submissions/writing-review" && method === "POST") {
    const body = readJsonBody(init);
    const revId = `rev-direct-${Date.now()}`;
    const subId = `sub-direct-${Date.now()}`;
    const prompt = String(body.prompt ?? "");
    const essay = String(body.essay ?? "");
    const taskType = body.task_type === "task1" ? "task1" : "task2";
    state.submissions.unshift({
      submission_id: subId,
      skill: "writing",
      task_type: taskType,
      task_label: taskType === "task1" ? "Writing Task 1" : "Writing Task 2",
      title: prompt.slice(0, 60) || "Bài gửi giáo viên",
      submitted_at: isoNow(),
      processing_status: "awaiting_teacher",
      overall_band: null,
      score_source: null,
    });
    state.submissionDetails[subId] = {
      skill: "writing",
      task_type: taskType,
      submitted_at: isoNow(),
      status: "pending_review",
      under_review: true,
      content: { writing_input: { prompt, essay } },
      criteria: null,
      comments: null,
      word_count: essay.trim().split(/\s+/).filter(Boolean).length,
      selected_revision: null,
      score_history: [],
    };
    state.reviews[revId] = {
      review_id: revId,
      assessment_id: `assess-${subId}`,
      learner_id: state.identity?.actor_id ?? "learner-demo",
      submission_id: subId,
      skill: "writing",
      status: "pending_review",
      revision: 1,
      reasons_json: JSON.stringify(["direct_teacher_submission"]),
      task_type: taskType,
      assessed_at: isoNow(),
      queue_band: null,
      policy_version: "mock-policy-v1",
      overall_band: null,
      criteria_json: "{}",
      not_assessed: [],
      direct_writing_review: true,
      source_snapshot: { writing_input: { prompt, essay } },
      decision: null,
      publication: null,
    };
    persist();
    return jsonRes({ submission_id: subId, review_id: revId, status: "pending_review" });
  }
  if (normalized === "/api/v1/reports/panel-submission" && method === "GET") {
    const runId = parsed.searchParams.get("run_id") ?? "";
    const subId = state.panelSubmissionMap[runId] ?? state.submissions[0]?.submission_id;
    if (!subId) return errorRes(404, "NOT_FOUND", "Chưa có bài trong báo cáo.");
    return jsonRes({ submission_id: subId });
  }
  if (normalized === "/api/v1/reports/ask" && method === "POST") {
    const body = readJsonBody(init);
    const question = String(body.question ?? "");
    const weekStart = String(body.week_start ?? weekMondayIso());
    const goalBand = state.studySnapshot.goal?.target_band ?? 7.0;
    const pendingCount = Object.values(state.reviews).filter((r) => r.status === "pending_review").length;
    const isTeacher = state.identity?.role === "teacher";
    const lines = isTeacher
      ? [
          `Hiện có ${pendingCount} bài đang chờ trong hàng đợi duyệt điểm.`,
          "Bạn có thể mở hàng đợi để xem chi tiết từng bài và xác nhận hoặc điều chỉnh band.",
        ]
      : [
          `Mục tiêu hiện tại của bạn là Band ${goalBand.toFixed(1)}, điểm Writing gần nhất đạt 6.5 (còn cách 0.5 band).`,
          `Dựa trên bài gần nhất (${question || "tổng hợp tuần"}), tiêu chí nên ưu tiên tiếp theo là Coherence & Cohesion.`,
        ];
    return jsonRes({
      status: "answered",
      week_start: weekStart,
      timezone: "Asia/Ho_Chi_Minh",
      lines,
      evidence: [
        {
          ref: "W1",
          submission_id: state.submissions[0]?.submission_id ?? "sub-w-1",
          assessment_id: "run-writing-demo-1",
          score_source: "ai_estimate",
          skill: "writing",
          criterion: "CC",
          band: 6.5,
          task_type: "task2",
          review_id: isTeacher ? "rev-demo-1" : null,
        },
      ],
      recommendations: isTeacher
        ? []
        : [
            {
              evidence_ref: "W1",
              exercise: "Luyện viết lại đoạn thân bài tập trung vào câu chủ đề.",
              minutes: 25,
              plan_suggestion: {
                source: "chat",
                skill: "writing",
                target_week: weekStart,
                exercise: "practice",
                signature: "mock-chat-rec-1",
              },
            },
          ],
    });
  }
  if (normalized === "/api/v1/reports/plan-suggestions" && method === "POST") {
    return jsonRes({ proposal_id: "prop-demo-1", activity_id: "act-1" });
  }
  if (normalized === "/api/v1/reviews/requests") {
    if (method === "GET") {
      const assessId = parsed.searchParams.get("assessment_id") ?? "";
      const rec = state.writingRuns[assessId];
      const status = rec?.rereviewStatus ?? "not_requested";
      return jsonRes({
        review_id: status === "not_requested" ? null : `rev-${assessId}`,
        status,
      });
    }
    if (method === "POST") {
      const body = readJsonBody(init);
      const assessId = String(body.assessment_id ?? "");
      if (state.writingRuns[assessId]) {
        state.writingRuns[assessId].rereviewStatus = "pending_review";
      }
      persist();
      return jsonRes({ review_id: `rev-${assessId}`, status: "pending_review" });
    }
  }
  if (normalized === "/api/v1/teacher/approval-queue" && method === "GET") {
    const items: QueueItem[] = Object.values(state.reviews).map((r) => ({
      review_id: r.review_id,
      assessment_id: r.assessment_id,
      learner_id: r.learner_id,
      submission_id: r.submission_id,
      skill: r.skill,
      status: r.status,
      revision: r.revision,
      reasons_json: r.reasons_json,
      task_type: r.task_type,
      assessed_at: r.assessed_at,
      queue_band: r.queue_band,
    }));
    const page: Page<QueueItem> = { items, next_cursor: null };
    return jsonRes(page);
  }
  const teacherRevMatch = normalized.match(/^\/api\/v1\/teacher\/reviews\/([^/]+)$/);
  if (teacherRevMatch && method === "GET") {
    const id = decodeURIComponent(teacherRevMatch[1]);
    const rev = state.reviews[id];
    if (!rev) return errorRes(404, "REVIEW_NOT_FOUND", "Không tìm thấy hồ sơ duyệt.");
    return jsonRes(rev);
  }
  if (normalized === "/api/v1/teacher/action" && method === "POST") {
    const body = readJsonBody(init) as unknown as DecisionBody;
    const rev = state.reviews[body.review_id];
    if (!rev) return errorRes(404, "REVIEW_NOT_FOUND", "Không tìm thấy hồ sơ duyệt.");
    const decisionId = `dec-${Date.now()}`;
    const replacement = body.replacement_criteria ?? null;
    const effective =
      replacement && Object.values(replacement).length > 0
        ? roundHalfBand(Object.values(replacement).reduce((s, n) => s + n, 0) / Object.values(replacement).length)
        : (rev.overall_band ?? 6.5);
    rev.status = body.action === "reject" ? "kept_ai" : "published_teacher";
    rev.revision += 1;
    rev.overall_band = effective;
    rev.decision = {
      decision_id: decisionId,
      action: body.action,
      reason: body.reason,
      replacement_json: replacement ? JSON.stringify(replacement) : null,
      created_at: isoNow(),
    };
    rev.publication = {
      assessment_id: rev.assessment_id,
      decision_id: decisionId,
      effective_score: effective,
      score_source: body.action === "reject" ? "ai_estimate" : "teacher_approved",
    };
    const sub = state.submissions.find((s) => s.submission_id === rev.submission_id);
    if (sub) {
      sub.overall_band = effective;
      sub.processing_status = "completed";
      sub.score_source = rev.publication.score_source;
    }
    const subDetail = state.submissionDetails[rev.submission_id];
    if (subDetail) {
      subDetail.status = "published";
      subDetail.under_review = false;
      subDetail.overall_band = effective;
      subDetail.score_source = rev.publication.score_source;
      const nextRev = subDetail.score_history.length + 1;
      subDetail.selected_revision = nextRev;
      subDetail.score_history.push({
        revision: nextRev,
        overall_band: effective,
        score_source: rev.publication.score_source,
        published_at: isoNow(),
      });
    }
    state.auditLogs.unshift({
      audit_id: `aud-${Date.now()}`,
      actor_id: state.identity?.actor_id ?? "teacher-demo",
      action: `teacher_${body.action}`,
      target_type: "review",
      target_id: rev.review_id,
      at: isoNow(),
      old_value_json: JSON.stringify({ status: "pending_review" }),
      new_value_json: JSON.stringify({
        status: rev.status,
        effective_score: effective,
        ...(replacement ? { replacement: { overall_band: effective, criteria: replacement } } : {}),
      }),
      learner_id: rev.learner_id,
      submission_id: rev.submission_id,
      decision_reason: body.reason,
    });
    persist();
    const receipt: DecisionReceipt = {
      decision_id: decisionId,
      review_id: rev.review_id,
      revision: rev.revision,
      status: "resume_pending",
    };
    return jsonRes(receipt);
  }
  if (normalized === "/api/v1/teacher/audit-logs" && method === "GET") {
    const page: Page<AuditEntry> = { items: state.auditLogs, next_cursor: null };
    return jsonRes(page);
  }

  return errorRes(404, "MOCK_NOT_FOUND", `Mock API chưa hỗ trợ ${method} ${normalized}.`);
}

let installed = false;

export function installMockApi(): void {
  if (installed || typeof window === "undefined") return;
  if (import.meta.env.VITE_MOCK_API === "false") return;
  installed = true;

  const nativeFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const mocked = await handleMockRequest(input, init);
    if (mocked !== null) return mocked;
    return nativeFetch(input, init);
  };
}
