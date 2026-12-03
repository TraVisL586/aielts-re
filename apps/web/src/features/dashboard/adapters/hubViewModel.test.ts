import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../../services/http";
import * as reportingService from "../../../services/reportingService";
import { speakingApi, type HistoryPage, type SpeakingState } from "../../../services/speakingService";
import * as studyService from "../../../services/studyService";
import * as vocabService from "../../../services/vocabularyService";
import {
  activityHref,
  buildAcePrompts,
  buildHubLearnerViewModel,
  clearHubViewModelCache,
  loadHubLearnerViewModel,
} from "./hubViewModel";

function makeStudySnapshot(overrides: Partial<studyService.StudySnapshot> = {}): studyService.StudySnapshot {
  return {
    revision: 3,
    context: 1,
    goal: {
      target_band: 7.0,
      exam_date: "2027-02-01",
      weekly_minutes: 300,
    },
    memories: [
      {
        id: "mem-1",
        kind: "writing",
        weakness: "Liên kết đoạn văn",
        status: "active",
        count: 2,
        first_seen: "2026-11-20",
        last_seen: "2026-11-28",
        disputed: false,
        note: "",
        evidence: [],
      },
    ],
    plans: [
      {
        id: "plan-1",
        status: "applied",
        needs_review: false,
        reason: "",
        priorities: ["mem-1"],
        activities: [
          {
            id: "act-done",
            date: "2026-11-30",
            week: "2026-11-30",
            minutes: 20,
            title: "Ôn cụm từ học thuật",
            link: "/vocabulary",
            format: "vocabulary",
            status: "completed",
          },
          {
            id: "act-wip",
            date: "2026-12-01",
            week: "2026-11-30",
            minutes: 25,
            title: "Viết Task 2 về giáo dục",
            link: "/writing",
            format: "essay",
            status: "in_progress",
          },
          {
            id: "act-next",
            date: "2026-12-02",
            week: "2026-11-30",
            minutes: 15,
            title: "Luyện Speaking Part 2",
            link: "/speaking",
            format: "speaking",
            status: "planned",
          },
          {
            id: "act-drill",
            date: "2026-12-03",
            week: "2026-11-30",
            minutes: 15,
            title: "Chữa lỗi liên kết câu",
            link: "/writing",
            format: "practice",
            status: "planned",
          },
        ],
      },
    ],
    ledger: [],
    pending_sources: 0,
    today: "2026-12-01",
    disclaimer: "Điểm ước lượng",
    ...overrides,
  };
}

function makeVocabStats(overrides: Partial<vocabService.Stats> = {}): vocabService.Stats {
  return {
    active_session_id: "sess-v1",
    total: 48,
    due: 6,
    overdue: 2,
    paused: 0,
    total_reviews: 40,
    retention: 0.85,
    streak_days: 5,
    ...overrides,
  };
}

function makeVocabSession(overrides: Partial<vocabService.Session> = {}): vocabService.Session {
  return {
    session_id: "sess-v1",
    status: "active",
    cursor: 2,
    total: 6,
    mode: "recall",
    results: [{} as vocabService.Feedback, {} as vocabService.Feedback],
    challenge: null,
    ...overrides,
  };
}

function makeSpeakingMock(overrides: Partial<SpeakingState> = {}): SpeakingState {
  return {
    id: "mock-1",
    part: 2,
    revision: 2,
    status: "active",
    question: null,
    question_since: 1796000000,
    turns: [{ id: 1, part: 1, question: "Q1", transcript: "A1", audio: null }],
    hint: null,
    result: null,
    ...overrides,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  clearHubViewModelCache();
});

