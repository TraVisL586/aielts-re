import { ArrowRight, BookOpen, CalendarClock, Check, RefreshCw, Sparkles, Target } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { Mascot, useMascotPhase } from "../../brand";
import {
  Button,
  ClayButton,
  clearWorkspaceScrollPositions,
  ConfirmDialog,
  DemoDataNotice,
  Dialog,
  EmptyState,
  ErrorState,
  Field,
  GlassSurface,
  Input,
  LoadingState,
  PageHeader,
  Select,
  tabId,
  tabPanelId,
  Tabs,
  Textarea,
  Toast,
  useMotion,
} from "../../design-system";
import {
  isDemoDataEnabled,
  studyApi,
  StudyApiError,
  type Activity,
  type Memory,
  type StudySnapshot,
  type StudySource,
} from "../../services/studyService";
import { onSessionExpired } from "../../services/http";
import { useSession } from "../auth";
import { STUDY_MASCOT_MAP } from "./mascotPhase";
import { ProposalCompareView } from "./ProposalCompareView";
import { StudyDemoPanel } from "./StudyDemoPanel";
import { StudyGoalTab, type StudyGoalFeedback } from "./StudyGoalTab";
import { StudyMemoryTab } from "./StudyMemoryTab";
import {
  activityActionVerb,
  activitySubject,
  clearReturnContext,
  findNextRescheduleDate,
  formatDate,
  formatShortDate,
  readReturnContext,
  resolveFocalSummary,
  saveReturnContext,
  validateGoalSummary,
  weekOf,
  type FocalAction,
} from "./studyPresentation";
import { StudyReviewTab } from "./StudyReviewTab";
import { StudyRoadmap } from "./StudyRoadmap";
import styles from "./StudyRoute.module.css";
import { StudySuggestions } from "./StudySuggestions";

type StudyTab = "plan" | "memory" | "goal" | "review";
const VALID_TABS = new Set<StudyTab>(["plan", "memory", "goal", "review"]);

function resolveInitialTab(search: string, fallback?: string): StudyTab {
  const params = new URLSearchParams(search);
  const section = params.get("section");
  if (section === "goal" || section === "privacy") return "goal";
  if (section === "memory" || params.get("memory")) return "memory";
  if (section === "suggestions" || section === "plan") return "plan";
  const tab = params.get("tab") as StudyTab | null;
  if (tab && VALID_TABS.has(tab)) return tab;
  if (fallback && VALID_TABS.has(fallback as StudyTab)) return fallback as StudyTab;
  return "plan";
}

