import type { Activity, Plan, StudyGoal, StudySnapshot } from "../../services/studyService";

export const MEMORY_STATUS_LABELS: Record<string, string> = {
  active: "Cần tập trung",
  improving: "Đang cải thiện",
  resolved: "Đã cải thiện qua các buổi kiểm tra",
};

export const STAGE_LABELS: Record<string, string> = {
  review: "Hiểu và sửa lỗi",
  practice: "Luyện tập",
  transfer: "Vận dụng",
  check: "Tự kiểm",
  vocabulary: "Ôn SRS",
};

export const COMPLETION_SOURCE_LABELS: Record<string, string> = {
  uc06_verified: "Đã có kết quả ôn từ vựng",
  uc02_verified: "Đã có kết quả Writing",
  uc03_verified: "Đã có kết quả luyện Speaking",
  writing_practice_verified: "Đã có kết quả phản hồi bài luyện",
  writing_practice_assisted: "Hoàn thành buổi tập (mở khóa sau nhiều lượt thử)",
  learner_confirmed: "Học ngoài ứng dụng (tự xác nhận)",
};

export function formatDate(value: string): string {
  return new Date(value + "T12:00:00").toLocaleDateString("vi-VN");
}

export function formatShortDate(value: string): string {
  return new Date(value + "T12:00:00").toLocaleDateString("vi-VN", {
    day: "numeric",
    month: "numeric",
  });
}

export function formatWeekdayDate(value: string): string {
  return new Date(value + "T12:00:00").toLocaleDateString("vi-VN", {
    weekday: "short",
    day: "numeric",
    month: "numeric",
  });
}