describe("buildHubLearnerViewModel", () => {
  it("dựng đủ primaryAction, continueItems (tối đa 4), priorityStation, stationStatus và acePrompts khi đủ dữ liệu", () => {
    const vm = buildHubLearnerViewModel({
      studySnapshot: makeStudySnapshot(),
      vocabStats: makeVocabStats(),
      vocabSession: makeVocabSession(),
      speakingMock: makeSpeakingMock(),
      speakingMockAvailable: true,
      speakingHistory: {
        entries: [
          {
            run_id: "spk-r1",
            topic_id: "t1",
            topic_title: "Hometown",
            mode: "practice",
            part: 1,
            started_at: 1795900000,
            finished_at: 1795900120,
            duration_seconds: 120,
            target_band: null,
            overall: 6.5,
            graded_at: 1795900130,
            grading_mode: "single",
          },
        ],
        total: 1,
        summaries: [],
      } satisfies HistoryPage,
      weeklyReport: {
        learner_id: "u1",
        timezone: "Asia/Ho_Chi_Minh",
        start_at: "2026-11-30T00:00:00Z",
        end_at: "2026-12-07T00:00:00Z",
        as_of: "2026-12-01T00:00:00Z",
        disclaimer: "",
        empty: false,
        submission_count: 2,
        activity_count: 1,
        processing_status_counts: { completed: 1, awaiting_teacher: 1 },
        scored_count: { writing: 1, speaking: 1, reading: 0, listening: 0 },
        mean_band: { writing: 6.5, speaking: 6.0, reading: null, listening: null },
        delta: { writing: 0.5, speaking: null, reading: null, listening: null },
        trend: {
          writing: [
            {
              submission_id: "sub-w0",
              assessment_id: "as-w0",
              overall_band: 6.5,
              submitted_at: "2026-11-30T10:00:00Z",
              score_source: "teacher_approved",
            },
          ],
          speaking: [],
          reading: [],
          listening: [],
        },
        plan_completion: { due: 4, completed: 1, completion_ratio: 0.25 },
        weaknesses: [
          {
            observation: "Cần tăng tính liên kết giữa các đoạn.",
            evidence: {
              ref: "w1",
              submission_id: "sub-w0",
              assessment_id: "as-w0",
              score_source: "teacher_approved",
              skill: "writing",
              criterion: "CC",
              band: 6.0,
            },
          },
        ],
        next_week_recommendations: [],
        insights: { status: "verified" },
      },
      writingSubmissions: {
        items: [
          {
            submission_id: "sub-pending",
            skill: "writing",
            task_type: "task2",
            task_label: "Task 2",
            title: "Urbanisation essay",
            submitted_at: "2026-12-01T01:30:00Z",
            processing_status: "awaiting_teacher",
            overall_band: 6.5,
            score_source: "ai_estimate",
          },
          {
            submission_id: "sub-extra",
            skill: "writing",
            task_type: "task1",
            task_label: "Task 1",
            title: "Bar chart",
            submitted_at: "2026-11-29T01:30:00Z",
            processing_status: "running",
            overall_band: null,
            score_source: null,
          },
        ],
        next_cursor: null,
      },
    });

    expect(vm.primaryAction).toEqual({
      label: "Tiếp tục: Viết Task 2 về giáo dục · 25 phút",
      href: "/writing/focus/act-wip",
      module: "writing",
      reason: "Bạn có buổi học đang làm dở trong kế hoạch.",
    });
    expect(vm.priorityStation).toBe("writing");
    expect(vm.weeklyProgressPercent).toBe(25);
    expect(vm.continueItems.length).toBeLessThanOrEqual(4);
    expect(vm.continueItems.map((i) => i.module)).toContain("speaking");
    expect(vm.continueItems.map((i) => i.module)).toContain("vocabulary");
    expect(vm.stationStatus.writing).toBe("Bài viết gần nhất đang chờ giáo viên duyệt điểm.");
    expect(vm.preview.writing.latestSubmission?.overallBand).toBeNull();
    expect(vm.stationStatus.vocabulary).toContain("6 thẻ đến hạn");
    expect(vm.stationStatus.speaking).toContain("Part 2");
    expect(vm.stationStatus.study).toContain("25%");
    expect(vm.acePrompts.some((p) => p.includes("ước lượng"))).toBe(true);
    expect(vm.acePrompts.some((p) => p.includes("tách biệt với band điểm"))).toBe(true);
    expect(vm.acePrompts.some((p) => p.includes("giáo viên duyệt điểm"))).toBe(true);
  });

  it("điều hướng activity format=practice, drill thiếu format và Speaking self_review về /study/learn/:id", () => {
    expect(
      activityHref({
        id: "act-drill",
        date: "2026-12-03",
        week: "2026-11-30",
        minutes: 15,
        title: "Drill",
        link: "/writing",
        format: "practice",
        status: "planned",
      }),
    ).toBe("/study/learn/act-drill");

    expect(
      activityHref({
        id: "act-default-drill",
        date: "2026-12-03",
        week: "2026-11-30",
        minutes: 15,
        title: "Drill mặc định",
        link: "/writing",
        status: "planned",
      }),
    ).toBe("/study/learn/act-default-drill");

    expect(
      activityHref({
        id: "act-self-review",
        date: "2026-12-03",
        week: "2026-11-30",
        minutes: 15,
        title: "Tự rà Speaking",
        link: "/speaking",
        format: "report_practice",
        report_practice: {
          skill: "speaking",
          criterion: "FC",
          submission_id: "sub-1",
          publication_revision: 1,
          exercise: "self_review",
        },
        status: "planned",
      }),
    ).toBe("/study/learn/act-self-review");

    expect(
      activityHref({
        id: "act-speaking-practice",
        date: "2026-12-03",
        week: "2026-11-30",
        minutes: 15,
        title: "Luyện Speaking",
        link: "/speaking",
        format: "speaking",
        status: "planned",
      }),
    ).toBe("/speaking?mode=review&section=parts&study_activity=act-speaking-practice");

    expect(
      activityHref({
        id: "act-essay",
        date: "2026-12-01",
        week: "2026-11-30",
        minutes: 40,
        title: "Essay",
        link: "/writing",
        format: "essay",
        status: "planned",
      }),
    ).toBe("/writing/focus/act-essay");
  });

  it("không lộ overall_band của Writing khi trạng thái là regrade_required hoặc failed", () => {
    const vm = buildHubLearnerViewModel({
      writingSubmissions: {
        items: [
          {
            submission_id: "sub-regrade",
            skill: "writing",
            task_type: "task2",
            task_label: "Task 2",
            title: "Environment essay",
            submitted_at: "2026-12-01T01:30:00Z",
            processing_status: "regrade_required",
            overall_band: 6.5,
            score_source: "ai_estimate",
          },
        ],
        next_cursor: null,
      },
    });

    expect(vm.stationStatus.writing).toBe("Bài viết gần nhất đang chờ chấm lại.");
    expect(vm.preview.writing.latestSubmission?.overallBand).toBeNull();
  });

  it("người mới chưa có kế hoạch, chưa có thẻ đến hạn: primaryAction/priorityStation/weeklyProgressPercent đều null", () => {
    const vm = buildHubLearnerViewModel({
      studySnapshot: makeStudySnapshot({ plans: [], memories: [], goal: null }),
      vocabStats: makeVocabStats({
        due: 0,
        overdue: 0,
        total: 0,
        streak_days: 0,
        total_reviews: 0,
        active_session_id: null,
      }),
      speakingMock: null,
      speakingMockAvailable: true,
    });

    expect(vm.primaryAction).toBeNull();
    expect(vm.priorityStation).toBeNull();
    expect(vm.weeklyProgressPercent).toBeNull();
    expect(vm.continueItems).toEqual([]);
    expect(vm.acePrompts).toEqual([]);
  });

  it("không có kế hoạch tuần nhưng có đề xuất chờ duyệt → primaryAction về trang so sánh đề xuất", () => {
    const vm = buildHubLearnerViewModel({
      studySnapshot: makeStudySnapshot({
        plans: [
          {
            id: "prop-7",
            status: "proposed",
            needs_review: false,
            reason: "Đề xuất mới",
            activities: [],
            priorities: [],
          },
        ],
      }),
    });

    expect(vm.primaryAction).toEqual({
      label: "Duyệt đề xuất lộ trình",
      href: "/study/proposals/prop-7",
      module: "study",
      reason: "Có đề xuất kế hoạch mới đang chờ bạn xác nhận.",
    });
    expect(vm.priorityStation).toBe("study");
  });

  it("buildAcePrompts bỏ qua các câu thiếu dữ kiện và luôn gắn chữ ước lượng khi nhắc band", () => {
    expect(buildAcePrompts({})).toEqual([]);
    const prompts = buildAcePrompts({
      weakestCriterion: { skill: "speaking", criterion: "FC", band: 5.5 },
    });
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain("ước lượng");
  });
});

