import { useCallback, useEffect, useState } from "react";
import { onSessionExpired } from "../../../services/http";
import { query, requestUc10 } from "../../../services/reportingService";
import {
  speakingApi,
  type HistoryEntry,
  type HistoryPage,
  type SpeakingState,
} from "../../../services/speakingService";
import { studyApi, type Activity, type Plan, type StudySnapshot } from "../../../services/studyService";
import { vocabApi, type Session as VocabSession, type Stats as VocabStats } from "../../../services/vocabularyService";
import type { LearnerSubmissionPage, ScoreSource, WeeklyReport } from "../../../types/reporting";
import type { ModuleId } from "../stage3d/types";
import type { StationId } from "../stations";

export interface ContinueItem {
  id: string;
  module: ModuleId;
  moduleLabel: string;
  title: string;
  checkpoint: string;
  progressPercent: number | null;
  href: string;
  updatedAt: string;
}

export interface PrimaryAction {
  label: string;
  href: string;
  module: ModuleId;
  reason: string;
}

export interface AceFacts {
  dueCards?: number;
  streakDays?: number;
  retentionRate?: number;
  weakestCriterion?: {
    skill: "writing" | "speaking";
    criterion: string;
    band?: number | null;
    scoreSource?: ScoreSource;
    observation?: string;
  };
  activeWeakness?: string;
  speakingCheckpoint?: string;
  weeklyProgressPercent?: number;
  teacherReviewed?: number;
}

export interface ActivityPreviewItem {
  id: string;
  title: string;
  minutes: number;
  href: string;
  inProgress: boolean;
}

export interface HubPreviewData {
  vocabulary: {
    available: boolean;
    due: number | null;
    overdue: number | null;
    total: number | null;
    retentionPercent: number | null;
    streakDays: number | null;
    activeSession: { id: string; completed: number; total: number; href: string } | null;
  };
  writing: {
    available: boolean;
    nextActivity: ActivityPreviewItem | null;
    latestSubmission: {
      id: string;
      title: string;
      submittedAt: string;
      processingStatus: string;
      overallBand: number | null;
      scoreSource: ScoreSource | null;
      href: string;
    } | null;
    weakestWriting: {
      criterion: string;
      band: number | null;
      scoreSource: ScoreSource;
      observation: string;
    } | null;
  };
  speaking: {
    available: boolean;
    activeMock: {
      id: string;
      part: 1 | 2 | 3;
      turnsCount: number;
      href: string;
    } | null;
    latestAttempt: {
      runId: string;
      topicTitle: string;
      mode: HistoryEntry["mode"];
      overall: number | null;
      gradedAt: number | null;
    } | null;
    totalAttempts: number | null;
    nextActivity: ActivityPreviewItem | null;
  };
  study: {
    available: boolean;
    hasGoal: boolean;
    targetBand: number | null;
    hasAppliedPlan: boolean;
    planNeedsReview: boolean;
    proposal: { id: string; needsReview: boolean; href: string } | null;
    completedActivities: number | null;
    totalActivities: number | null;
    weeklyProgressPercent: number | null;
    nextActivity: ActivityPreviewItem | null;
  };
  reports: {
    available: boolean;
    empty: boolean;
    submissionCount: number | null;
    awaitingTeacherCount: number;
    teacherReviewedCount: number;
    meanBands: {
      writing: { value: number; kind: "ai" | "teacher-approved" } | null;
      speaking: { value: number; kind: "ai" | "teacher-approved" } | null;
    };
    weakestObservation: {
      skill: "writing" | "speaking";
      criterion: string;
      band: number | null;
      scoreSource: ScoreSource;
      observation: string;
    } | null;
  };
}

export interface HubLearnerViewModel {
  primaryAction: PrimaryAction | null;
  continueItems: ContinueItem[];
  priorityStation: StationId | null;
  stationStatus: Partial<Record<StationId, string>>;
  weeklyProgressPercent: number | null;
  aceFacts: AceFacts;
  acePrompts: string[];
  preview: HubPreviewData;
  availability: {
    study: boolean;
    vocabulary: boolean;
    speaking: boolean;
    reporting: boolean;
  };
}

export interface HubRawSources {
  studySnapshot?: StudySnapshot | null;
  vocabStats?: VocabStats | null;
  vocabSession?: VocabSession | null;
  speakingMock?: SpeakingState | null;
  speakingMockAvailable?: boolean;
  speakingHistory?: HistoryPage | null;
  weeklyReport?: WeeklyReport | null;
  writingSubmissions?: LearnerSubmissionPage | null;
}

