import { beforeEach, describe, expect, it } from "vitest";
import type { Activity, Plan, StudySnapshot } from "../../services/studyService";
import {
  clearReturnContext,
  computeProposalDiff,
  consumeReturnContext,
  findNextRescheduleDate,
  resolveFocalSummary,
  saveReturnContext,
  validateGoalSummary,
} from "./studyPresentation";

const TODAY = "2026-11-17";

function makeActivity(overrides: Partial<Activity> = {}): Activity {
  return {
    id: "act-1",
    date: TODAY,
    week: "2026-11-16",
    title: "Sửa lỗi mạo từ trong Task 2",
    minutes: 25,
    status: "planned",
    why: "Ưu tiên từ 2 bài Writing gần nhất",
    link: "/writing",
    stage: "practice",
    format: "practice",
    memory_id: "mem-1",
    ...overrides,
  };
}

function makePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    id: "plan-1",
    status: "current",
    reason: "Kế hoạch luyện tập",
    priorities: ["mem-1"],
    needs_review: false,
    activities: [makeActivity()],
    ...overrides,
  };
}

function makeSnapshot(overrides: Partial<StudySnapshot> = {}): StudySnapshot {
  return {
    revision: 0,
    context: 0,
    today: TODAY,
    goal: {
      target_band: 6.5,
      exam_date: "2027-02-01",
      weekly_minutes: 150,
      time_basis: "weekly",
      study_days: [0, 2, 4],
      session_minutes: 30,
    },
    memories: [],
    plans: [],
    ledger: [],
    pending_sources: 0,
    expired: false,
    disclaimer: "Điểm ước lượng chỉ phục vụ luyện tập.",
    ...overrides,
  };
}