export function weekOf(value: string): string {
  const d = new Date(value + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export function activitySubject(a: Activity): string {
  if (a.link === "/vocabulary") return "Từ vựng";
  if (a.link === "/speaking") return "Speaking";
  if (a.link === "/writing") return "Writing";
  return "Học tập";
}

export type ActivityState = "completed" | "in_progress" | "skipped" | "overdue" | "today" | "future";

export function activityState(a: Activity, ledger: Activity[], today: string): ActivityState {
  const recorded = ledger.find((x) => x.id === a.id);
  const status = recorded?.status || a.status;
  if (status === "completed") return "completed";
  if (status === "in_progress") return "in_progress";
  if (status === "skipped") return "skipped";
  if (a.date < today) return "overdue";
  if (a.date === today) return "today";
  return "future";
}

export function activityStateLabel(state: ActivityState): string {
  return {
    completed: "Đã hoàn thành",
    in_progress: "Đang làm",
    skipped: "Đã bỏ qua",
    overdue: "Cần đổi lịch",
    today: "Hôm nay",
    future: "Sắp tới",
  }[state];
}

export function completionLabel(source?: string): string {
  return COMPLETION_SOURCE_LABELS[source || "learner_confirmed"] || "Học ngoài ứng dụng (tự xác nhận)";
}

export function activityActionVerb(a: Activity, inProgress: boolean): string {
  const isVocab = a.link === "/vocabulary";
  const isSpeaking = a.link === "/speaking";
  const isEssay = a.format === "essay";
  if (inProgress) {
    if (isVocab) return "Tiếp tục ôn từ vựng SRS";
    if (isSpeaking) return "Tiếp tục luyện Speaking";
    if (isEssay) return "Tiếp tục bài Writing";
    return "Tiếp tục buổi luyện Writing";
  }
  if (isVocab) return `Bắt đầu ôn SRS (${a.minutes} phút)`;
  if (isSpeaking) return `Bắt đầu luyện Speaking (${a.minutes} phút)`;
  if (isEssay) return `Bắt đầu bài Writing (${a.minutes} phút)`;
  return `Bắt đầu buổi Writing (${a.minutes} phút)`;
}

export type GoalValidation = {
  configured: boolean;
  valid: boolean;
  missing: string[];
  expiredDeadline: boolean;
  summaryText: string;
};

export function validateGoalSummary(goal: StudyGoal | null, today: string): GoalValidation {
  if (!goal) {
    return {
      configured: false,
      valid: false,
      missing: ["band mục tiêu", "ngày thi", "quỹ thời gian"],
      expiredDeadline: false,
      summaryText: "",
    };
  }
  const missing: string[] = [];
  if (goal.target_band === null || goal.target_band === undefined) {
    missing.push("band mục tiêu");
  }
  let expiredDeadline = false;
  if (!goal.exam_date) {
    missing.push("ngày thi");
  } else if (goal.exam_date <= today) {
    expiredDeadline = true;
  }
  if (!goal.weekly_minutes || goal.weekly_minutes <= 0) {
    missing.push("quỹ thời gian (> 0 phút)");
  }
  const parts: string[] = [];
  if (goal.target_band !== null && goal.target_band !== undefined) {
    parts.push(`Mục tiêu bạn đặt ${goal.target_band}`);
  }
  if (goal.exam_date) {
    parts.push(`Thi ${formatDate(goal.exam_date)}`);
  }
  if (goal.time_basis === "daily" && goal.daily_minutes !== null && goal.daily_minutes !== undefined) {
    parts.push(`${goal.daily_minutes} phút/ngày (${goal.weekly_minutes ?? 0} phút/tuần)`);
  } else if (goal.weekly_minutes !== null && goal.weekly_minutes !== undefined) {
    parts.push(`${goal.weekly_minutes} phút/tuần`);
  }
  return {
    configured: true,
    valid: missing.length === 0 && !expiredDeadline,
    missing,
    expiredDeadline,
    summaryText: parts.join(" · "),
  };
}

export type ProposalDiff = {
  preservedProgressCount: number;
  unchangedCount: number;
  added: Activity[];
  movedOrResized: { activity: Activity; prevDate: string; prevMinutes: number }[];
  removed: Activity[];
  totalNewMinutes: number;
  totalActivities: number;
  weekCount: number;
  priorityTargetedCount: number;
  priorityRatioText: string;
};

export function computeProposalDiff(current: Plan | undefined, proposal: Plan, ledger: Activity[]): ProposalDiff {
  const preservedProgressCount = ledger.filter((a) => a.status === "completed" || a.status === "in_progress").length;
  const ledgerDoneOrActive = new Set(
    ledger.filter((a) => a.status === "completed" || a.status === "in_progress").map((a) => a.id),
  );
  const currentPlanned = new Map<string, Activity>();
  for (const a of current?.activities || []) {
    if (!ledgerDoneOrActive.has(a.id) && a.status === "planned") {
      currentPlanned.set(a.id, a);
    }
  }
  const proposalIds = new Set(proposal.activities.map((a) => a.id));
  let unchangedCount = 0;
  const added: Activity[] = [];
  const movedOrResized: { activity: Activity; prevDate: string; prevMinutes: number }[] = [];

  for (const a of proposal.activities) {
    const prev = currentPlanned.get(a.id);
    if (!prev) {
      added.push(a);
    } else if (prev.date !== a.date || prev.minutes !== a.minutes) {
      movedOrResized.push({
        activity: a,
        prevDate: prev.date,
        prevMinutes: prev.minutes,
      });
    } else {
      unchangedCount += 1;
    }
  }
  const removed = [...currentPlanned.values()].filter((a) => !proposalIds.has(a.id));
  const totalNewMinutes = proposal.activities.reduce((s, a) => s + a.minutes, 0);
  const weekCount = new Set(proposal.activities.map((a) => a.week)).size;
  const prioritySet = new Set(proposal.priorities);
  const priorityTargetedCount = proposal.activities.filter((a) => a.memory_id && prioritySet.has(a.memory_id)).length;
  const priorityRatioText = !proposal.priorities.length
    ? "N/A (khởi đầu / củng cố)"
    : proposal.activities.length > 0
      ? `${priorityTargetedCount}/${proposal.activities.length} buổi (${Math.round((priorityTargetedCount / proposal.activities.length) * 100)}%)`
      : "N/A";

  return {
    preservedProgressCount,
    unchangedCount,
    added,
    movedOrResized,
    removed,
    totalNewMinutes,
    totalActivities: proposal.activities.length,
    weekCount,
    priorityTargetedCount,
    priorityRatioText,
  };
}

export type ReturnContext = {
  tab?: string;
  week?: string;
  view?: "roadmap" | "list";
  memoryFilter?: string;
  planId?: string;
};

const RETURN_CONTEXT_KEY = "uc05:return-context";

export function saveReturnContext(ctx: ReturnContext): void {
  try {
    window.sessionStorage.setItem(RETURN_CONTEXT_KEY, JSON.stringify(ctx));
  } catch {
    // Ignore storage unavailability in restricted browser contexts.
  }
}

export function readReturnContext(): ReturnContext | null {
  try {
    const raw = window.sessionStorage.getItem(RETURN_CONTEXT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ReturnContext;
  } catch {
    return null;
  }
}

export function consumeReturnContext(): ReturnContext | null {
  const parsed = readReturnContext();
  if (parsed) clearReturnContext();
  return parsed;
}

export function clearReturnContext(): void {
  try {
    window.sessionStorage.removeItem(RETURN_CONTEXT_KEY);
  } catch {
    // Ignore storage unavailability.
  }
}

export type FocalPhase = "welcome" | "ready" | "searching" | "thinking" | "celebrate" | "encourage" | "error";

export type FocalAction =
  | { type: "reload"; label: string }
  | { type: "goto_goal"; label: string }
  | { type: "create_proposal"; label: string }
  | { type: "open_proposal"; label: string }
  | { type: "resume_link"; label: string; to: string }
  | { type: "open_activity"; label: string; activity: Activity }
  | { type: "goto_review"; label: string };

export type FocalSummary = {
  mascotPhase: FocalPhase;
  eyebrow: string;
  title: string;
  description: string;
  primary: FocalAction | null;
  secondary?: FocalAction | null;
  tertiary?: FocalAction | null;
};

function addIsoDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

function pythonWeekday(isoDate: string): number {
  const d = new Date(isoDate + "T12:00:00Z");
  return (d.getUTCDay() + 6) % 7;
}

/**
 * Tìm ngày học hợp lệ sớm nhất từ max(today + 1, srs_due_on) trước exam_date
 * thỏa các ràng buộc tải ngày/tuần và tỉ lệ điểm yếu ưu tiên của planner.
 */
export function findNextRescheduleDate(
  activity: Activity,
  plan: Plan | undefined,
  ledger: Activity[],
  goal: StudyGoal | null,
  today: string,
): string | null {
  if (!plan || !goal?.exam_date || !goal?.weekly_minutes || !today) return null;
  if (goal.exam_date <= today) return null;
  if (activity.format === "essay" && activity.minutes < 40) return null;

  const startedIds = new Set(
    ledger.filter((a) => a.status === "in_progress" || a.status === "completed").map((a) => a.id),
  );
  if (startedIds.has(activity.id)) return null;

  const ledgerStatus = new Map(ledger.map((a) => [a.id, a.status]));
  const planned = plan.activities.filter((a) => {
    if (a.id === activity.id || startedIds.has(a.id)) return false;
    return (ledgerStatus.get(a.id) ?? a.status) === "planned";
  });

  const dailyCount = new Map<string, number>();
  const dailyMinutes = new Map<string, number>();
  const weeklySpent = new Map<string, number>();
  const weeklyPlanned = new Map<string, number>();
  const weeklyPlannedCount = new Map<string, number>();
  const weeklyPriorityCount = new Map<string, number>();
  const priorities = new Set(plan.priorities || []);

  for (const entry of ledger) {
    if (entry.status === "in_progress" || entry.status === "completed") {
      dailyCount.set(entry.date, (dailyCount.get(entry.date) || 0) + 1);
      dailyMinutes.set(entry.date, (dailyMinutes.get(entry.date) || 0) + entry.minutes);
      weeklySpent.set(entry.week, (weeklySpent.get(entry.week) || 0) + entry.minutes);
    }
  }

  for (const a of planned) {
    dailyCount.set(a.date, (dailyCount.get(a.date) || 0) + 1);
    dailyMinutes.set(a.date, (dailyMinutes.get(a.date) || 0) + a.minutes);
    weeklyPlanned.set(a.week, (weeklyPlanned.get(a.week) || 0) + a.minutes);
    weeklyPlannedCount.set(a.week, (weeklyPlannedCount.get(a.week) || 0) + 1);
    if (a.memory_id && priorities.has(a.memory_id)) {
      weeklyPriorityCount.set(a.week, (weeklyPriorityCount.get(a.week) || 0) + 1);
    }
  }

  const studyDays = new Set(goal.study_days && goal.study_days.length > 0 ? goal.study_days : [0, 1, 2, 3, 4, 5, 6]);
  const tomorrow = addIsoDays(today, 1);
  const start = activity.srs_due_on && activity.srs_due_on > tomorrow ? activity.srs_due_on : tomorrow;
  const isPriority = Boolean(activity.memory_id && priorities.has(activity.memory_id));

  let cursor = start;
  for (let step = 0; step < 730 && cursor < goal.exam_date; step += 1) {
    if (cursor !== activity.date && studyDays.has(pythonWeekday(cursor))) {
      const dayCount = dailyCount.get(cursor) || 0;
      const dayMins = dailyMinutes.get(cursor) || 0;
      const wk = weekOf(cursor);
      const wkMins = (weeklySpent.get(wk) || 0) + (weeklyPlanned.get(wk) || 0);
      const wkItems = (weeklyPlannedCount.get(wk) || 0) + 1;
      const wkPriority = (weeklyPriorityCount.get(wk) || 0) + (isPriority ? 1 : 0);

      const fitsDailyCount = dayCount + 1 <= 2;
      const fitsDailyMinutes =
        goal.time_basis !== "daily" || !goal.daily_minutes || dayMins + activity.minutes <= goal.daily_minutes;
      const fitsWeeklyLoad = wkItems <= 10;
      const fitsWeeklyBudget = wkMins + activity.minutes <= goal.weekly_minutes;
      const fitsPriorityRatio = priorities.size === 0 || 10 * wkPriority >= 7 * wkItems;

      if (fitsDailyCount && fitsDailyMinutes && fitsWeeklyLoad && fitsWeeklyBudget && fitsPriorityRatio) {
        return cursor;
      }
    }
    cursor = addIsoDays(cursor, 1);
  }
  return null;
}

export function resolveFocalSummary(params: {
  data: StudySnapshot | null;
  error: string;
  busy: boolean;
  current: Plan | undefined;
  proposal: Plan | undefined;
  next: Activity | undefined;
  weekActivities: Activity[];
  today: string;
}): FocalSummary {
  const { data, error, busy, current, proposal, next, weekActivities, today } = params;

  if (!data) {
    if (error) {
      return {
        mascotPhase: "error",
        eyebrow: "CHƯA TẢI ĐƯỢC DỮ LIỆU",
        title: "Chưa kết nối được kế hoạch học",
        description: error,
        primary: { type: "reload", label: "Tải lại trạng thái" },
      };
    }
    return {
      mascotPhase: "searching",
      eyebrow: "ĐANG CHUẨN BỊ",
      title: "Đang tải lộ trình học của bạn…",
      description: "Kiểm tra mục tiêu, tiến độ và lịch ôn đang lưu.",
      primary: null,
    };
  }

  const goalCheck = validateGoalSummary(data.goal, today);

  if (!current) {
    if (!goalCheck.configured) {
      return {
        mascotPhase: "welcome",
        eyebrow: "BƯỚC ĐẦU TIÊN",
        title: "Thiết lập mục tiêu để tạo lộ trình",
        description: "Chỉ cần mục tiêu bạn đặt, ngày thi và quỹ thời gian thực tế để xếp kế hoạch phù hợp.",
        primary: { type: "goto_goal", label: "Thiết lập mục tiêu học" },
      };
    }
    if (!goalCheck.valid) {
      const issue = goalCheck.expiredDeadline
        ? `Ngày thi (${formatDate(data.goal!.exam_date!)}) đã qua hoặc là hôm nay`
        : `Còn thiếu ${goalCheck.missing.join(", ")}`;
      return {
        mascotPhase: "encourage",
        eyebrow: "THIẾU THÔNG TIN MỤC TIÊU",
        title: issue,
        description: "Phần bạn đã nhập vẫn được giữ. Bổ sung thông tin còn thiếu trước khi chuẩn bị đề xuất.",
        primary: {
          type: "goto_goal",
          label: goalCheck.expiredDeadline ? "Cập nhật ngày thi mới" : "Bổ sung mục tiêu & thời gian",
        },
      };
    }
    if (proposal) {
      if (proposal.needs_review) {
        return {
          mascotPhase: "encourage",
          eyebrow: "ĐỀ XUẤT ĐÃ LỖI THỜI",
          title: "Đề xuất chờ duyệt cần được tạo lại",
          description: "Mục tiêu hoặc hồ sơ đã đổi sau khi tạo đề xuất này. Hãy cập nhật trước khi áp dụng.",
          primary: {
            type: "create_proposal",
            label: busy ? "Đang cập nhật đề xuất…" : "Cập nhật đề xuất mới",
          },
        };
      }
      return {
        mascotPhase: "ready",
        eyebrow: "ĐỀ XUẤT CHỜ DUYỆT",
        title: `Đã có đề xuất ${proposal.activities.length} buổi học`,
        description: "Xem thay đổi, thời lượng từng tuần và xác nhận áp dụng khi phù hợp.",
        primary: { type: "open_proposal", label: "Xem & áp dụng đề xuất" },
      };
    }
    return {
      mascotPhase: "ready",
      eyebrow: "CHƯA CÓ KẾ HOẠCH ÁP DỤNG",
      title: "Sẵn sàng chuẩn bị đề xuất đầu tiên",
      description: `${goalCheck.summaryText}. ${
        data.memories.length
          ? "Ưu tiên các điểm cần cải thiện có căn cứ."
          : "Chưa có bài chấm: hệ thống sẽ tạo bài khởi đầu, không bịa điểm yếu."
      }`,
      primary: {
        type: "create_proposal",
        label: busy ? "Đang chuẩn bị đề xuất…" : "Chuẩn bị đề xuất kế hoạch",
      },
    };
  }

  if (next) {
    const state = activityState(next, data.ledger, today);
    const subject = activitySubject(next);
    const stage = STAGE_LABELS[next.stage || ""] || "Luyện tập";
    if (state === "in_progress") {
      return {
        mascotPhase: "ready",
        eyebrow: `ĐANG LÀM DỞ · ${subject.toUpperCase()} · ~${next.minutes} PHÚT`,
        title: next.title,
        description: next.why || "Tiếp tục đúng bản nháp và tiến độ đã lưu; kết quả hoàn thành sẽ tự nối về lộ trình.",
        primary: {
          type: "resume_link",
          label: activityActionVerb(next, true),
          to: `/study/learn/${next.id}`,
        },
        secondary: {
          type: "open_activity",
          label: "Xem chi tiết",
          activity: next,
        },
      };
    }
    if (current.needs_review) {
      return {
        mascotPhase: "encourage",
        eyebrow: "KẾ HOẠCH CẦN XEM LẠI",
        title: "Mục tiêu hoặc hồ sơ đã thay đổi",
        description:
          "Lịch sử đã học được giữ nguyên. Cần cập nhật và áp dụng kế hoạch mới trước khi bắt đầu buổi học mới.",
        primary:
          proposal && !proposal.needs_review
            ? { type: "open_proposal", label: "Xem đề xuất cập nhật" }
            : {
                type: "create_proposal",
                label: busy ? "Đang chuẩn bị…" : "Chuẩn bị đề xuất cập nhật",
              },
        secondary: {
          type: "open_activity",
          label: "Xem chi tiết tuần",
          activity: next,
        },
      };
    }
    const pendingSecondary: FocalAction | undefined =
      proposal && !proposal.needs_review ? { type: "open_proposal", label: "Xem đề xuất mới" } : undefined;
    if (state === "today") {
      return {
        mascotPhase: "ready",
        eyebrow: `HÔM NAY · ${subject.toUpperCase()} · ~${next.minutes} PHÚT · ${stage.toUpperCase()}`,
        title: next.title,
        description: next.why || "Bắt đầu ngay buổi hôm nay hoặc mở chi tiết để xem căn cứ và điều kiện hoàn thành.",
        primary: {
          type: "open_activity",
          label: `Bước tiếp theo: ${next.title}`,
          activity: next,
        },
        secondary: {
          type: "resume_link",
          label: activityActionVerb(next, false),
          to: `/study/learn/${next.id}`,
        },
        tertiary: pendingSecondary,
      };
    }
    return {
      mascotPhase: "ready",
      eyebrow: `SẮP TỚI (${formatShortDate(next.date)}) · ${subject.toUpperCase()} · ~${next.minutes} PHÚT`,
      title: next.title,
      description: "Hôm nay chưa có buổi đến lịch. Bạn có thể xem trước hoặc đề xuất đổi lịch nếu muốn học sớm hơn.",
      primary: {
        type: "open_activity",
        label: `Bước tiếp theo: ${next.title}`,
        activity: next,
      },
      secondary: pendingSecondary,
    };
  }

  if (current.needs_review) {
    return {
      mascotPhase: "encourage",
      eyebrow: "KẾ HOẠCH CẦN XEM LẠI",
      title: "Mục tiêu hoặc hồ sơ đã thay đổi",
      description: "Hãy chuẩn bị và áp dụng đề xuất mới phù hợp với mục tiêu hiện tại.",
      primary:
        proposal && !proposal.needs_review
          ? { type: "open_proposal", label: "Xem đề xuất cập nhật" }
          : {
              type: "create_proposal",
              label: busy ? "Đang chuẩn bị…" : "Chuẩn bị đề xuất mới",
            },
    };
  }

  const orderedWeek = [...weekActivities].sort((a, b) => a.date.localeCompare(b.date));
  const weekCompleted = orderedWeek.filter((a) => activityState(a, data.ledger, today) === "completed").length;
  const firstOverdue = orderedWeek.find((a) => activityState(a, data.ledger, today) === "overdue");

  if (firstOverdue) {
    return {
      mascotPhase: "encourage",
      eyebrow: "CẦN ĐỔI LỊCH HOẶC BỎ QUA",
      title: `Có ${current.overdue_count || 1} buổi đã qua ngày dự kiến`,
      description:
        "Không tính là trả lời sai và không tự dồn lịch. Mở buổi quá ngày để đổi sang ngày phù hợp hoặc bỏ qua.",
      primary: {
        type: "open_activity",
        label: `Đổi lịch: ${firstOverdue.title}`,
        activity: firstOverdue,
      },
    };
  }

  if (orderedWeek.length > 0 && weekCompleted === orderedWeek.length) {
    return {
      mascotPhase: "celebrate",
      eyebrow: "HOÀN THÀNH CHẶNG TUẦN NÀY",
      title: `Đã ghi nhận đủ ${weekCompleted}/${orderedWeek.length} buổi học`,
      description: "Xem lại kết quả đã ghi nhận và bước tiếp theo; hoàn thành chưa đồng nghĩa tăng band IELTS.",
      primary: { type: "goto_review", label: "Nhìn lại kết quả" },
    };
  }

  return {
    mascotPhase: "welcome",
    eyebrow: "CHƯA CÓ VIỆC MỚI",
    title: "Tuần này chưa còn buổi học khả thi",
    description: "Chọn tuần khác, bổ sung bài luyện ngoài lịch bên dưới hoặc điều chỉnh mục tiêu/quỹ thời gian.",
    primary: { type: "goto_review", label: "Xem tổng hợp & bước tiếp theo" },
  };
}