const REPORT_TZ = "Asia/Ho_Chi_Minh";
const CACHE_TTL_MS = 30_000;

export const MODULE_LABELS: Record<ModuleId, string> = {
  writing: "Writing",
  speaking: "Speaking",
  vocabulary: "Từ vựng",
  study: "Lộ trình học",
  reports: "Báo cáo",
};

interface CacheEntry {
  actorKey: string;
  expiresAt: number;
  value: HubLearnerViewModel;
}

let sessionCache: CacheEntry | null = null;

export function clearHubViewModelCache() {
  sessionCache = null;
}

function formatBandText(band: number): string {
  return Number.isInteger(band * 10) ? band.toFixed(1) : String(band);
}

function mondayInHoChiMinh(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: REPORT_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  const day = Number(parts.find((p) => p.type === "day")?.value);
  const d = new Date(Date.UTC(year, month - 1, day));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

function weekStartIso(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return "";
  const d = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

function toIsoTimestamp(value?: number | string | null): string {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    const ms = value < 1e12 ? value * 1000 : value;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? "" : d.toISOString();
  }
  if (typeof value === "string" && value.trim()) {
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value.trim()) ? `${value.trim()}T00:00:00Z` : value.trim();
    const ms = Date.parse(normalized);
    return Number.isNaN(ms) ? "" : new Date(ms).toISOString();
  }
  return "";
}

function toStationId(module: ModuleId): StationId {
  return module === "reports" ? "study" : module;
}

function moduleFromActivity(activity: Activity): StationId {
  if (activity.format === "speaking" || activity.link === "/speaking") return "speaking";
  if (activity.format === "vocabulary" || activity.link === "/vocabulary") return "vocabulary";
  if (activity.format === "essay" || activity.link === "/writing") return "writing";
  return "study";
}

export function activityHref(activity: Activity): string {
  const id = encodeURIComponent(activity.id);
  const isSelfReview = activity.report_practice?.exercise === "self_review";
  if ((activity.format === "speaking" || activity.link === "/speaking") && !isSelfReview) {
    return `/speaking?mode=review&section=parts&study_activity=${id}`;
  }
  if (activity.format === "essay") {
    return `/writing/focus/${id}`;
  }
  return `/study/learn/${id}`;
}

function pickAppliedPlan(plans: Plan[]): Plan | undefined {
  return (
    plans.find((p) => p.status === "applied") ?? plans.find((p) => p.status === "accepted" || p.status === "active")
  );
}

function pickProposedPlan(plans: Plan[]): Plan | undefined {
  return plans.find((p) => p.status === "proposed");
}

function toActivityPreview(activity: Activity | null): ActivityPreviewItem | null {
  if (!activity) return null;
  return {
    id: activity.id,
    title: activity.title,
    minutes: activity.minutes,
    href: activityHref(activity),
    inProgress: activity.status === "in_progress",
  };
}

/** Sinh câu nhắc cho ACE từ dữ kiện thật; thiếu dữ kiện nào thì bỏ câu đó. */
export function buildAcePrompts(facts: AceFacts): string[] {
  const prompts: string[] = [];

  if (typeof facts.dueCards === "number") {
    if (facts.dueCards > 0) {
      const retentionNote =
        typeof facts.retentionRate === "number"
          ? ` (tỉ lệ ghi nhớ ${facts.retentionRate}%, tách biệt với band điểm)`
          : "";
      prompts.push(`Từ vựng: bạn có ${facts.dueCards} thẻ đến hạn ôn SM-2 hôm nay${retentionNote}.`);
    } else if (typeof facts.streakDays === "number" && facts.streakDays > 0) {
      prompts.push(`Từ vựng: hôm nay chưa có thẻ đến hạn — bạn đang giữ chuỗi ôn ${facts.streakDays} ngày liên tiếp.`);
    }
  }

  if (facts.speakingCheckpoint) {
    prompts.push(`Speaking: bạn đang làm dở ${facts.speakingCheckpoint}. Mở phòng để tiếp tục phần thi.`);
  }

  if (facts.weakestCriterion) {
    const skillLabel = facts.weakestCriterion.skill === "writing" ? "Writing" : "Speaking";
    const bandNote =
      typeof facts.weakestCriterion.band === "number"
        ? ` (band ${formatBandText(facts.weakestCriterion.band)} ước lượng)`
        : " (ước lượng)";
    prompts.push(
      `${skillLabel}: tiêu chí ${facts.weakestCriterion.criterion}${bandNote} đang cần chú ý nhất trong tuần này.`,
    );
  } else if (facts.activeWeakness) {
    prompts.push(`Lộ trình: trọng tâm đang theo dõi là "${facts.activeWeakness}".`);
  }

  if (typeof facts.weeklyProgressPercent === "number") {
    prompts.push(`Lộ trình tuần đã hoàn thành ${facts.weeklyProgressPercent}% số buổi đã lên lịch.`);
  }

  if (typeof facts.teacherReviewed === "number" && facts.teacherReviewed > 0) {
    prompts.push(`Báo cáo tuần đã có ${facts.teacherReviewed} bài được giáo viên duyệt điểm.`);
  } else if (
    typeof facts.streakDays === "number" &&
    facts.streakDays > 0 &&
    prompts.length < 4 &&
    facts.dueCards === undefined
  ) {
    prompts.push(`Từ vựng: bạn đang duy trì chuỗi ${facts.streakDays} ngày ôn tập.`);
  }

  return prompts;
}