describe("studyPresentation", () => {
  beforeEach(() => {
    clearReturnContext();
  });

  it("validates empty, partial, expired, and daily goals cleanly", () => {
    expect(validateGoalSummary(null, TODAY)).toMatchObject({
      configured: false,
      valid: false,
    });

    expect(validateGoalSummary({ target_band: 6.5, exam_date: null, weekly_minutes: 180 }, TODAY)).toMatchObject({
      configured: true,
      valid: false,
      expiredDeadline: false,
      missing: ["ngày thi"],
    });

    expect(validateGoalSummary({ target_band: 6.5, exam_date: TODAY, weekly_minutes: 180 }, TODAY)).toMatchObject({
      configured: true,
      valid: false,
      expiredDeadline: true,
    });

    const dailyValid = validateGoalSummary(
      {
        target_band: 7,
        exam_date: "2027-01-15",
        weekly_minutes: 150,
        time_basis: "daily",
        daily_minutes: 30,
      },
      TODAY,
    );
    expect(dailyValid.valid).toBe(true);
    expect(dailyValid.summaryText).toContain("30 phút/ngày (150 phút/tuần)");
  });

  it("computes accurate code-side diff between current and proposal plans", () => {
    const kept = makeActivity({ id: "a-keep", date: "2026-11-18", minutes: 20 });
    const moved = makeActivity({ id: "a-move", date: "2026-11-19", minutes: 25 });
    const dropped = makeActivity({ id: "a-drop", date: "2026-11-20", minutes: 30 });
    const done = makeActivity({ id: "a-done", status: "completed", minutes: 20 });

    const current = makePlan({
      activities: [done, kept, moved, dropped],
    });
    const proposal = makePlan({
      id: "plan-2",
      status: "proposal",
      priorities: ["mem-1"],
      activities: [
        kept,
        { ...moved, date: "2026-11-21", minutes: 35 },
        makeActivity({ id: "a-new", date: "2026-11-22", minutes: 15, memory_id: undefined }),
      ],
    });

    const diff = computeProposalDiff(current, proposal, [done]);
    expect(diff.preservedProgressCount).toBe(1);
    expect(diff.unchangedCount).toBe(1);
    expect(diff.movedOrResized).toHaveLength(1);
    expect(diff.movedOrResized[0]).toMatchObject({
      prevDate: "2026-11-19",
      prevMinutes: 25,
    });
    expect(diff.added.map((a) => a.id)).toEqual(["a-new"]);
    expect(diff.removed.map((a) => a.id)).toEqual(["a-drop"]);
    expect(diff.totalNewMinutes).toBe(70);
    expect(diff.priorityRatioText).toBe("2/3 buổi (67%)");
  });

  it("resolves exact next steps across error, onboarding, stale, active, overdue, done, and blocked states", () => {
    expect(
      resolveFocalSummary({
        data: null,
        error: "Mất kết nối máy chủ",
        busy: false,
        current: undefined,
        proposal: undefined,
        next: undefined,
        weekActivities: [],
        today: TODAY,
      }),
    ).toMatchObject({
      mascotPhase: "error",
      primary: { type: "reload", label: "Tải lại trạng thái" },
    });

    const noGoal = resolveFocalSummary({
      data: makeSnapshot({ goal: null }),
      error: "",
      busy: false,
      current: undefined,
      proposal: undefined,
      next: undefined,
      weekActivities: [],
      today: TODAY,
    });
    expect(noGoal.primary).toEqual({
      type: "goto_goal",
      label: "Thiết lập mục tiêu học",
    });

    const expiredGoal = resolveFocalSummary({
      data: makeSnapshot({
        goal: { target_band: 6.5, exam_date: "2026-11-10", weekly_minutes: 120 },
      }),
      error: "",
      busy: false,
      current: undefined,
      proposal: undefined,
      next: undefined,
      weekActivities: [],
      today: TODAY,
    });
    expect(expiredGoal.primary).toEqual({
      type: "goto_goal",
      label: "Cập nhật ngày thi mới",
    });

    const staleProposal = resolveFocalSummary({
      data: makeSnapshot(),
      error: "",
      busy: false,
      current: undefined,
      proposal: makePlan({ status: "proposal", needs_review: true }),
      next: undefined,
      weekActivities: [],
      today: TODAY,
    });
    expect(staleProposal.primary).toEqual({
      type: "create_proposal",
      label: "Cập nhật đề xuất mới",
    });

    const inProgress = makeActivity({ status: "in_progress", link: "/writing", format: "essay" });
    const resumeSummary = resolveFocalSummary({
      data: makeSnapshot({ ledger: [inProgress] }),
      error: "",
      busy: false,
      current: makePlan({ activities: [inProgress] }),
      proposal: undefined,
      next: inProgress,
      weekActivities: [inProgress],
      today: TODAY,
    });
    expect(resumeSummary.primary).toEqual({
      type: "resume_link",
      label: "Tiếp tục bài Writing",
      to: `/study/learn/${inProgress.id}`,
    });

    const plannedToday = makeActivity({ status: "planned" });
    const needsReviewCurrent = resolveFocalSummary({
      data: makeSnapshot(),
      error: "",
      busy: false,
      current: makePlan({ needs_review: true, activities: [plannedToday] }),
      proposal: undefined,
      next: plannedToday,
      weekActivities: [plannedToday],
      today: TODAY,
    });
    expect(needsReviewCurrent.primary?.type).toBe("create_proposal");

    const overdue = makeActivity({ id: "a-late", date: "2026-11-10", status: "planned" });
    const overdueSummary = resolveFocalSummary({
      data: makeSnapshot(),
      error: "",
      busy: false,
      current: makePlan({ overdue_count: 1, activities: [overdue] }),
      proposal: undefined,
      next: undefined,
      weekActivities: [overdue],
      today: TODAY,
    });
    expect(overdueSummary.mascotPhase).toBe("encourage");
    expect(overdueSummary.primary).toMatchObject({
      type: "open_activity",
      activity: overdue,
    });

    const completed = makeActivity({ status: "completed" });
    const doneSummary = resolveFocalSummary({
      data: makeSnapshot({ ledger: [completed] }),
      error: "",
      busy: false,
      current: makePlan({ activities: [completed] }),
      proposal: undefined,
      next: undefined,
      weekActivities: [completed],
      today: TODAY,
    });
    expect(doneSummary.mascotPhase).toBe("celebrate");
    expect(doneSummary.primary?.type).toBe("goto_review");

    const skippedOnly = makeActivity({ status: "skipped" });
    const blockedSummary = resolveFocalSummary({
      data: makeSnapshot({ ledger: [skippedOnly] }),
      error: "",
      busy: false,
      current: makePlan({ activities: [skippedOnly] }),
      proposal: undefined,
      next: undefined,
      weekActivities: [skippedOnly],
      today: TODAY,
    });
    expect(blockedSummary.primary).toEqual({
      type: "goto_review",
      label: "Xem tổng hợp & bước tiếp theo",
    });
  });

  it("saves, consumes once, and clears return context cleanly", () => {
    saveReturnContext({
      tab: "plan",
      week: "2026-11-16",
      view: "list",
      planId: "plan-1",
    });
    expect(consumeReturnContext()).toEqual({
      tab: "plan",
      week: "2026-11-16",
      view: "list",
      planId: "plan-1",
    });
    expect(consumeReturnContext()).toBeNull();
  });

  it("finds next valid reschedule date respecting study_days, srs_due_on, daily load, and priority ratio", () => {
    const overdue = makeActivity({
      id: "act-overdue",
      date: "2026-11-16",
      minutes: 25,
    });
    const wed1 = makeActivity({ id: "w1", date: "2026-11-18", minutes: 20 });
    const wed2 = makeActivity({ id: "w2", date: "2026-11-18", minutes: 20 });
    const fri1 = makeActivity({ id: "f1", date: "2026-11-20", minutes: 25 });
    const plan = makePlan({
      status: "applied",
      priorities: ["mem-1"],
      activities: [overdue, wed1, wed2, fri1],
    });
    const goal = makeSnapshot().goal;
    expect(findNextRescheduleDate(overdue, plan, [], goal, TODAY)).toBe("2026-11-20");

    const vocab = makeActivity({
      id: "v-1",
      date: "2026-11-16",
      link: "/vocabulary",
      memory_id: null,
      srs_due_on: "2026-11-23",
      minutes: 15,
    });
    const nextWeekPriority = makeActivity({ id: "nw-p1", date: "2026-11-23", week: "2026-11-23" });
    const nextWeekPriority2 = makeActivity({ id: "nw-p2", date: "2026-11-25", week: "2026-11-23" });
    const nextWeekPriority3 = makeActivity({ id: "nw-p3", date: "2026-11-27", week: "2026-11-23" });
    const plan2 = makePlan({
      status: "applied",
      priorities: ["mem-1"],
      activities: [vocab, nextWeekPriority, nextWeekPriority2, nextWeekPriority3],
    });
    expect(findNextRescheduleDate(vocab, plan2, [], goal, TODAY)).toBe("2026-11-23");
  });

  it("includes 1-click resume_link secondary action on today's focal summary", () => {
    const todayAct = makeActivity({ id: "now-1", date: TODAY, status: "planned" });
    const summary = resolveFocalSummary({
      data: makeSnapshot(),
      error: "",
      busy: false,
      current: makePlan({ status: "applied", activities: [todayAct] }),
      proposal: undefined,
      next: todayAct,
      weekActivities: [todayAct],
      today: TODAY,
    });
    expect(summary.primary?.type).toBe("open_activity");
    expect(summary.secondary).toMatchObject({
      type: "resume_link",
      to: "/study/learn/now-1",
    });
  });
});