function StudyWorkspace({ ownerKey }: { ownerKey: string }) {
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const { reduced } = useMotion();
  const initialReturn = useRef(readReturnContext());

  const sectionParam = params.get("section");
  const [data, setData] = useState<StudySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<StudyTab>(() => resolveInitialTab(location.search, initialReturn.current?.tab));
  const [viewMode, setViewMode] = useState<"roadmap" | "list">(initialReturn.current?.view || "roadmap");
  const [proposalOpen, setProposalOpen] = useState(() => params.get("review_proposal") === "1");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [errorCode, setErrorCode] = useState("");
  const [rejectError, setRejectError] = useState("");
  const [notice, setNotice] = useState("");
  const [goalFeedback, setGoalFeedback] = useState<StudyGoalFeedback | null>(null);

  const [band, setBand] = useState("6.5");
  const [exam, setExam] = useState("");
  const [minutes, setMinutes] = useState("180");
  const [timeBasis, setTimeBasis] = useState<"daily" | "weekly">("daily");
  const [dailyMinutes, setDailyMinutes] = useState("30");
  const [studyCue, setStudyCue] = useState("");
  const [studyDays, setStudyDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [sessionMinutes, setSessionMinutes] = useState("25");

  const [deleteItem, setDeleteItem] = useState<Memory | null>(null);
  const [editItem, setEditItem] = useState<Memory | null>(null);
  const [description, setDescription] = useState("");
  const [note, setNote] = useState("");
  const [disputed, setDisputed] = useState(false);
  const [week, setWeek] = useState(initialReturn.current?.week || "");
  const [sourceView, setSourceView] = useState<StudySource | null>(null);
  const [scheduleItem, setScheduleItem] = useState<Activity | null>(null);
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleMinutes, setScheduleMinutes] = useState("25");
  const [eraseOpen, setEraseOpen] = useState(false);
  const [eraseTyped, setEraseTyped] = useState("");
  const [eraseIncludeVocab, setEraseIncludeVocab] = useState(false);
  const [openRequest, setOpenRequest] = useState<{
    id: string;
    seq: number;
    trigger?: HTMLElement | null;
  } | null>(null);

  const [motionEnabled, setMotionEnabled] = useState(() => {
    try {
      return !reduced && localStorage.getItem("uc05-motion") !== "off";
    } catch {
      return !reduced;
    }
  });

  const gate = useRef(false);
  const goalFeedbackRef = useRef<HTMLDivElement>(null);
  const proposalSection = useRef<HTMLDivElement>(null);
  const pendingCommand = useRef<{ key: string; body: Record<string, unknown> } | null>(null);

  const accept = useCallback((result: StudySnapshot) => {
    setData(result);
    if (result.goal) {
      setBand(String(result.goal.target_band ?? 6.5));
      setExam(result.goal.exam_date ?? "");
      setMinutes(String(result.goal.weekly_minutes ?? 180));
    }
    setTimeBasis(result.goal?.time_basis ?? (result.goal ? "weekly" : "daily"));
    setDailyMinutes(String(result.goal?.daily_minutes ?? 30));
    setStudyCue(result.goal?.study_cue ?? "");
    setStudyDays(result.goal?.study_days ?? [0, 1, 2, 3, 4, 5, 6]);
    setSessionMinutes(String(result.goal?.session_minutes ?? 25));
  }, []);

  const loadSnapshot = useCallback(
    async (atGoal = false) => {
      setLoading(true);
      setError("");
      setErrorCode("");
      try {
        const result = await studyApi<StudySnapshot>();
        accept(result);
        if (atGoal) {
          setGoalFeedback({
            kind: result.goal ? "success" : "info",
            text: result.goal
              ? "Đã tải lại mục tiêu đã lưu. Các ô bên trên hiển thị giá trị hiện tại."
              : "Chưa có mục tiêu đã lưu. Hãy điền thông tin và lưu lại.",
          });
        }
      } catch (err) {
        const message = (err as Error).message;
        const code = err instanceof StudyApiError ? err.code : "";
        setErrorCode(code);
        if (atGoal) {
          setGoalFeedback({ kind: "error", text: message });
        } else {
          setError(message);
        }
      } finally {
        setLoading(false);
      }
    },
    [accept],
  );

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot, ownerKey]);

  const scheduleLinkHandled = useRef<string | null>(null);
  useEffect(() => {
    const aid = params.get("reschedule_activity");
    if (!data || !aid || scheduleLinkHandled.current === aid) return;
    scheduleLinkHandled.current = aid;
    const activity = data.plans.find((p) => p.status === "applied")?.activities.find((a) => a.id === aid);
    if (!activity) {
      setError("Buổi học không còn trong kế hoạch đang áp dụng.");
      return;
    }
    setScheduleItem(activity);
    setScheduleDate(activity.date > data.today ? activity.date : data.today);
    setScheduleMinutes(String(activity.minutes));
    setTab("plan");
  }, [data, params]);

  const openActivityHandled = useRef<string | null>(null);
  useEffect(() => {
    const aid = params.get("open_activity");
    if (!data || !aid || openActivityHandled.current === aid) return;
    openActivityHandled.current = aid;
    const target =
      data.plans.find((p) => p.status === "applied")?.activities.find((a) => a.id === aid) ||
      data.ledger.find((a) => a.id === aid);
    if (!target) {
      setError("Buổi học tiếp theo không còn trong kế hoạch đang áp dụng.");
      return;
    }
    setTab("plan");
    setWeek(target.week);
    setOpenRequest((prev) => ({ id: target.id, seq: (prev?.seq || 0) + 1 }));
  }, [data, params]);

  useEffect(() => {
    const requestedTab = params.get("tab") as StudyTab | null;
    const requestedSection = params.get("section");
    if (requestedSection === "goal" || requestedSection === "privacy") setTab("goal");
    else if (requestedSection === "memory" || params.get("memory")) setTab("memory");
    else if (requestedSection === "suggestions" || requestedSection === "plan") setTab("plan");
    else if (requestedTab && VALID_TABS.has(requestedTab)) setTab(requestedTab);
    if (params.get("review_proposal") === "1") setProposalOpen(true);
  }, [params]);

  useEffect(() => {
    if (!data) return;
    clearReturnContext();
  }, [data]);

  const dirty =
    Boolean(data) &&
    (band !== String(data?.goal?.target_band ?? 6.5) ||
      exam !== (data?.goal?.exam_date ?? "") ||
      minutes !== String(data?.goal?.weekly_minutes ?? 180) ||
      sessionMinutes !== String(data?.goal?.session_minutes ?? 25) ||
      JSON.stringify(studyDays) !== JSON.stringify(data?.goal?.study_days ?? [0, 1, 2, 3, 4, 5, 6]) ||
      timeBasis !== (data?.goal?.time_basis ?? (data?.goal ? "weekly" : "daily")) ||
      (timeBasis === "daily" && dailyMinutes !== String(data?.goal?.daily_minutes ?? 30)) ||
      studyCue !== (data?.goal?.study_cue ?? ""));

  useEffect(() => {
    if (!dirty || isDemoDataEnabled()) return undefined;
    const unload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, [dirty]);

  function switchTab(nextTab: StudyTab) {
    if (nextTab === tab) return;
    setTab(nextTab);
    const nextParams = new URLSearchParams(paramsRef.current);
    nextParams.set("tab", nextTab);
    nextParams.delete("section");
    setParams(nextParams, { replace: true });
  }

  function toggleMotion() {
    setMotionEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("uc05-motion", next ? "on" : "off");
      } catch {
        /* Optional preference. */
      }
      return next;
    });
  }

  async function mutate(path: string, extra: Record<string, unknown> = {}, message = "Đã lưu thay đổi.") {
    if (!data || gate.current) return;
    if (path === "/goal" && data.goal && !dirty) {
      setGoalFeedback({
        kind: "success",
        text: "Mục tiêu này đã được lưu. Bạn có thể xem kế hoạch tuần và chuẩn bị đề xuất.",
      });
      return;
    }
    gate.current = true;
    setBusy(true);
    setError("");
    setErrorCode("");
    setRejectError("");
    setNotice("");
    if (path === "/goal") {
      setGoalFeedback({ kind: "saving", text: "Đang lưu mục tiêu…" });
    }
    const key = JSON.stringify({ path, extra, revision: data.revision });
    if (pendingCommand.current?.key !== key) {
      pendingCommand.current = {
        key,
        body: {
          revision: data.revision,
          request_id: crypto.randomUUID(),
          ...extra,
        },
      };
    }
    try {
      const result = await studyApi<StudySnapshot>(path, pendingCommand.current.body);
      pendingCommand.current = null;
      accept(result);
      if (path === "/proposals" || path.endsWith("/reschedule")) {
        setProposalOpen(true);
        setOpenRequest(null);
      }
      if (path === "/goal") {
        setGoalFeedback({ kind: "success", text: message });
      } else {
        setNotice(message);
      }
      setDeleteItem(null);
      setEditItem(null);
      setScheduleItem(null);
      setEraseOpen(false);
      setEraseTyped("");
      setEraseIncludeVocab(false);
    } catch (err) {
      const errMessage = (err as Error).message;
      const errStatus = err instanceof StudyApiError ? err.status : 0;
      const errCode = err instanceof StudyApiError ? err.code : "";
      if (path === "/goal") {
        setGoalFeedback({ kind: "error", text: errMessage });
      } else if (path.endsWith("/decision") && extra.action === "reject" && errStatus === 422) {
        setRejectError(errMessage);
      } else {
        setError(errMessage);
        setErrorCode(errCode);
      }
    } finally {
      gate.current = false;
      setBusy(false);
    }
  }

  const current = data?.plans.find((p) => p.status === "applied");
  const proposal = data?.plans.find((p) => p.status === "proposed");
  const retained =
    data?.ledger.filter(
      (a) => a.status === "in_progress" && a.instructions && !current?.activities.some((x) => x.id === a.id),
    ) || [];
  const weeks = [
    ...new Set([...(current?.activities.map((a) => a.week) || []), ...retained.map((a) => a.week)]),
  ].sort();
  const dated = [...retained, ...(current?.activities || [])].sort((a, b) => a.date.localeCompare(b.date));
  const initialActivity =
    dated.find((a) => (data?.ledger.find((x) => x.id === a.id)?.status || a.status) === "in_progress") ||
    dated.find(
      (a) =>
        (data?.ledger.find((x) => x.id === a.id)?.status || a.status) === "planned" && a.date >= (data?.today || ""),
    );
  const selectedWeek = weeks.includes(week)
    ? week
    : initialActivity?.week ||
      weeks.find((w) => w >= weekOf(data?.today || new Date().toISOString().slice(0, 10))) ||
      weeks[weeks.length - 1] ||
      "";
  const activities = current?.activities.filter((a) => a.week === selectedWeek) || [];
  const weekCombined = [...retained.filter((a) => a.week === selectedWeek), ...activities];

  function persistReturnContext() {
    saveReturnContext({
      tab,
      week: selectedWeek,
      view: viewMode,
      memoryFilter: initialReturn.current?.memoryFilter,
      planId: current?.id,
    });
  }

  function openActivityInRoadmap(activity: Activity, triggerEl?: HTMLElement | null) {
    if (activity.week && weeks.includes(activity.week) && activity.week !== selectedWeek) {
      setWeek(activity.week);
    }
    setOpenRequest((prev) => ({
      id: activity.id,
      seq: (prev?.seq || 0) + 1,
      trigger: triggerEl ?? null,
    }));
  }

  function openRescheduleDialog(a: Activity, suggestedDate?: string | null) {
    setScheduleItem(a);
    setScheduleDate(suggestedDate || (a.date > (data?.today || "") ? a.date : data?.today || a.date));
    setScheduleMinutes(String(a.minutes));
  }

  function handleFocalAction(action: FocalAction, triggerEl?: HTMLElement | null) {
    if (action.type === "reload") void loadSnapshot();
    else if (action.type === "goto_goal") switchTab("goal");
    else if (action.type === "goto_review") switchTab("review");
    else if (action.type === "create_proposal") {
      void mutate("/proposals", {}, "Đề xuất đã sẵn sàng để bạn xem. Chưa áp dụng.");
    } else if (action.type === "open_proposal") {
      setTab("plan");
      setProposalOpen(true);
      window.setTimeout(() => {
        proposalSection.current?.scrollIntoView?.({ block: "nearest" });
      }, 40);
    } else if (action.type === "open_activity") {
      openActivityInRoadmap(action.activity, triggerEl);
    }
  }

  const focal = resolveFocalSummary({
    data,
    error,
    busy,
    current,
    proposal,
    next: initialActivity,
    weekActivities: weekCombined,
    today: data?.today || "",
  });

  const goalCheck = validateGoalSummary(data?.goal ?? null, data?.today || "");
  const mascotState = useMascotPhase(STUDY_MASCOT_MAP, busy ? "thinking" : focal.mascotPhase, focal.title);

  function renderRescheduleActions(a: Activity, nextDate: string | null, preferQuickPrimary: boolean) {
    const quickDate = nextDate && nextDate !== a.date ? nextDate : null;
    return (
      <>
        {preferQuickPrimary && quickDate ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={busy}
            iconEnd={<ArrowRight size={15} />}
            onClick={() =>
              void mutate(
                `/activities/${a.id}/reschedule`,
                { date: quickDate, minutes: a.minutes },
                `Đã tạo đề xuất dời buổi học sang ${formatDate(quickDate)}; chưa áp dụng.`,
              )
            }
          >
            Đề xuất dời sang {formatShortDate(quickDate)}
          </Button>
        ) : null}
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => openRescheduleDialog(a, quickDate)}>
          Đề xuất đổi lịch
        </Button>
        {!preferQuickPrimary && quickDate ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            iconEnd={<ArrowRight size={15} />}
            onClick={() =>
              void mutate(
                `/activities/${a.id}/reschedule`,
                { date: quickDate, minutes: a.minutes },
                `Đã tạo đề xuất dời buổi học sang ${formatDate(quickDate)}; chưa áp dụng.`,
              )
            }
          >
            Dời sang {formatShortDate(quickDate)}
          </Button>
        ) : null}
      </>
    );
  }

  function renderSkipButton(a: Activity) {
    return (
      <Button
        variant="ghost"
        size="sm"
        disabled={busy}
        onClick={() =>
          void mutate(`/activities/${a.id}`, { status: "skipped" }, "Đã bỏ qua, không tính là trả lời sai.")
        }
      >
        Bỏ qua
      </Button>
    );
  }

  function activityDetails(a: Activity, preview = false) {
    const recorded = data?.ledger.find((x) => x.id === a.id);
    const progress = recorded?.status || a.status;
    const today = data?.today || "";
    const isPastDue = progress === "planned" && a.date < today;
    const isFuture = progress === "planned" && a.date > today;
    const blockedByPlanReview = Boolean(current?.needs_review && progress !== "in_progress");
    const nextRescheduleDate =
      !preview && progress === "planned" && !blockedByPlanReview
        ? findNextRescheduleDate(a, current, data?.ledger || [], data?.goal ?? null, today)
        : null;
    const src = recorded?.completion_source || a.completion_source;
    const verifiedText =
      src === "uc06_verified"
        ? "có kết quả ôn"
        : src === "uc02_verified"
          ? "có kết quả Writing"
          : src === "uc03_verified"
            ? "có kết quả luyện Speaking"
            : src === "writing_practice_verified"
              ? "có phản hồi bài luyện"
              : src === "writing_practice_assisted"
                ? "hoàn thành hỗ trợ sau nhiều lượt"
                : "tự xác nhận";

    return (
      <div className={styles.activityDetail} key={a.id}>
        <div className={styles.detailSummaryGrid}>
          <div className={styles.detailInfoBox}>
            <span className={styles.detailBoxLabel}>Vì sao được đề xuất</span>
            <p>
              {a.why ||
                (a.memory_id
                  ? "Phục vụ điểm cần cải thiện có căn cứ trong hồ sơ."
                  : "Hoạt động khởi đầu hoặc củng cố.")}
            </p>
          </div>
          <div className={styles.detailInfoBox}>
            <span className={styles.detailBoxLabel}>Sản phẩm &amp; điều kiện hoàn thành</span>
            <p>{a.deliverable || a.done_when || "Hoàn thành các bước bên dưới."}</p>
          </div>
        </div>

        <div className={styles.detailSteps}>
          <h3>Các bước thực hiện</h3>
          {a.steps ? (
            <ol>
              {a.steps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          ) : (
            <p>{a.instructions}</p>
          )}
        </div>

        {a.evidence_ref ? (
          <div className={styles.detailSourceBox}>
            <span className={styles.detailBoxLabel}>Căn cứ từ bài của bạn</span>
            <blockquote>{a.evidence_ref.quote}</blockquote>
            <div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  void studyApi<StudySource>(`/sources/${encodeURIComponent(a.evidence_ref!.attempt_id)}`)
                    .then(setSourceView)
                    .catch((err) => setError((err as Error).message))
                }
              >
                Xem bài nguồn đầy đủ
              </Button>
            </div>
          </div>
        ) : null}

        {a.success_checks && a.success_checks.length > 0 ? (
          <details>
            <summary>Tiêu chí tự kiểm trước khi kết thúc</summary>
            <ul>
              {a.success_checks.map((check, i) => (
                <li key={i}>{check}</li>
              ))}
            </ul>
          </details>
        ) : null}

        {!preview ? (
          progress === "completed" ? (
            <div className={styles.detailStatusBanner} data-tone="success">
              <p>
                <Check size={16} aria-hidden="true" /> Đã hoàn thành · {verifiedText}
              </p>
              <small>Hoàn thành buổi học chưa đồng nghĩa đã khắc phục hoàn toàn điểm yếu hoặc tăng band IELTS.</small>
              <div className={styles.actions}>
                <Button
                  variant="secondary"
                  size="sm"
                  to={`/study/learn/${a.id}`}
                  iconEnd={<ArrowRight size={15} />}
                  onClick={persistReturnContext}
                >
                  Xem buổi học và kết quả
                </Button>
              </div>
            </div>
          ) : progress === "skipped" ? (
            <div className={styles.detailStatusBanner} data-tone="neutral">
              <p>Đã bỏ qua · không tính là trả lời sai. Trạng thái này giữ nguyên trong lịch sử buổi học.</p>
              <div className={styles.actions}>
                {(() => {
                  const nextAfterSkip = dated.find((item) => {
                    if (item.id === a.id) return false;
                    const st = data?.ledger.find((e) => e.id === item.id)?.status || item.status;
                    return st === "in_progress" || (st === "planned" && item.date >= today);
                  });
                  return nextAfterSkip ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      iconEnd={<ArrowRight size={15} />}
                      onClick={() => openActivityInRoadmap(nextAfterSkip)}
                    >
                      Qua bài tiếp theo: {nextAfterSkip.title}
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      iconEnd={<ArrowRight size={15} />}
                      onClick={() => {
                        setOpenRequest(null);
                        switchTab("review");
                      }}
                    >
                      Nhìn lại tiến độ tuần
                    </Button>
                  );
                })()}
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy || !goalCheck.valid}
                  onClick={() => {
                    setOpenRequest(null);
                    void mutate("/proposals", {}, "Đã chuẩn bị đề xuất mới để xếp lại lịch học; chưa áp dụng.");
                  }}
                >
                  Tạo đề xuất xếp lại lịch
                </Button>
                <Button variant="ghost" size="sm" to={a.link || "/writing"} onClick={persistReturnContext}>
                  Tự luyện ngoài lịch ở {activitySubject(a)}
                </Button>
              </div>
            </div>
          ) : blockedByPlanReview ? (
            <div className={styles.detailStatusBanner} data-tone="warning">
              <p role="status">
                Mục tiêu hoặc hồ sơ đã đổi. Cần xem lại kế hoạch trước khi bắt đầu việc mới; việc đang làm vẫn được hoàn
                tất.
              </p>
              <div className={styles.actions}>
                {proposal && !proposal.needs_review ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    iconEnd={<ArrowRight size={15} />}
                    onClick={() => {
                      setOpenRequest(null);
                      setProposalOpen(true);
                    }}
                  >
                    Xem đề xuất cập nhật
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => void mutate("/proposals", {}, "Đề xuất mới đã sẵn sàng để bạn xem. Chưa áp dụng.")}
                  >
                    Chuẩn bị đề xuất mới
                  </Button>
                )}
                <Button variant="ghost" size="sm" to={`/study/learn/${a.id}`} onClick={persistReturnContext}>
                  Xem trước nội dung
                </Button>
              </div>
            </div>
          ) : isPastDue ? (
            <div className={styles.detailStatusBanner} data-tone="warning">
              <p>
                Buổi này dự kiến ngày {formatDate(a.date)} (đã qua ngày). Không tính là trả lời sai; cần đổi lịch sang
                ngày phù hợp để tính đúng quỹ thời gian.
              </p>
              <div className={styles.actions}>
                {renderRescheduleActions(a, nextRescheduleDate, true)}
                {renderSkipButton(a)}
              </div>
            </div>
          ) : isFuture ? (
            <div className={styles.detailStatusBanner} data-tone="info">
              <p>Buổi này mở vào {formatDate(a.date)}. Để học sớm hơn, hãy chọn ngày khác rồi áp dụng đề xuất mới.</p>
              <div className={styles.actions}>
                {renderRescheduleActions(a, nextRescheduleDate, false)}
                <Button variant="secondary" size="sm" to={`/study/learn/${a.id}`} onClick={persistReturnContext}>
                  Xem trước buổi học
                </Button>
                {a.link === "/writing" ? (
                  <Button variant="secondary" size="sm" to="/writing">
                    Luyện Writing ngoài lịch
                  </Button>
                ) : null}
                {renderSkipButton(a)}
              </div>
            </div>
          ) : (
            <>
              <div className={styles.actions}>
                <Button
                  variant="secondary"
                  size="sm"
                  to={`/study/learn/${a.id}`}
                  iconEnd={<ArrowRight size={15} />}
                  onClick={persistReturnContext}
                >
                  {activityActionVerb(a, progress === "in_progress")}
                </Button>
                {progress === "planned" ? renderRescheduleActions(a, nextRescheduleDate, false) : null}
                {renderSkipButton(a)}
              </div>
              <details className={styles.offline}>
                <summary>Tôi đã học ngoài ứng dụng</summary>
                <p>
                  Chỉ dùng khi bạn đã tự thực hiện và tự kiểm sản phẩm ngoài hệ thống. Đây là tự xác nhận, không phải
                  kết quả do AI hay phiên ôn từ vựng kiểm chứng.
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={
                    busy ||
                    (a.date !== today && progress !== "in_progress") ||
                    Boolean(current?.needs_review && progress !== "in_progress")
                  }
                  onClick={() =>
                    void mutate(
                      `/activities/${a.id}`,
                      { status: "completed" },
                      "Đã ghi tự xác nhận hoàn thành; chưa kết luận cải thiện.",
                    )
                  }
                >
                  Tự xác nhận xong
                </Button>
              </details>
            </>
          )
        ) : null}
      </div>
    );
  }

  const demoEnabled = isDemoDataEnabled();
  const canUsePrimaryFocalClay = !(tab === "plan" && proposalOpen && proposal);

  function renderFocalButton(action: FocalAction, primary: boolean) {
    const useClay = primary && canUsePrimaryFocalClay;
    if (action.type === "resume_link") {
      if (useClay) {
        return (
          <ClayButton
            key={action.label}
            to={action.to}
            iconEnd={<ArrowRight size={17} />}
            onClick={persistReturnContext}
          >
            {action.label}
          </ClayButton>
        );
      }
      return (
        <Button
          key={action.label}
          variant="secondary"
          to={action.to}
          iconEnd={<ArrowRight size={17} />}
          onClick={persistReturnContext}
        >
          {action.label}
        </Button>
      );
    }
    const disabled = busy && (action.type === "create_proposal" || action.type === "reload");
    if (useClay) {
      return (
        <ClayButton
          key={action.label}
          disabled={disabled}
          iconStart={action.type === "create_proposal" ? <RefreshCw size={16} /> : undefined}
          iconEnd={action.type !== "create_proposal" ? <ArrowRight size={17} /> : undefined}
          onClick={(event) => handleFocalAction(action, event.currentTarget)}
        >
          {action.label}
        </ClayButton>
      );
    }
    return (
      <Button
        key={action.label}
        variant={primary ? "secondary" : "ghost"}
        size="sm"
        disabled={disabled}
        iconStart={action.type === "create_proposal" ? <RefreshCw size={15} /> : undefined}
        iconEnd={action.type !== "create_proposal" ? <ArrowRight size={15} /> : undefined}
        onClick={(event) => handleFocalAction(action, event.currentTarget)}
      >
        {action.label}
      </Button>
    );
  }

  return (
    <div className={styles.page}>
      <PageHeader
        title="Lộ trình học"
        description="Theo dõi mục tiêu tự đặt, hồ sơ điểm cần cải thiện có trích dẫn và kế hoạch tuần."
      />

      {demoEnabled ? <DemoDataNotice scope="Lộ trình học" /> : null}

      <Toast open={Boolean(notice)} tone="info" message={notice} onDismiss={() => setNotice("")} />

      {loading && !data ? (
        <LoadingState label="Đang tải kế hoạch học của bạn…" />
      ) : !data ? (
        <ErrorState
          title={errorCode === "PENDING_ERASURE" ? "Tài khoản đang chờ xóa dữ liệu" : undefined}
          message={error || "Chưa tải được kế hoạch học tập."}
          onRetry={errorCode === "PENDING_ERASURE" ? undefined : () => void loadSnapshot()}
          retryLabel="Tải lại trạng thái"
          secondaryAction={
            errorCode === "PENDING_ERASURE" ? (
              <Button variant="secondary" to="/account">
                Kiểm tra tài khoản
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {error ? (
            <div role="alert" className={styles.inlineAlert}>
              <p>{error}</p>
              <Button variant="secondary" size="sm" disabled={busy} onClick={() => void loadSnapshot()}>
                Tải lại trạng thái
              </Button>
            </div>
          ) : null}

          {data.expired ? (
            <div className={styles.noticeBanner} role="status">
              <p>
                Nội dung cũ đã hết hạn lưu giữ (365 ngày không hoạt động). Hãy thiết lập lại mục tiêu; lựa chọn không
                dùng lại mục đã xoá vẫn được giữ.
              </p>
            </div>
          ) : null}

          {data.budget_notice ? (
            <div className={styles.noticeBanner} role="status">
              <p>{data.budget_notice}</p>
            </div>
          ) : null}

          <Tabs
            idBase="study-tabs"
            label="Kế hoạch học"
            value={tab}
            onChange={switchTab}
            items={[
              {
                value: "plan",
                label: (
                  <>
                    <span>Kế hoạch tuần</span>
                    {proposal ? (
                      <span className={styles.tabBadge}>{proposal.needs_review ? "Cần cập nhật" : "Đề xuất mới"}</span>
                    ) : null}
                  </>
                ),
              },
              {
                value: "memory",
                label: (
                  <>
                    <span>Điểm cần cải thiện</span>
                    {data.pending_sources > 0 ? (
                      <span className={styles.tabBadge}>{data.pending_sources} chờ</span>
                    ) : null}
                  </>
                ),
              },
              { value: "goal", label: "Mục tiêu & thời gian" },
              { value: "review", label: "Nhìn lại" },
            ]}
          />

          <div role="tabpanel" id={tabPanelId("study-tabs", tab)} aria-labelledby={tabId("study-tabs", tab)}>
            {tab === "plan" ? (
              <div className={styles.stack}>
                <GlassSurface as="section" tier="card" radius="xl" padding="lg" className={styles.focalCard}>
                  <div className={styles.focalMascot}>
                    <Mascot state={mascotState} size={60} decorative />
                  </div>
                  <div className={styles.focalBody}>
                    <span className={styles.focalEyebrow}>
                      <CalendarClock size={14} aria-hidden="true" />
                      {focal.eyebrow}
                    </span>
                    <h2>{focal.title}</h2>
                    <p>{focal.description}</p>
                  </div>
                  <div className={styles.focalActions}>
                    {focal.primary ? renderFocalButton(focal.primary, true) : null}
                    {focal.secondary ? renderFocalButton(focal.secondary, false) : null}
                    {focal.tertiary ? renderFocalButton(focal.tertiary, false) : null}
                    {data.goal && focal.primary?.type !== "create_proposal" ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busy}
                        iconStart={<Sparkles size={14} />}
                        onClick={() => void mutate("/proposals", {}, "Đề xuất đã sẵn sàng để bạn xem. Chưa áp dụng.")}
                      >
                        Chuẩn bị đề xuất
                      </Button>
                    ) : null}
                  </div>
                </GlassSurface>

                {!data.goal && !proposal ? (
                  <EmptyState
                    illustration={<Target size={36} aria-hidden="true" />}
                    title="Bắt đầu từ điều bạn hướng tới"
                    description="Lưu mục tiêu từng phần; bổ sung ngày thi và quỹ thời gian trước khi tạo đề xuất. Chưa có bài làm vẫn có thể dùng kế hoạch khởi đầu."
                    action={
                      <Button variant="secondary" onClick={() => switchTab("goal")}>
                        Thiết lập mục tiêu
                      </Button>
                    }
                  />
                ) : null}

                {data.goal && !goalCheck.valid && !current && !proposal ? (
                  <EmptyState
                    illustration={<Target size={36} aria-hidden="true" />}
                    title={
                      goalCheck.expiredDeadline
                        ? "Ngày thi hiện tại đã qua hoặc trùng hôm nay"
                        : "Mục tiêu chưa đủ để xếp kế hoạch"
                    }
                    description={
                      goalCheck.expiredDeadline
                        ? "Hãy chọn ngày thi sau hôm nay để tạo lịch học mới."
                        : `Cần bổ sung ${goalCheck.missing.join(", ")} trước khi chuẩn bị đề xuất.`
                    }
                    action={
                      <Button variant="secondary" onClick={() => switchTab("goal")}>
                        Bổ sung mục tiêu &amp; thời gian
                      </Button>
                    }
                    secondaryAction={
                      <Button
                        variant="ghost"
                        disabled={busy}
                        onClick={() => void mutate("/proposals", {}, "Đề xuất đã sẵn sàng để bạn xem. Chưa áp dụng.")}
                      >
                        Chuẩn bị đề xuất
                      </Button>
                    }
                  />
                ) : null}

                {data.goal && goalCheck.valid && !current && !proposal ? (
                  <EmptyState
                    illustration={<Target size={36} aria-hidden="true" />}
                    title="Chưa có đề xuất cho lộ trình tuần này"
                    description={
                      data.memories.length > 0
                        ? `Hồ sơ đang có ${data.memories.filter((m) => m.status === "active" && !m.disputed).length} điểm ưu tiên.`
                        : "Chưa có lịch sử lỗi Writing; hệ thống sẽ tạo lộ trình khởi đầu hợp lệ."
                    }
                    action={
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() => void mutate("/proposals", {}, "Đề xuất đã sẵn sàng để bạn xem. Chưa áp dụng.")}
                      >
                        Chuẩn bị đề xuất kế hoạch
                      </Button>
                    }
                  />
                ) : null}

                {current ? (
                  <>
                    {current.needs_review ? (
                      <div className={styles.noticeBanner} role="status">
                        <p>Kế hoạch đang áp dụng cần xem lại vì mục tiêu hoặc hồ sơ đã đổi. Lịch sử đã học vẫn giữ.</p>
                      </div>
                    ) : null}
                    {retained.length > 0 ? (
                      <div className={styles.noticeBanner} role="status">
                        <p>Còn {retained.length} việc đang làm từ bản trước; giữ nguyên ngày và quỹ giờ đã phân bổ.</p>
                        <Button variant="secondary" size="sm" onClick={() => setWeek(retained[0].week)}>
                          Xem việc đang làm
                        </Button>
                      </div>
                    ) : null}
                    {current.overdue_count ? (
                      <div className={styles.noticeBanner} role="status">
                        <p>
                          Có {current.overdue_count} việc đã qua ngày dự kiến. Bạn có thể mở từng buổi để đổi lịch hoặc
                          bỏ qua.
                        </p>
                      </div>
                    ) : null}

                    <StudyRoadmap
                      key={`${current.id}-${selectedWeek}`}
                      activities={weekCombined}
                      ledger={data.ledger}
                      today={data.today}
                      closeDetailsKey={proposal?.id}
                      renderDetails={(a) => activityDetails(a)}
                      showNextButton={false}
                      view={viewMode}
                      onViewChange={setViewMode}
                      openRequest={openRequest}
                      onOpenRequestHandled={() => setOpenRequest(null)}
                      motionEnabled={motionEnabled}
                      onToggleMotion={toggleMotion}
                      headerLeft={
                        <div className={styles.planToolsRow}>
                          <h2 className={styles.srOnly}>Tuần học của bạn</h2>
                          <Field label="Chọn tuần">
                            <Select
                              aria-label="Chọn tuần"
                              value={selectedWeek}
                              onChange={(e) => setWeek(e.target.value)}
                            >
                              {weeks.map((w, i) => (
                                <option key={w} value={w}>
                                  Tuần {i + 1} · {formatDate(w)}
                                </option>
                              ))}
                            </Select>
                          </Field>
                        </div>
                      }
                    />

                    <details className={styles.weekDetails}>
                      <summary>Thời gian &amp; lưu ý của tuần</summary>
                      <div className={styles.weekSummary}>
                        {current.weeks
                          ?.filter((w) => w.week === selectedWeek)
                          .map((w) => (
                            <div key={w.week}>
                              <strong>{w.objective}</strong>
                              <p>
                                {w.scheduled_minutes} phút trong bản này · {w.already_allocated_minutes} phút giữ từ
                                phần đã bắt đầu · còn {w.unallocated_minutes} phút chưa phân bổ khi đề xuất.
                              </p>
                              {w.note ? <small>{w.note}</small> : null}
                            </div>
                          ))}
                        {data.goal?.study_cue ? (
                          <p className={styles.cue}>
                            <BookOpen size={16} aria-hidden="true" />
                            <span>Điểm tựa của bạn: {data.goal.study_cue}</span>
                          </p>
                        ) : null}
                      </div>
                    </details>
                  </>
                ) : null}

                {proposal ? (
                  <div ref={proposalSection} className={styles.proposalAnchor}>
                    <div className={styles.proposalLinkRow}>
                      <Button variant="ghost" size="sm" to={`/study/proposals/${encodeURIComponent(proposal.id)}`}>
                        Mở trang so sánh đề xuất
                      </Button>
                    </div>
                    <ProposalCompareView
                      collapsible
                      open={proposalOpen}
                      current={current}
                      proposal={proposal}
                      ledger={data.ledger}
                      today={data.today}
                      busy={busy}
                      rejectError={rejectError}
                      onToggleOpen={() => setProposalOpen((value) => !value)}
                      onApprove={() =>
                        void mutate(
                          `/plans/${encodeURIComponent(proposal.id)}/decision`,
                          { action: "approve" },
                          "Đã áp dụng kế hoạch bạn vừa xem.",
                        )
                      }
                      onDefer={() => {
                        setProposalOpen(false);
                        setNotice("Đã để sau. Kế hoạch đang dùng được giữ nguyên.");
                      }}
                      onReject={(reason) =>
                        void mutate(
                          `/plans/${encodeURIComponent(proposal.id)}/decision`,
                          { action: "reject", ...(reason.trim() ? { reason: reason.trim() } : {}) },
                          "Đã từ chối. Bản cũ và tiến độ được giữ nguyên.",
                        )
                      }
                      onRefreshProposal={() =>
                        void mutate("/proposals", {}, "Đề xuất đã được cập nhật. Hãy xem trước khi áp dụng.")
                      }
                      renderDetails={(a) => activityDetails(a, true)}
                    />
                  </div>
                ) : null}

                {data.pending_sources > 0 ? (
                  <div className={styles.noticeBanner}>
                    <p>Có {data.pending_sources} bài Writing chờ phân tích điểm yếu.</p>
                    <Button variant="secondary" size="sm" onClick={() => switchTab("memory")}>
                      Mở Điểm cần cải thiện
                    </Button>
                  </div>
                ) : null}

                <StudySuggestions
                  onChanged={() => void loadSnapshot()}
                  onNavigateLearning={persistReturnContext}
                  initiallyOpen={sectionParam === "suggestions"}
                />
              </div>
            ) : null}

            {tab === "memory" ? (
              <StudyMemoryTab
                data={data}
                busy={busy}
                isDemo={demoEnabled}
                initialFilter={initialReturn.current?.memoryFilter || "all"}
                onSyncWriting={() => void mutate("/sync-writing")}
                onOpenSource={(attemptId) =>
                  void studyApi<StudySource>(`/sources/${encodeURIComponent(attemptId)}`)
                    .then(setSourceView)
                    .catch((err) => setError((err as Error).message))
                }
                onStartEdit={(m) => {
                  setEditItem(m);
                  setDescription(m.weakness);
                  setNote(m.note);
                  setDisputed(m.disputed);
                }}
                onStartDelete={(m) => setDeleteItem(m)}
              />
            ) : null}

            {tab === "goal" ? (
              <StudyGoalTab
                data={data}
                current={current}
                band={band}
                setBand={setBand}
                exam={exam}
                setExam={setExam}
                minutes={minutes}
                setMinutes={setMinutes}
                timeBasis={timeBasis}
                setTimeBasis={setTimeBasis}
                dailyMinutes={dailyMinutes}
                setDailyMinutes={setDailyMinutes}
                studyCue={studyCue}
                setStudyCue={setStudyCue}
                studyDays={studyDays}
                setStudyDays={setStudyDays}
                sessionMinutes={sessionMinutes}
                setSessionMinutes={setSessionMinutes}
                busy={busy}
                goalFeedback={goalFeedback}
                setGoalFeedback={setGoalFeedback}
                goalFeedbackRef={goalFeedbackRef}
                onSave={() =>
                  void mutate(
                    "/goal",
                    {
                      goal: {
                        target_band: Number(band),
                        exam_date: exam || null,
                        weekly_minutes:
                          timeBasis === "daily"
                            ? Number(dailyMinutes) * studyDays.length
                            : minutes === ""
                              ? null
                              : Number(minutes),
                        time_basis: timeBasis,
                        daily_minutes: timeBasis === "daily" ? Number(dailyMinutes) : undefined,
                        study_days: studyDays,
                        session_minutes: Number(sessionMinutes),
                        study_cue: studyCue,
                      },
                    },
                    "Đã lưu mục tiêu. Hãy chuẩn bị và xem đề xuất trước khi áp dụng.",
                  )
                }
                onResetForm={() => accept(data)}
                onReloadGoal={() => void loadSnapshot(true)}
                onViewPlan={() => switchTab("plan")}
                onProposeFromGoal={() => {
                  switchTab("plan");
                  void mutate("/proposals", {}, "Đề xuất đã sẵn sàng để bạn xem. Chưa áp dụng.");
                }}
              />
            ) : null}

            {tab === "review" ? (
              <StudyReviewTab
                data={data}
                current={current}
                selectedWeek={selectedWeek}
                next={initialActivity}
                busy={busy}
                onGoToPlan={() => switchTab("plan")}
                onSelectWeek={(w) => {
                  setWeek(w);
                  switchTab("plan");
                }}
                onProposeSrs={() => {
                  switchTab("plan");
                  void mutate("/proposals", {}, "Đã chuẩn bị đề xuất mới có lịch SRS; chưa áp dụng.");
                }}
                onSaveReturnContext={persistReturnContext}
              />
            ) : null}
          </div>

          <footer className={styles.footer}>
            <p className={styles.disclaimer}>{data.disclaimer}</p>
            <details className={styles.privacyBox} open={sectionParam === "privacy" || undefined}>
              <summary>Dữ liệu &amp; quyền riêng tư</summary>
              <div className={styles.privacyBody}>
                <p>
                  {demoEnabled
                    ? "Chế độ học thử dùng hồ sơ và kho dữ liệu demo riêng."
                    : "Hồ sơ và kế hoạch học tập được lưu riêng theo tài khoản đăng nhập."}{" "}
                  Nội dung hết hạn sau {data.retention_days ?? 365} ngày không hoạt động; lựa chọn không dùng lại mục đã
                  xoá được giữ riêng để tôn trọng quyền của bạn.
                </p>
                <div className={styles.actions}>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void studyApi<StudySnapshot>("/export")
                        .then((snapshot) => {
                          const url = URL.createObjectURL(
                            new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" }),
                          );
                          const link = document.createElement("a");
                          link.href = url;
                          link.download = "aielts-ke-hoach.json";
                          link.click();
                          setTimeout(() => URL.revokeObjectURL(url), 1000);
                        })
                        .catch((err) => setError((err as Error).message))
                    }
                  >
                    Xuất hồ sơ và kế hoạch JSON
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      setError("");
                      setEraseTyped("");
                      setEraseIncludeVocab(false);
                      setEraseOpen(true);
                    }}
                  >
                    Xoá toàn bộ dữ liệu học tập
                  </Button>
                </div>
              </div>
            </details>
          </footer>
        </>
      )}

      {demoEnabled ? <StudyDemoPanel /> : null}

      <ConfirmDialog
        open={Boolean(deleteItem)}
        tone="danger"
        title="Xoá mục này khỏi hồ sơ?"
        consequence={
          deleteItem
            ? `“${deleteItem.weakness}” — Kế hoạch và nhận xét cá nhân hoá sau này sẽ ngừng sử dụng mục này. Bài làm gốc ở Writing không bị xoá.`
            : ""
        }
        cancelLabel="Giữ lại"
        confirmLabel="Xác nhận xoá"
        busy={busy}
        onCancel={() => setDeleteItem(null)}
        onConfirm={() => {
          if (deleteItem) {
            void mutate(
              `/memories/${encodeURIComponent(deleteItem.id)}/delete`,
              {},
              "Đã xoá mục và ngừng sử dụng trong kế hoạch.",
            );
          }
        }}
      />

      <Dialog
        open={eraseOpen}
        onClose={() => {
          if (!busy) setEraseOpen(false);
        }}
        title="Xoá toàn bộ dữ liệu học tập?"
        description="Hành động này xoá vĩnh viễn hồ sơ điểm cần cải thiện, kế hoạch học, nhật ký buổi học, bản nháp và bài nguồn gắn với kế hoạch của bạn. Không thể hoàn tác."
        actions={
          <>
            <Button variant="ghost" disabled={busy} onClick={() => setEraseOpen(false)}>
              Huỷ
            </Button>
            <Button
              variant="danger"
              disabled={busy || eraseTyped.trim() !== "XOA"}
              onClick={() =>
                void mutate(
                  "/learner-data/erase",
                  { confirm: "ERASE_MY_STUDY_DATA", include_vocabulary: eraseIncludeVocab },
                  "Đã xoá toàn bộ dữ liệu học tập của bạn.",
                )
              }
            >
              Xác nhận xoá vĩnh viễn
            </Button>
          </>
        }
      >
        <div className={styles.dialogBody}>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={eraseIncludeVocab}
              disabled={busy}
              onChange={(event) => setEraseIncludeVocab(event.target.checked)}
            />
            <span>Xoá kèm toàn bộ sổ tay từ vựng và lịch sử ôn từ vựng</span>
          </label>
          <Field label='Gõ "XOA" để xác nhận'>
            <Input
              aria-label='Gõ "XOA" để xác nhận'
              value={eraseTyped}
              autoComplete="off"
              disabled={busy}
              onChange={(event) => setEraseTyped(event.target.value)}
            />
          </Field>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(sourceView)}
        onClose={() => setSourceView(null)}
        title="Bài Writing nguồn"
        description={
          sourceView ? `Mã bài: ${sourceView.id.slice(0, 12)} · Nội dung gốc độc lập với mục bộ nhớ.` : undefined
        }
        actions={
          <Button variant="secondary" onClick={() => setSourceView(null)}>
            Đóng bài nguồn
          </Button>
        }
      >
        {sourceView ? (
          <div className={styles.dialogBody}>
            <div className={styles.sourceEssay}>{sourceView.essay}</div>
            {sourceView.assessment?.corrections?.length ? (
              <div>
                <strong>Nhận xét và cách sửa từ bản chấm</strong>
                {sourceView.assessment.corrections.map((c, i) => (
                  <div key={i}>
                    <blockquote>{c.original}</blockquote>
                    {c.suggestion ? <p>Gợi ý sửa: {c.suggestion}</p> : null}
                    {c.reason ? <p>{c.reason}</p> : null}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={Boolean(scheduleItem)}
        onClose={() => {
          if (!busy) setScheduleItem(null);
        }}
        title="Đề xuất đổi lịch"
        description={
          scheduleItem
            ? `${scheduleItem.title}. Kế hoạch đang áp dụng chỉ thay đổi sau khi bạn xem và bấm áp dụng đề xuất.`
            : undefined
        }
        actions={
          <>
            <Button variant="ghost" disabled={busy} onClick={() => setScheduleItem(null)}>
              Huỷ
            </Button>
            <Button
              variant="secondary"
              disabled={busy || !scheduleDate}
              onClick={() => {
                if (scheduleItem) {
                  void mutate(
                    `/activities/${encodeURIComponent(scheduleItem.id)}/reschedule`,
                    { date: scheduleDate, minutes: Number(scheduleMinutes) },
                    "Đã tạo đề xuất đổi lịch; chưa áp dụng.",
                  );
                }
              }}
            >
              Xem đề xuất đổi lịch
            </Button>
          </>
        }
      >
        <div className={styles.dialogBody}>
          <Field label="Ngày học mới" required>
            <Input type="date" value={scheduleDate} onChange={(e) => setScheduleDate(e.target.value)} required />
          </Field>
          <Field label="Thời lượng ước tính (phút)" required>
            <Input
              type="number"
              min="1"
              max="10080"
              value={scheduleMinutes}
              onChange={(e) => setScheduleMinutes(e.target.value)}
              required
            />
          </Field>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(editItem)}
        onClose={() => {
          if (!busy) setEditItem(null);
        }}
        title="Sửa mô tả và ghi chú"
        actions={
          <>
            <Button variant="ghost" disabled={busy} onClick={() => setEditItem(null)}>
              Huỷ
            </Button>
            <Button
              variant="secondary"
              disabled={busy || description.trim().length < 3}
              onClick={() => {
                if (editItem) {
                  void mutate(`/memories/${encodeURIComponent(editItem.id)}/edit`, {
                    description,
                    note,
                    disputed,
                  });
                }
              }}
            >
              Lưu mô tả
            </Button>
          </>
        }
      >
        <div className={styles.dialogBody}>
          <Field label="Mô tả" required>
            <Input value={description} minLength={3} maxLength={300} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <Field label="Ghi chú (tự nhập)">
            <Textarea maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} autoResize />
          </Field>
          <label className={styles.checkboxLabel}>
            <input type="checkbox" checked={disputed} onChange={(e) => setDisputed(e.target.checked)} />
            <span>Tôi muốn xem lại căn cứ; chưa dùng mục này để ưu tiên</span>
          </label>
        </div>
      </Dialog>
    </div>
  );
}

/** Trang chính UC05 `/study`: bảo đảm reset ngữ cảnh cuộn/tạm thời khi đổi tài khoản. */
export function StudyRoute() {
  const { status, identity } = useSession();
  const ownerKey =
    status === "learner" || status === "teacher"
      ? identity?.actorId || identity?.username || identity?.displayName || status
      : "guest";

  useEffect(
    () =>
      onSessionExpired(() => {
        clearReturnContext();
        clearWorkspaceScrollPositions();
      }),
    [],
  );

  const prevOwnerRef = useRef<string | null>(null);
  useEffect(() => {
    if (status === "loading") return;
    if (prevOwnerRef.current !== null && prevOwnerRef.current !== ownerKey) {
      clearReturnContext();
      clearWorkspaceScrollPositions();
    }
    prevOwnerRef.current = ownerKey;
  }, [ownerKey, status]);

  if (status === "loading") {
    return <LoadingState label="Đang kiểm tra phiên đăng nhập…" />;
  }

  return <StudyWorkspace key={ownerKey} ownerKey={ownerKey} />;
}