function buildMeanBandSummary(
  report: WeeklyReport | null | undefined,
  skill: "writing" | "speaking",
): { value: number; kind: "ai" | "teacher-approved" } | null {
  const mean = report?.mean_band?.[skill];
  if (typeof mean !== "number" || !Number.isFinite(mean)) return null;
  const scores = report?.trend?.[skill] ?? [];
  const allTeacherApproved = scores.length > 0 && scores.every((entry) => entry.score_source === "teacher_approved");
  return {
    value: mean,
    kind: allTeacherApproved ? "teacher-approved" : "ai",
  };
}

/** Hàm thuần dựng view model cho Hub học viên từ các nguồn API (chịu lỗi khi một hoặc nhiều nguồn null). */
export function buildHubLearnerViewModel(raw: HubRawSources): HubLearnerViewModel {
  const studySnapshot = raw.studySnapshot ?? null;
  const vocabStats = raw.vocabStats ?? null;
  const vocabSession = raw.vocabSession ?? null;
  const speakingMock = raw.speakingMock ?? null;
  const speakingHistory = raw.speakingHistory ?? null;
  const weeklyReport = raw.weeklyReport ?? null;
  const writingSubmissions = raw.writingSubmissions ?? null;

  const ledgerList = studySnapshot?.ledger ?? [];
  const ledgerMap = new Map(ledgerList.map((item) => [item.id, item]));
  const appliedPlan = studySnapshot ? pickAppliedPlan(studySnapshot.plans) : undefined;
  const proposedPlan = studySnapshot ? pickProposedPlan(studySnapshot.plans) : undefined;

  const resolvedActivities: Activity[] = (appliedPlan?.activities ?? [])
    .filter((a) => !a.deleted)
    .map((item) => {
      const ledgerEntry = ledgerMap.get(item.id);
      return ledgerEntry ? { ...item, status: ledgerEntry.status || item.status } : item;
    });

  const retainedInProgress = ledgerList.filter(
    (item) =>
      !item.deleted && item.status === "in_progress" && !resolvedActivities.some((existing) => existing.id === item.id),
  );

  const allActivePool = [...retainedInProgress, ...resolvedActivities].sort((a, b) => a.date.localeCompare(b.date));
  const unfinishedActivities = allActivePool.filter((item) => item.status !== "completed" && item.status !== "skipped");
  const inProgressActivities = unfinishedActivities.filter((item) => item.status === "in_progress");
  const today = studySnapshot?.today ?? "";
  const dueOrTodayPlanned = unfinishedActivities.filter(
    (item) => item.status === "planned" && (!today || item.date >= today),
  );
  const overduePlanned = unfinishedActivities.filter(
    (item) => item.status === "planned" && Boolean(today) && item.date < today,
  );

  const nextActivity = inProgressActivities[0] ?? dueOrTodayPlanned[0] ?? overduePlanned[0] ?? null;
  const nextWritingActivity = unfinishedActivities.find((a) => moduleFromActivity(a) === "writing") ?? null;
  const nextSpeakingActivity = unfinishedActivities.find((a) => moduleFromActivity(a) === "speaking") ?? null;

  // Tiến độ tuần: ưu tiên các buổi trong tuần hiện tại của kế hoạch đang chạy, fallback toàn bộ kế hoạch, rồi plan_completion.
  const currentWeek = today ? weekStartIso(today) : "";
  const currentWeekActivities = currentWeek ? resolvedActivities.filter((a) => a.week === currentWeek) : [];
  const progressPool = currentWeekActivities.length > 0 ? currentWeekActivities : resolvedActivities;
  const completedInPool = progressPool.filter((a) => a.status === "completed").length;

  let weeklyProgressPercent: number | null = null;
  if (progressPool.length > 0) {
    weeklyProgressPercent = Math.round((completedInPool / progressPool.length) * 100);
  } else if (
    typeof weeklyReport?.plan_completion?.completion_ratio === "number" &&
    Number.isFinite(weeklyReport.plan_completion.completion_ratio)
  ) {
    const ratio = Math.max(0, Math.min(1, weeklyReport.plan_completion.completion_ratio));
    weeklyProgressPercent = Math.round(ratio * 100);
  }

  // Speaking mock chưa chấm
  const activeSpeakingMock = speakingMock && speakingMock.status !== "scored" ? speakingMock : null;

  // Từ vựng: phiên ôn đang mở
  const activeVocabSessionId =
    vocabSession?.status === "active"
      ? vocabSession.session_id
      : vocabSession
        ? null
        : vocabStats?.active_session_id || null;

  // Primary Action (docs/ux/today-and-continue.md)
  let primaryAction: PrimaryAction | null = null;
  if (nextActivity) {
    const mod = moduleFromActivity(nextActivity);
    const minutesPart = nextActivity.minutes > 0 ? ` · ${nextActivity.minutes} phút` : "";
    primaryAction = {
      label: `Tiếp tục: ${nextActivity.title}${minutesPart}`,
      href: activityHref(nextActivity),
      module: mod,
      reason:
        nextActivity.status === "in_progress"
          ? "Bạn có buổi học đang làm dở trong kế hoạch."
          : "Bước chưa xong đầu tiên trong kế hoạch tuần.",
    };
  } else if (proposedPlan) {
    primaryAction = {
      label: proposedPlan.needs_review ? "Xem đề xuất kế hoạch" : "Duyệt đề xuất lộ trình",
      href: `/study/proposals/${encodeURIComponent(proposedPlan.id)}`,
      module: "study",
      reason: "Có đề xuất kế hoạch mới đang chờ bạn xác nhận.",
    };
  } else if (vocabStats && vocabStats.due > 0) {
    primaryAction = {
      label: `Tiếp tục: Ôn ${vocabStats.due} thẻ từ vựng`,
      href: activeVocabSessionId ? `/vocabulary/review/${encodeURIComponent(activeVocabSessionId)}` : "/vocabulary",
      module: "vocabulary",
      reason: `Hôm nay có ${vocabStats.due} thẻ đến hạn ôn tập SM-2.`,
    };
  } else if (activeSpeakingMock) {
    primaryAction = {
      label: `Tiếp tục: Thi thử Speaking Part ${activeSpeakingMock.part}`,
      href: "/speaking?mode=mock",
      module: "speaking",
      reason: "Bạn có phiên thi thử Speaking đang mở.",
    };
  }

  // Continue Items (tối đa 4, mới nhất trước, không trùng href)
  const rawContinue: ContinueItem[] = [];

  if (activeSpeakingMock) {
    const turns = activeSpeakingMock.turns.length;
    rawContinue.push({
      id: `speaking-mock-${activeSpeakingMock.id}`,
      module: "speaking",
      moduleLabel: MODULE_LABELS.speaking,
      title: `Thi thử Speaking · Part ${activeSpeakingMock.part}`,
      checkpoint: turns > 0 ? `Đã trả lời ${turns} lượt` : "Sẵn sàng câu hỏi tiếp theo",
      progressPercent: turns > 0 ? Math.min(95, Math.round((turns / 9) * 100)) : 0,
      href: "/speaking?mode=mock",
      updatedAt: toIsoTimestamp(activeSpeakingMock.question_since),
    });
  }

  if (activeVocabSessionId) {
    const completedCards = vocabSession?.results.length ?? 0;
    const totalCards = vocabSession?.total ?? 0;
    rawContinue.push({
      id: `vocab-session-${activeVocabSessionId}`,
      module: "vocabulary",
      moduleLabel: MODULE_LABELS.vocabulary,
      title: "Phiên ôn từ vựng đang mở",
      checkpoint:
        vocabSession && totalCards > 0
          ? `Đã ôn ${completedCards}/${totalCards} thẻ`
          : vocabStats && vocabStats.due > 0
            ? `${vocabStats.due} thẻ đến hạn`
            : "Đang chờ hoàn tất",
      progressPercent:
        vocabSession && totalCards > 0 ? Math.min(100, Math.round((completedCards / totalCards) * 100)) : null,
      href: `/vocabulary/review/${encodeURIComponent(activeVocabSessionId)}`,
      updatedAt: "",
    });
  }

  for (const activity of inProgressActivities) {
    const mod = moduleFromActivity(activity);
    rawContinue.push({
      id: `study-activity-${activity.id}`,
      module: mod,
      moduleLabel: MODULE_LABELS[mod],
      title: activity.title,
      checkpoint: activity.minutes > 0 ? `Đang làm dở · ${activity.minutes} phút` : "Đang làm dở",
      progressPercent: null,
      href: activityHref(activity),
      updatedAt: toIsoTimestamp(activity.date),
    });
  }

  const writingItems = writingSubmissions?.items ?? [];
  const pendingWritingSubmission = writingItems.find((submission) =>
    ["queued", "running", "awaiting_teacher"].includes(submission.processing_status),
  );
  if (pendingWritingSubmission) {
    const checkpoint =
      pendingWritingSubmission.processing_status === "awaiting_teacher"
        ? "Chờ giáo viên duyệt điểm"
        : pendingWritingSubmission.processing_status === "running"
          ? "Đang chấm bài"
          : "Đang chờ chấm";
    rawContinue.push({
      id: `writing-submission-${pendingWritingSubmission.submission_id}`,
      module: "writing",
      moduleLabel: MODULE_LABELS.writing,
      title: pendingWritingSubmission.title || pendingWritingSubmission.task_label || "Bài viết Writing",
      checkpoint,
      progressPercent: null,
      href: `/reports?submission=${encodeURIComponent(pendingWritingSubmission.submission_id)}`,
      updatedAt: toIsoTimestamp(pendingWritingSubmission.submitted_at),
    });
  }

  const fallbackSortIso = toIsoTimestamp(today);
  const sortEpoch = (item: ContinueItem) => {
    const iso = item.updatedAt || fallbackSortIso;
    const ms = iso ? Date.parse(iso) : 0;
    return Number.isNaN(ms) ? 0 : ms;
  };
  const sortedContinue = [...rawContinue].sort((a, b) => sortEpoch(b) - sortEpoch(a));

  const seenHrefs = new Set<string>();
  const continueItems: ContinueItem[] = [];
  for (const item of sortedContinue) {
    if (seenHrefs.has(item.href)) continue;
    seenHrefs.add(item.href);
    continueItems.push(item);
    if (continueItems.length >= 4) break;
  }

  // Priority station (docs/ux/today-and-continue.md)
  let priorityStation: StationId | null = null;
  if (primaryAction) {
    priorityStation = toStationId(primaryAction.module);
  } else if (vocabStats && vocabStats.due > 0) {
    priorityStation = "vocabulary";
  }

  // Station statuses (ngắn gọn cho tooltip, bỏ key nếu không có dữ kiện)
  const stationStatus: Partial<Record<StationId, string>> = {};

  if (vocabStats) {
    if (vocabSession?.status === "active") {
      stationStatus.vocabulary = `Đang ôn ${vocabSession.results.length}/${vocabSession.total} thẻ · ${vocabStats.due} thẻ đến hạn.`;
    } else if (vocabStats.due > 0) {
      stationStatus.vocabulary =
        vocabStats.overdue > 0
          ? `${vocabStats.due} thẻ đến hạn (${vocabStats.overdue} thẻ quá hạn).`
          : `${vocabStats.due} thẻ đến hạn ôn hôm nay.`;
    } else if (vocabStats.total > 0) {
      stationStatus.vocabulary = `Đã lưu ${vocabStats.total} thẻ · hôm nay chưa có thẻ đến hạn.`;
    }
  }

  const latestWritingSub = writingItems[0] ?? null;
  const isPublishedWriting = latestWritingSub
    ? ["completed", "unknown"].includes(latestWritingSub.processing_status)
    : false;
  if (latestWritingSub) {
    if (latestWritingSub.processing_status === "awaiting_teacher") {
      stationStatus.writing = "Bài viết gần nhất đang chờ giáo viên duyệt điểm.";
    } else if (latestWritingSub.processing_status === "regrade_required") {
      stationStatus.writing = "Bài viết gần nhất đang chờ chấm lại.";
    } else if (latestWritingSub.processing_status === "queued" || latestWritingSub.processing_status === "running") {
      stationStatus.writing = "Bài viết gần nhất đang được hệ thống chấm.";
    } else if (
      latestWritingSub.processing_status === "failed" ||
      latestWritingSub.processing_status === "interrupted"
    ) {
      stationStatus.writing = "Bài viết gần nhất chưa chấm hoàn tất.";
    } else if (isPublishedWriting && typeof latestWritingSub.overall_band === "number") {
      const sourceText = latestWritingSub.score_source === "teacher_approved" ? "giáo viên đã duyệt" : "AI ước lượng";
      stationStatus.writing = `Bài gần nhất: ${formatBandText(latestWritingSub.overall_band)} (${sourceText}).`;
    }
  } else if (nextWritingActivity) {
    stationStatus.writing = `Kế hoạch có buổi: ${nextWritingActivity.title}.`;
  }

  const latestSpeakingEntry = speakingHistory?.entries?.[0] ?? null;
  if (activeSpeakingMock) {
    stationStatus.speaking =
      activeSpeakingMock.turns.length > 0
        ? `Đang dở thi thử Part ${activeSpeakingMock.part} (${activeSpeakingMock.turns.length} lượt).`
        : `Đang mở phiên thi thử Part ${activeSpeakingMock.part}.`;
  } else if (latestSpeakingEntry && typeof latestSpeakingEntry.overall === "number") {
    stationStatus.speaking = `Lượt gần nhất: ${formatBandText(latestSpeakingEntry.overall)} (AI ước lượng).`;
  } else if (nextSpeakingActivity) {
    stationStatus.speaking = `Kế hoạch có buổi: ${nextSpeakingActivity.title}.`;
  }

  if (proposedPlan) {
    stationStatus.study = proposedPlan.needs_review
      ? "Có đề xuất kế hoạch cần xem lại."
      : "Có đề xuất lộ trình mới đang chờ bạn áp dụng.";
  } else if (appliedPlan && weeklyProgressPercent !== null) {
    stationStatus.study = `Hoàn thành ${weeklyProgressPercent}% kế hoạch tuần (${completedInPool}/${progressPool.length} buổi).`;
  } else if (nextActivity) {
    stationStatus.study = `Bước tiếp theo: ${nextActivity.title}.`;
  } else if (studySnapshot && !appliedPlan) {
    stationStatus.study = "Chưa có kế hoạch tuần. Chạm để thiết lập mục tiêu.";
  } else if (weeklyReport && weeklyReport.submission_count > 0) {
    stationStatus.study = `Báo cáo tuần có ${weeklyReport.submission_count} bài nộp.`;
  }

  // ACE facts
  const aceFacts: AceFacts = {};
  if (vocabStats) {
    aceFacts.dueCards = vocabStats.due;
    if (typeof vocabStats.streak_days === "number" && vocabStats.streak_days > 0) {
      aceFacts.streakDays = vocabStats.streak_days;
    }
    if (typeof vocabStats.retention === "number" && (vocabStats.total_reviews || 0) > 0) {
      aceFacts.retentionRate = Math.round(vocabStats.retention * 100);
    }
  }
  if (activeSpeakingMock) {
    aceFacts.speakingCheckpoint =
      activeSpeakingMock.turns.length > 0
        ? `thi thử Part ${activeSpeakingMock.part} (${activeSpeakingMock.turns.length} lượt)`
        : `thi thử Part ${activeSpeakingMock.part}`;
  }

  const primaryWeakness = weeklyReport?.weaknesses?.find(
    (w) => w.evidence?.skill === "writing" || w.evidence?.skill === "speaking",
  );
  if (
    primaryWeakness &&
    (primaryWeakness.evidence.skill === "writing" || primaryWeakness.evidence.skill === "speaking")
  ) {
    aceFacts.weakestCriterion = {
      skill: primaryWeakness.evidence.skill,
      criterion: primaryWeakness.evidence.criterion,
      band: primaryWeakness.evidence.band,
      scoreSource: primaryWeakness.evidence.score_source,
      observation: primaryWeakness.observation,
    };
  } else {
    const activeMemory = studySnapshot?.memories?.find((m) => m.status === "active");
    if (activeMemory?.weakness) {
      aceFacts.activeWeakness = activeMemory.weakness;
    }
  }

  if (weeklyProgressPercent !== null) {
    aceFacts.weeklyProgressPercent = weeklyProgressPercent;
  }

  const teacherReviewed = weeklyReport
    ? Object.values(weeklyReport.trend ?? {})
        .flat()
        .filter((item) => item.score_source === "teacher_approved").length
    : 0;
  if (teacherReviewed > 0) {
    aceFacts.teacherReviewed = teacherReviewed;
  }

  const acePrompts = buildAcePrompts(aceFacts);

  // Preview data for ModulePreviewSheet
  const writingWeakness = weeklyReport?.weaknesses?.find((w) => w.evidence?.skill === "writing");
  const awaitingTeacherCount = weeklyReport?.processing_status_counts?.awaiting_teacher ?? 0;

  const preview: HubPreviewData = {
    vocabulary: {
      available: vocabStats !== null,
      due: vocabStats ? vocabStats.due : null,
      overdue: vocabStats ? vocabStats.overdue : null,
      total: vocabStats ? vocabStats.total : null,
      retentionPercent:
        vocabStats && typeof vocabStats.retention === "number" && (vocabStats.total_reviews || 0) > 0
          ? Math.round(vocabStats.retention * 100)
          : null,
      streakDays:
        vocabStats && typeof vocabStats.streak_days === "number" && vocabStats.streak_days > 0
          ? vocabStats.streak_days
          : null,
      activeSession: activeVocabSessionId
        ? {
            id: activeVocabSessionId,
            completed: vocabSession?.results.length ?? 0,
            total: vocabSession?.total ?? 0,
            href: `/vocabulary/review/${encodeURIComponent(activeVocabSessionId)}`,
          }
        : null,
    },
    writing: {
      available: studySnapshot !== null || writingSubmissions !== null,
      nextActivity: toActivityPreview(nextWritingActivity),
      latestSubmission: latestWritingSub
        ? {
            id: latestWritingSub.submission_id,
            title: latestWritingSub.title || latestWritingSub.task_label,
            submittedAt: latestWritingSub.submitted_at,
            processingStatus: latestWritingSub.processing_status,
            overallBand: isPublishedWriting ? latestWritingSub.overall_band : null,
            scoreSource: latestWritingSub.score_source,
            href: `/reports?submission=${encodeURIComponent(latestWritingSub.submission_id)}`,
          }
        : null,
      weakestWriting: writingWeakness
        ? {
            criterion: writingWeakness.evidence.criterion,
            band: writingWeakness.evidence.band,
            scoreSource: writingWeakness.evidence.score_source,
            observation: writingWeakness.observation,
          }
        : null,
    },
    speaking: {
      available:
        (raw.speakingMockAvailable ?? speakingMock !== null) || speakingHistory !== null || studySnapshot !== null,
      activeMock: activeSpeakingMock
        ? {
            id: activeSpeakingMock.id,
            part: activeSpeakingMock.part,
            turnsCount: activeSpeakingMock.turns.length,
            href: "/speaking?mode=mock",
          }
        : null,
      latestAttempt: latestSpeakingEntry
        ? {
            runId: latestSpeakingEntry.run_id,
            topicTitle: latestSpeakingEntry.topic_title,
            mode: latestSpeakingEntry.mode,
            overall: latestSpeakingEntry.overall,
            gradedAt: latestSpeakingEntry.graded_at,
          }
        : null,
      totalAttempts: speakingHistory ? speakingHistory.total : null,
      nextActivity: toActivityPreview(nextSpeakingActivity),
    },
    study: {
      available: studySnapshot !== null,
      hasGoal: Boolean(studySnapshot?.goal),
      targetBand: studySnapshot?.goal?.target_band ?? null,
      hasAppliedPlan: Boolean(appliedPlan),
      planNeedsReview: Boolean(appliedPlan?.needs_review),
      proposal: proposedPlan
        ? {
            id: proposedPlan.id,
            needsReview: proposedPlan.needs_review,
            href: `/study/proposals/${encodeURIComponent(proposedPlan.id)}`,
          }
        : null,
      completedActivities: appliedPlan ? completedInPool : null,
      totalActivities: appliedPlan ? progressPool.length : null,
      weeklyProgressPercent,
      nextActivity: toActivityPreview(nextActivity),
    },
    reports: {
      available: weeklyReport !== null || writingSubmissions !== null,
      empty: Boolean(weeklyReport?.empty) && writingItems.length === 0,
      submissionCount: weeklyReport ? weeklyReport.submission_count : null,
      awaitingTeacherCount,
      teacherReviewedCount: teacherReviewed,
      meanBands: {
        writing: buildMeanBandSummary(weeklyReport, "writing"),
        speaking: buildMeanBandSummary(weeklyReport, "speaking"),
      },
      weakestObservation:
        primaryWeakness &&
        (primaryWeakness.evidence.skill === "writing" || primaryWeakness.evidence.skill === "speaking")
          ? {
              skill: primaryWeakness.evidence.skill,
              criterion: primaryWeakness.evidence.criterion,
              band: primaryWeakness.evidence.band,
              scoreSource: primaryWeakness.evidence.score_source,
              observation: primaryWeakness.observation,
            }
          : null,
    },
  };

  return {
    primaryAction,
    continueItems,
    priorityStation,
    stationStatus,
    weeklyProgressPercent,
    aceFacts,
    acePrompts,
    preview,
    availability: {
      study: studySnapshot !== null,
      vocabulary: vocabStats !== null,
      speaking: (raw.speakingMockAvailable ?? speakingMock !== null) || speakingHistory !== null,
      reporting: weeklyReport !== null || writingSubmissions !== null,
    },
  };
}