describe("loadHubLearnerViewModel", () => {
  it("chịu lỗi từng nguồn độc lập và cache ngắn theo actorId", async () => {
    const studySpy = vi
      .spyOn(studyService, "studyApi")
      .mockRejectedValueOnce(new ApiError(503, "SERVICE_UNAVAILABLE", "UC05 down", true));
    const vocabSpy = vi
      .spyOn(vocabService, "vocabApi")
      .mockResolvedValueOnce(makeVocabStats({ active_session_id: null, due: 4, overdue: 1 }));
    vi.spyOn(speakingServiceModuleOrApi(), "currentMock").mockRejectedValueOnce(
      new ApiError(503, "DOWN", "Speaking mock down", true),
    );
    vi.spyOn(speakingServiceModuleOrApi(), "history").mockRejectedValueOnce(
      new ApiError(503, "DOWN", "Speaking history down", true),
    );
    vi.spyOn(reportingService, "requestUc10").mockRejectedValue(new ApiError(503, "DOWN", "UC10 down", true));

    const vm = await loadHubLearnerViewModel("learner-1");
    expect(vm.availability.study).toBe(false);
    expect(vm.availability.vocabulary).toBe(true);
    expect(vm.availability.speaking).toBe(false);
    expect(vm.availability.reporting).toBe(false);
    expect(vm.primaryAction).toEqual({
      label: "Tiếp tục: Ôn 4 thẻ từ vựng",
      href: "/vocabulary",
      module: "vocabulary",
      reason: "Hôm nay có 4 thẻ đến hạn ôn tập SM-2.",
    });
    expect(vm.priorityStation).toBe("vocabulary");

    // Lần gọi thứ 2 trong TTL đọc từ cache, không gọi lại API
    const vmCached = await loadHubLearnerViewModel("learner-1");
    expect(vmCached).toBe(vm);
    expect(studySpy).toHaveBeenCalledTimes(1);
    expect(vocabSpy).toHaveBeenCalledTimes(1);
  });

  it("không crash và không cache khi tất cả nguồn đều lỗi", async () => {
    const studySpy = vi.spyOn(studyService, "studyApi").mockRejectedValue(new ApiError(503, "DOWN", "down", true));
    vi.spyOn(vocabService, "vocabApi").mockRejectedValue(new ApiError(503, "DOWN", "down", true));
    vi.spyOn(speakingApi, "currentMock").mockRejectedValue(new ApiError(503, "DOWN", "down", true));
    vi.spyOn(speakingApi, "history").mockRejectedValue(new ApiError(503, "DOWN", "down", true));
    vi.spyOn(reportingService, "requestUc10").mockRejectedValue(new ApiError(503, "DOWN", "down", true));

    const vm = await loadHubLearnerViewModel("learner-2");
    expect(vm.primaryAction).toBeNull();
    expect(vm.continueItems).toEqual([]);
    expect(vm.priorityStation).toBeNull();
    expect(vm.weeklyProgressPercent).toBeNull();

    // Không cache khi toàn bộ lỗi nên lần gọi tiếp vẫn thử lại
    await loadHubLearnerViewModel("learner-2");
    expect(studySpy).toHaveBeenCalledTimes(2);
  });

  it("không ghi cache dùng chung khi thiếu actorId", async () => {
    const vocabSpy = vi
      .spyOn(vocabService, "vocabApi")
      .mockResolvedValue(makeVocabStats({ active_session_id: null, due: 3 }));
    vi.spyOn(studyService, "studyApi").mockRejectedValue(new ApiError(503, "DOWN", "down", true));
    vi.spyOn(speakingApi, "currentMock").mockRejectedValue(new ApiError(503, "DOWN", "down", true));
    vi.spyOn(speakingApi, "history").mockRejectedValue(new ApiError(503, "DOWN", "down", true));
    vi.spyOn(reportingService, "requestUc10").mockRejectedValue(new ApiError(503, "DOWN", "down", true));

    await loadHubLearnerViewModel(undefined);
    await loadHubLearnerViewModel(undefined);
    expect(vocabSpy).toHaveBeenCalledTimes(2);
  });
});

function speakingServiceModuleOrApi() {
  return speakingApi;
}