function settledValue<T>(result: PromiseSettledResult<T>): T | null {
  return result.status === "fulfilled" ? result.value : null;
}

/** Tải song song tất cả nguồn của Hub học viên, chịu lỗi từng nguồn và cache ngắn theo actorId. */
export async function loadHubLearnerViewModel(
  actorId: string | undefined,
  options: { signal?: AbortSignal; force?: boolean } = {},
): Promise<HubLearnerViewModel> {
  const now = Date.now();
  if (actorId && !options.force && sessionCache && sessionCache.actorKey === actorId && sessionCache.expiresAt > now) {
    return sessionCache.value;
  }

  const { signal } = options;
  const weekStart = mondayInHoChiMinh();

  const vocabPromise = vocabApi<VocabStats>("/stats", undefined, { signal, silentUnauthorized: true }).then(
    async (stats) => {
      let session: VocabSession | null = null;
      if (stats.active_session_id) {
        try {
          session = await vocabApi<VocabSession>(
            `/sessions/${encodeURIComponent(stats.active_session_id)}`,
            undefined,
            { signal, silentUnauthorized: true },
          );
        } catch {
          session = null;
        }
      }
      return { stats, session };
    },
  );

  const [studyRes, vocabRes, mockRes, speakingHistoryRes, weeklyReportRes, writingSubsRes] = await Promise.allSettled([
    studyApi<StudySnapshot>("", undefined, { signal, silentUnauthorized: true }),
    vocabPromise,
    speakingApi.currentMock(signal),
    speakingApi.history({ limit: 3 }, signal, { silentUnauthorized: true }),
    requestUc10<WeeklyReport>(
      query("/reports/weekly", {
        learner_id: actorId,
        week_start: weekStart,
        timezone: REPORT_TZ,
      }),
      { signal, silentUnauthorized: true },
    ),
    requestUc10<LearnerSubmissionPage>(query("/reports/submissions", { skill: "writing", cursor: "0" }), {
      signal,
      silentUnauthorized: true,
    }),
  ]);

  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  const vocabData = settledValue(vocabRes);
  const vm = buildHubLearnerViewModel({
    studySnapshot: settledValue(studyRes),
    vocabStats: vocabData?.stats ?? null,
    vocabSession: vocabData?.session ?? null,
    speakingMock: settledValue(mockRes),
    speakingMockAvailable: mockRes.status === "fulfilled",
    speakingHistory: settledValue(speakingHistoryRes),
    weeklyReport: settledValue(weeklyReportRes),
    writingSubmissions: settledValue(writingSubsRes),
  });

  // Chỉ cache khi biết actorId và có ít nhất một nguồn phản hồi thành công (tránh rò liên tài khoản hoặc ghim lỗi tạm thời).
  if (actorId && Object.values(vm.availability).some(Boolean)) {
    sessionCache = {
      actorKey: actorId,
      expiresAt: Date.now() + CACHE_TTL_MS,
      value: vm,
    };
  }

  return vm;
}

export function useHubLearnerViewModel(enabled: boolean, actorId?: string) {
  const [status, setStatus] = useState<"idle" | "loading" | "ready">(enabled ? "loading" : "idle");
  const [data, setData] = useState<HubLearnerViewModel | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const refresh = useCallback(() => {
    clearHubViewModelCache();
    setRefreshTick((n) => n + 1);
  }, []);

  useEffect(() => onSessionExpired(clearHubViewModelCache), []);

  useEffect(() => {
    if (!enabled) {
      clearHubViewModelCache();
      setStatus("idle");
      setData(null);
      return undefined;
    }

    const controller = new AbortController();
    setData(null);
    setStatus("loading");
    loadHubLearnerViewModel(actorId, { signal: controller.signal, force: refreshTick > 0 })
      .then((vm) => {
        if (controller.signal.aborted) return;
        setData(vm);
        setStatus("ready");
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setData(buildHubLearnerViewModel({}));
        setStatus("ready");
      });

    return () => controller.abort();
  }, [enabled, actorId, refreshTick]);

  return { status, data, refresh };
}
