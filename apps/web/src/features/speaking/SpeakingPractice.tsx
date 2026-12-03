import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  FileText,
  Folder,
  Headphones,
  Mic,
  Play,
  RotateCcw,
  Users,
} from "lucide-react";
import { Mascot, useMascotPhase, type MascotState } from "../../brand";
import { useFocusMode } from "../../app/providers/FocusModeProvider";
import {
  AgentProgress,
  type AgentStep,
  Button,
  ClayButton,
  ConfirmDialog,
  ErrorState,
  Field,
  GlassSurface,
  LoadingState,
  ProgressBar,
  SourceAttribution,
  StatusBadge,
  Textarea,
  compliance,
  guestTrialRemaining,
} from "../../design-system";
import { ApiError, GuestTrialExhaustedError } from "../../services/http";
import {
  speakingApi,
  type Assessment,
  type GradeOptions,
  type GradingEvent,
  type Question,
  type SpeakingState,
  type Topic,
  type Trial,
} from "../../services/speakingService";
import { studyApi, type LearningLesson } from "../../services/studyService";
import { loginHref, useSession } from "../auth";
import { AudioInput } from "./AudioInput";
import { ExaminerQuestion } from "./ExaminerQuestion";
import { ExaminerVoicePicker, useExaminerVoice } from "./ExaminerVoicePicker";
import { PartTwoNotes, PracticeTools } from "./PracticeTools";
import { ProviderSettings } from "./ProviderSettings";
import { SpeakerCheck } from "./SpeakerCheck";
import { SpeakingResult } from "./SpeakingResults";
import { TopicLibrary, type TopicLibraryProps } from "./TopicLibrary";
import { prepareExaminerAudio } from "./examinerAudio";
import { countdownTime, PART_TWO_ANSWER_SECONDS, PART_TWO_PREPARATION_SECONDS, useCountdown } from "./partTwoTiming";
import { checkSpeakingMicrophone } from "./speakingDevices";
import { useSpeakingResume } from "./useSpeakingResume";
import { TURN_AUDIO_SECONDS } from "./wav";
import styles from "./Speaking.module.css";

const STAGES: Record<GradingEvent["stage"], string> = {
  stt: "Chuyển ghi âm thành văn bản",
  prepare: "Chuẩn bị bài làm",
  score: "Đối chiếu tiêu chí",
  verify: "Kiểm tra dẫn chứng",
  examiner: "Chấm độc lập",
  finalize: "Hoàn tất kết quả",
};

type GradingMode = GradeOptions["gradingMode"];

const GRADE_MASCOT_MAP: Partial<Record<"working" | "error", MascotState>> = {
  working: "thinking",
  error: "error",
};

function failure(error: unknown) {
  return error instanceof Error ? error.message : "Tác vụ chưa hoàn tất. Hãy thử lại.";
}

function useGrade(showMascot = false, onGuestTrialExhausted?: () => void) {
  const [result, setResult] = useState<Assessment | null>(null);
  const [steps, setSteps] = useState<AgentStep[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const mascot = useMascotPhase(GRADE_MASCOT_MAP, error ? "error" : "working");
  async function run(task: (progress: GradeOptions["onProgress"]) => Promise<Assessment>) {
    setSteps([]);
    setError("");
    setBusy(true);
    try {
      setResult(
        await task((event) =>
          setSteps((old) => {
            const id = `${event.role}-${event.stage}`;
            const status = event.status === "completed" ? "done" : event.status === "failed" ? "error" : "running";
            const label =
              event.role === "single"
                ? STAGES[event.stage]
                : `${STAGES[event.stage]} · ${event.role === "moderator" ? "Điều phối" : `Giám khảo ${event.role}`}`;
            const next = { id, label, status } satisfies AgentStep;
            return old.some((step) => step.id === id)
              ? old.map((step) => (step.id === id ? next : step))
              : [...old, next];
          }),
        ),
      );
    } catch (cause) {
      if (cause instanceof GuestTrialExhaustedError && onGuestTrialExhausted) {
        onGuestTrialExhausted();
      } else {
        setError(failure(cause));
      }
    } finally {
      setBusy(false);
    }
  }
  return {
    result,
    busy,
    run,
    reset: () => {
      setResult(null);
      setError("");
    },
    feedback: busy ? (
      <div className={styles.stack}>
        {showMascot && (
          <div className={styles.actions}>
            <Mascot state={mascot} size={56} decorative />
            <p className={styles.muted}>ACE đang theo dõi từng bước chấm cùng bạn.</p>
          </div>
        )}
        <AgentProgress
          title="Đang chấm bài"
          steps={steps}
          status="Đang xử lý bài làm…"
          estimatedWait="Quá trình chuyển giọng nói và chấm thường mất khoảng 20–50 giây."
        />
      </div>
    ) : error ? (
      <p role="alert" className={styles.error}>
        {error}
      </p>
    ) : null,
  };
}

function useRecording() {
  const [audio, setAudio] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [consent, setConsent] = useState(false);
  const [inputVersion, setInputVersion] = useState(0);
  function clear() {
    setAudio(null);
    setRecording(false);
    setBusy(false);
    setSpeaking(false);
    setInputVersion((value) => value + 1);
  }
  return {
    audio,
    setAudio,
    busy,
    setBusy,
    recording,
    setRecording,
    speaking,
    setSpeaking,
    consent,
    setConsent,
    inputVersion,
    clear,
  };
}

function Recorder({
  draft,
  question,
  disabled,
  autoStart,
  onTimeLimit,
}: {
  draft: ReturnType<typeof useRecording>;
  question: Question;
  disabled: boolean;
  autoStart?: boolean;
  onTimeLimit?: (audio: Blob) => void;
}) {
  return (
    <GlassSurface tier="chrome" padding="sm">
      <AudioInput
        key={`${question.id}-${draft.inputVersion}`}
        audio={draft.audio}
        disabled={disabled || !draft.consent || draft.speaking}
        maxSeconds={question.part === 2 ? PART_TWO_ANSWER_SECONDS : TURN_AUDIO_SECONDS}
        autoStart={autoStart}
        onTimeLimit={onTimeLimit}
        onChange={draft.setAudio}
        onBusy={draft.setBusy}
        onRecordingChange={draft.setRecording}
      />
    </GlassSurface>
  );
}

function AudioConsent({
  checked,
  disabled,
  onChange,
  label = "Tôi đồng ý để AI thu và xử lý bản ghi âm giọng nói cho bài luyện này (bản thu tự động xóa sau khi chấm xong).",
  id,
}: {
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  id?: string;
}) {
  return (
    <label className={styles.consentChoice} htmlFor={id}>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}

function GradeButtons({
  label,
  disabled,
  panel,
  onGrade,
}: {
  label: string;
  disabled: boolean;
  panel: boolean;
  onGrade: (mode: GradingMode) => void;
}) {
  return (
    <div className={styles.actions}>
      <ClayButton disabled={disabled} onClick={() => onGrade("single")}>
        {label}
        <ArrowRight size={17} aria-hidden="true" />
      </ClayButton>
      {panel && (
        <Button variant="secondary" disabled={disabled} onClick={() => onGrade("panel")}>
          <Users size={17} aria-hidden="true" />
          Chấm với 2 giám khảo
        </Button>
      )}
    </div>
  );
}

function PreparationClock({ remaining }: { remaining: number }) {
  return (
    <p className={styles.timer} role="timer" aria-label="Thời gian chuẩn bị">
      Chuẩn bị · {countdownTime(remaining)}
    </p>
  );
}

export function PracticeView({
  topics,
  topicsLoading,
  topicsError,
  retryTopics,
  targetBand,
  studyActivityId,
  assignedQuestionId,
  summaries,
  onTopicHistory,
  onHistoryChange,
}: {
  topics: Topic[];
  topicsLoading: boolean;
  topicsError: string;
  retryTopics: () => void;
  targetBand: number | null;
  studyActivityId?: string | null;
  assignedQuestionId?: string | null;
  summaries?: TopicLibraryProps["summaries"];
  onTopicHistory?: TopicLibraryProps["onHistory"];
  onHistoryChange: () => void;
}) {
  const { status } = useSession();
  const guest = status === "guest";
  const learner = status === "learner";
  const { enter, exit } = useFocusMode();
  const voices = useExaminerVoice();
  const draft = useRecording();
  const [trial, setTrial] = useState<Trial | null>(null);
  const [trialRequest, setTrialRequest] = useState(0);
  const [gradeTrialNotice, setGradeTrialNotice] = useState("");
  const grade = useGrade(false, () => {
    setGradeTrialNotice(compliance.GUEST_TRIAL_EXHAUSTED);
    setTrial((previous) => (previous ? { ...previous, remaining: 0 } : previous));
    setTrialRequest((value) => value + 1);
  });
  const [checkingTrialOnGrade, setCheckingTrialOnGrade] = useState(false);
  const [studyLesson, setStudyLesson] = useState<LearningLesson | null>(null);
  const [studyLoading, setStudyLoading] = useState(false);
  const [studyError, setStudyError] = useState("");
  const [studyReload, setStudyReload] = useState(0);
  const [selection, setSelection] = useState<{ topic: Topic; question: Question } | null>(null);
  const [partQuestions, setPartQuestions] = useState<Question[]>([]);
  const [partRecordings, setPartRecordings] = useState<Record<string, Blob>>({});
  const [promptRead, setPromptRead] = useState(false);
  const [preparationDeadline, setPreparationDeadline] = useState<number | null>(null);
  const [partTwoTake, setPartTwoTake] = useState<{
    topic: Topic;
    question: Question;
    audio: Blob;
    startedAt: number;
    finishedAt: number;
  } | null>(null);
  const [reviewingPartTwo, setReviewingPartTwo] = useState(false);
  const timedPractice = selection?.question.part === 2 && !reviewingPartTwo;
  const continueToPartThree = reviewingPartTwo || Boolean(partTwoTake && timedPractice);
  const practicePreparation = useCountdown(preparationDeadline);
  const [seen, setSeen] = useState<string[]>([]);
  const [startedAt, setStartedAt] = useState(0);
  const [finishedAt, setFinishedAt] = useState<number>();
  const [loadingNext, setLoadingNext] = useState(false);
  const [exhausted, setExhausted] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<"exit" | GradingMode | null>(null);
  const autoOpenedQuestionRef = useRef<string | null>(null);

  useEffect(() => {
    if (!guest) return;
    const controller = new AbortController();
    speakingApi.trial(controller.signal).then(
      (value) => {
        if (!controller.signal.aborted) setTrial(value);
      },
      () => {
        if (!controller.signal.aborted) {
          setTrial(null);
        }
      },
    );
    return () => controller.abort();
  }, [guest, trialRequest]);

  useEffect(() => {
    if (!studyActivityId || !learner) {
      setStudyLesson(null);
      setStudyError("");
      setStudyLoading(false);
      return;
    }
    const controller = new AbortController();
    setStudyLoading(true);
    setStudyError("");
    studyApi<LearningLesson>(`/learning/${encodeURIComponent(studyActivityId)}`, undefined, {
      signal: controller.signal,
    })
      .then((loaded) => {
        if (controller.signal.aborted) return;
        const isSpeaking =
          loaded.activity.report_practice?.exercise !== "self_review" &&
          (loaded.activity.link === "/speaking" ||
            loaded.format === "speaking" ||
            loaded.activity.report_practice?.skill === "speaking");
        if (!isSpeaking) {
          setStudyLesson(null);
          setStudyError("Buổi học này không phải hoạt động luyện Speaking.");
          return;
        }
        setStudyLesson(loaded);
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        setStudyLesson(null);
        setStudyError(failure(cause));
      })
      .finally(() => {
        if (!controller.signal.aborted) setStudyLoading(false);
      });
    return () => controller.abort();
  }, [learner, studyActivityId, studyReload]);

  const targetQuestionId = assignedQuestionId || studyLesson?.activity.resource_id || null;

  useEffect(() => {
    if (!targetQuestionId || selection !== null || autoOpenedQuestionRef.current === targetQuestionId) return;
    if (typeof speakingApi.topicDetail !== "function") return;
    const topicId = targetQuestionId.split(":")[0]?.trim();
    if (!topicId) return;
    let active = true;
    void speakingApi
      .topicDetail(topicId)
      .then((detail) => {
        if (!active) return;
        const matched = detail.questions.find((item) => item.id === targetQuestionId);
        if (!matched) {
          setError("Không tìm thấy câu Speaking được giao trong ngân hàng đề hiện tại.");
          return;
        }
        autoOpenedQuestionRef.current = targetQuestionId;
        open(detail, matched, [matched]);
      })
      .catch((cause) => {
        if (!active) return;
        setError(failure(cause));
      });
    return () => {
      active = false;
    };
  }, [selection, targetQuestionId]);

  useEffect(() => {
    if (!draft.recording) return;
    enter({ title: "Ghi âm Speaking", onExitRequest: () => setConfirm("exit") });
    return exit;
  }, [draft.recording, enter, exit]);

  useEffect(() => {
    if (timedPractice && promptRead && draft.consent) {
      setPreparationDeadline((previous) => previous ?? Date.now() + PART_TWO_PREPARATION_SECONDS * 1000);
    }
  }, [timedPractice, promptRead, draft.consent]);

  function open(topic: Topic, question: Question, questions?: Question[]) {
    prepareExaminerAudio();
    draft.clear();
    grade.reset();
    setGradeTrialNotice("");
    setError("");
    setExhausted(false);
    const ordered =
      questions && questions.length > 0
        ? questions.some((item) => item.id === question.id)
          ? questions
          : [question, ...questions]
        : [question];
    setPartQuestions(ordered);
    setPartRecordings({});
    setSelection({ topic, question });
    setPromptRead(false);
    setPreparationDeadline(null);
    setReviewingPartTwo(false);
    if (question.part !== 3) setPartTwoTake(null);
    setStartedAt(Date.now() / 1000);
    setFinishedAt(undefined);
    setSeen((old) => {
      const merged = [...old];
      ordered.forEach((item) => {
        if (!merged.includes(item.id)) merged.push(item.id);
      });
      return merged;
    });
  }

  function selectPartQuestion(nextQuestion: Question) {
    if (!selection) return;
    prepareExaminerAudio();
    draft.clear();
    setGradeTrialNotice("");
    setError("");
    setSelection({ topic: selection.topic, question: nextQuestion });
    setPromptRead(false);
    setPreparationDeadline(null);
    const existing = partRecordings[nextQuestion.id] ?? null;
    if (existing) draft.setAudio(existing);
  }

  async function nextQuestion(part = selection?.question.part) {
    if (!selection || !part) return;
    prepareExaminerAudio();
    setLoadingNext(true);
    setError("");
    try {
      if (part === 3 && selection.question.part === 2) {
        const detail = await speakingApi.topicDetail(selection.topic.id);
        const partThree = detail.questions.filter((item) => item.part === 3);
        if (partThree.length) {
          open(selection.topic, partThree[0], partThree);
          return;
        }
      }
      const next = await speakingApi.practiceQuestion(selection.topic.id, part, seen);
      open(selection.topic, next);
    } catch (cause) {
      setError(failure(cause));
      setExhausted(cause instanceof ApiError && cause.code === "PRACTICE_EXHAUSTED");
    } finally {
      setLoadingNext(false);
    }
  }

  function completePartTwo(audio: Blob) {
    if (!selection) return;

    const finishedAt = Date.now() / 1000;
    setPartTwoTake({ ...selection, audio, startedAt, finishedAt });
    if (isAssignedStudyPartTwo) {
      setFinishedAt(finishedAt);
      setPreparationDeadline(null);
      setReviewingPartTwo(true);
      return;
    }

    void nextQuestion(3);
  }

  function reviewPartTwo() {
    if (!partTwoTake) return;
    grade.reset();
    draft.clear();
    draft.setAudio(partTwoTake.audio);
    setSelection({ topic: partTwoTake.topic, question: partTwoTake.question });
    setPartQuestions([partTwoTake.question]);
    setPartRecordings({ [partTwoTake.question.id]: partTwoTake.audio });
    setStartedAt(partTwoTake.startedAt);
    setFinishedAt(partTwoTake.finishedAt);
    setPreparationDeadline(null);
    setReviewingPartTwo(true);
  }

  const studyCompleted = studyLesson?.status === "completed";
  const studyVerified = Boolean(studyCompleted && studyLesson?.completion_source === "uc03_verified");
  const studyEligible = Boolean(
    learner &&
    studyActivityId &&
    studyLesson &&
    !studyCompleted &&
    studyLesson.status !== "skipped" &&
    (studyLesson.status === "active" || studyLesson.can_start),
  );
  const showingAssignedQuestion = Boolean(
    targetQuestionId &&
    selection &&
    (selection.question.id === targetQuestionId || partQuestions.some((item) => item.id === targetQuestionId)),
  );
  const assignedQuestionActive = Boolean(
    targetQuestionId &&
    (showingAssignedQuestion || (selection === null && !error && autoOpenedQuestionRef.current !== targetQuestionId)),
  );
  const isAssignedStudyPartTwo =
    studyEligible && selection?.question.part === 2 && selection.question.id === studyLesson?.activity.resource_id;

  const multiQuestionPart = partQuestions.length > 1;
  const activePartIndex = selection
    ? Math.max(
        0,
        partQuestions.findIndex((item) => item.id === selection.question.id),
      )
    : 0;
  const recordedItems = partQuestions
    .filter((item) => Boolean(partRecordings[item.id]))
    .map((item) => ({ questionId: item.id, audio: partRecordings[item.id] }));
  const recordedCount = recordedItems.length;
  const allPartRecorded = multiQuestionPart && recordedCount === partQuestions.length;

  async function score(gradingMode: GradingMode) {
    if (!selection) return;
    const { consent } = draft;
    const items =
      recordedItems.length > 0
        ? recordedItems
        : draft.audio
          ? [{ questionId: selection.question.id, audio: draft.audio }]
          : [];
    if (!items.length) return;
    const linkedStudyActivityId = studyEligible && studyActivityId ? studyActivityId : undefined;
    await grade.run(async (onProgress) => {
      const result = await speakingApi.assessPracticePart(items, consent, {
        onProgress,
        targetBand: learner ? targetBand : null,
        gradingMode,
        attemptStartedAt: startedAt,
        attemptFinishedAt: finishedAt ?? Date.now() / 1000,
        studyActivityId: linkedStudyActivityId,
      });
      if (learner) onHistoryChange();
      if (linkedStudyActivityId) {
        try {
          const updated = await studyApi<LearningLesson>(`/learning/${encodeURIComponent(linkedStudyActivityId)}`);
          setStudyLesson(updated);
          setStudyError("");
        } catch (cause) {
          setStudyError(failure(cause));
        }
      }
      return result;
    });
    if (guest) setTrialRequest((value) => value + 1);
  }

  function chooseAnotherTopic() {
    setSelection(null);
    setPartQuestions([]);
    setPartRecordings({});
    setPartTwoTake(null);
    setPreparationDeadline(null);
    draft.clear();
    grade.reset();
    setGradeTrialNotice("");
    setError("");
    setExhausted(false);
  }

  async function requestGrade(gradingMode: GradingMode) {
    setGradeTrialNotice("");
    if (!guest) {
      setConfirm(gradingMode);
      return;
    }
    if (trial) {
      if (trial.remaining > 0) setConfirm(gradingMode);
      else setGradeTrialNotice(compliance.GUEST_TRIAL_EXHAUSTED);
      return;
    }
    setCheckingTrialOnGrade(true);
    try {
      const latest = await speakingApi.trial();
      setTrial(latest);
      if (latest.remaining > 0) setConfirm(gradingMode);
      else setGradeTrialNotice(compliance.GUEST_TRIAL_EXHAUSTED);
    } catch {
      setGradeTrialNotice("Chưa kiểm tra được lượt dùng thử.");
    } finally {
      setCheckingTrialOnGrade(false);
    }
  }

  const blocked = grade.busy || draft.busy || loadingNext || checkingTrialOnGrade;
  const trialExhausted = guest && trial !== null && trial.remaining <= 0;
  const canRecord = learner || !guest || !trialExhausted;
  const effectiveTrialNotice = gradeTrialNotice || (trialExhausted ? compliance.GUEST_TRIAL_EXHAUSTED : "");

  const studyHref = studyActivityId ? `/study/learn/${encodeURIComponent(studyActivityId)}` : "/study";
  const studyCriterion = studyLesson?.activity.report_practice?.criterion;
  const studyInstruction = studyLesson?.activity.instructions || studyLesson?.steps?.[0] || "";

  return (
    <div className={styles.stack}>
      {studyActivityId && guest && (
        <GlassSurface tier="panel" padding="md" className={styles.studyBanner} role="status">
          <div className={styles.studyBannerHeader}>
            <StatusBadge tone="warning" className={styles.studyBadge}>
              Buổi luyện từ lộ trình học
            </StatusBadge>
            <Button
              variant="secondary"
              to={loginHref(
                `/speaking?mode=review&section=parts&study_activity=${encodeURIComponent(studyActivityId)}`,
              )}
            >
              Đăng nhập học viên
            </Button>
          </div>
          <p className={styles.studyBannerNote}>
            Đăng nhập bằng tài khoản học viên để kết quả lượt luyện nói được đối chiếu và ghi nhận vào lộ trình học.
          </p>
        </GlassSurface>
      )}
      {studyActivityId && learner && (
        <GlassSurface
          as="section"
          tier="panel"
          padding="md"
          className={styles.studyBanner}
          aria-label="Ngữ cảnh buổi học"
        >
          {studyLoading ? (
            <p role="status">Đang tải thông tin buổi luyện từ lộ trình học…</p>
          ) : studyError && !studyLesson ? (
            <div className={styles.studyBannerBody}>
              <div className={styles.studyBannerHeader}>
                <StatusBadge tone="warning" className={styles.studyBadge}>
                  Chưa liên kết được buổi học
                </StatusBadge>
                <div className={styles.actions}>
                  <Button variant="ghost" size="sm" onClick={() => setStudyReload((value) => value + 1)}>
                    Thử tải lại
                  </Button>
                  <Button variant="secondary" size="sm" to={studyHref}>
                    Về buổi học
                  </Button>
                </div>
              </div>
              <p role="alert" className={styles.error}>
                {studyError}
              </p>
            </div>
          ) : studyLesson ? (
            <>
              <div className={styles.studyBannerHeader}>
                <div className={styles.studyBannerMeta}>
                  <StatusBadge
                    tone={studyCompleted ? "success" : studyEligible ? "info" : "warning"}
                    className={styles.studyBadge}
                  >
                    {studyVerified ? (
                      <>
                        <CheckCircle2 size={14} aria-hidden="true" />
                        Đã ghi nhận hoàn thành
                      </>
                    ) : studyCompleted ? (
                      "Buổi học đã hoàn thành"
                    ) : studyEligible ? (
                      "Buổi luyện theo lộ trình học"
                    ) : (
                      "Chưa đủ điều kiện ghi nhận"
                    )}
                  </StatusBadge>
                  {studyCriterion && (
                    <StatusBadge tone="neutral" className={styles.studyBadge}>
                      Tiêu chí {studyCriterion}
                    </StatusBadge>
                  )}
                </div>
                <Button variant="secondary" size="sm" to={studyHref}>
                  Về buổi học
                </Button>
              </div>
              <div className={styles.studyBannerBody}>
                <h3>{studyLesson.title}</h3>
                {studyInstruction && <p>{studyInstruction}</p>}
                <p className={styles.studyBannerNote}>
                  {studyCompleted
                    ? "Buổi học đã được ghi nhận hoàn thành. Bạn vẫn có thể luyện thêm tự do ở bên dưới."
                    : studyEligible
                      ? assignedQuestionActive
                        ? "Đã mở đúng câu Speaking được giao trong buổi học. Ghi âm rồi bấm Chấm câu trả lời để tự động ghi nhận hoàn thành (chỉ mở trang không tính hoàn thành)."
                        : selection !== null && targetQuestionId
                          ? "Đang mở câu khác với câu Speaking được giao. Ghi âm rồi bấm Chấm câu trả lời hoặc bấm Về buổi học để mở lại câu được giao."
                          : "Chọn một chủ đề và câu hỏi bên dưới, ghi âm rồi bấm Chấm câu trả lời để tự động ghi nhận hoàn thành (chỉ mở trang không tính hoàn thành)."
                      : studyLesson.blocked_reason ||
                        "Buổi học chưa mở để tự ghi nhận. Hãy kiểm tra lịch học trong lộ trình."}
                </p>
                {studyError && (
                  <p role="alert" className={styles.error}>
                    {studyError}
                  </p>
                )}
              </div>
            </>
          ) : null}
        </GlassSurface>
      )}
      {selection === null ? (
        <TopicLibrary
          topics={topics}
          loading={topicsLoading}
          error={topicsError}
          onRetry={retryTopics}
          targetBand={targetBand}
          summaries={summaries}
          onHistory={onTopicHistory}
          onPractice={open}
        />
      ) : grade.result ? (
        <div className={styles.stack}>
          {studyActivityId && learner && studyVerified && (
            <GlassSurface tier="panel" padding="md" className={styles.studyBanner} role="status">
              <div className={styles.studyBannerHeader}>
                <StatusBadge tone="success" className={styles.studyBadge}>
                  <CheckCircle2 size={15} aria-hidden="true" />
                  Đã ghi nhận hoàn thành buổi học Speaking
                </StatusBadge>
              </div>
              <p className={styles.studyBannerNote}>
                Kết quả lượt luyện nói đã được đối chiếu về lộ trình học. Hoàn thành buổi luyện chưa đồng nghĩa tăng
                band IELTS.
              </p>
              <div className={styles.actions}>
                <ClayButton to={studyHref} iconEnd={<ArrowRight size={17} />}>
                  Quay lại buổi học
                </ClayButton>
                <Button variant="secondary" to="/study">
                  Về lộ trình học
                </Button>
              </div>
            </GlassSurface>
          )}
          <SpeakingResult
            result={grade.result}
            guest={guest}
            onBack={chooseAnotherTopic}
            nextActions={
              <>
                <Button
                  variant="secondary"
                  onClick={() => open(selection.topic, partQuestions[0] ?? selection.question, partQuestions)}
                >
                  {multiQuestionPart ? `Luyện lại Part ${selection.question.part}` : "Luyện lại câu này"}
                </Button>
                {reviewingPartTwo && (
                  <Button variant="ghost" disabled={loadingNext || exhausted} onClick={() => void nextQuestion(3)}>
                    Tiếp tục Part 3
                  </Button>
                )}
                {!multiQuestionPart && !reviewingPartTwo && (
                  <Button variant="ghost" disabled={loadingNext || exhausted} onClick={() => void nextQuestion()}>
                    Luyện câu khác
                  </Button>
                )}
                {error && (
                  <p className={styles.error} role="alert">
                    {error}
                  </p>
                )}
                {exhausted && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setSeen([]);
                      chooseAnotherTopic();
                    }}
                  >
                    Luyện lại từ đầu
                  </Button>
                )}
              </>
            }
          />
        </div>
      ) : (
        <GlassSurface tier="solid" as="section" padding="none" className={`${styles.exam} ${styles.mockCard}`}>
          <div className={styles.mockSection}>
            <div className={styles.toolbar}>
              <div className={styles.mockTitleRow}>
                <StatusBadge tone="info">Part {selection.question.part}</StatusBadge>
                <h2 lang="en">{selection.topic.title}</h2>
              </div>
              <Button variant="ghost" disabled={blocked || draft.recording} onClick={chooseAnotherTopic}>
                <ArrowLeft size={17} aria-hidden="true" />
                Chọn lại chủ đề
              </Button>
            </div>
            <SourceAttribution
              source={selection.topic.source_label || selection.topic.source || selection.topic.title}
              author={selection.topic.author}
              license={selection.topic.license}
            />
            {multiQuestionPart && (
              <div className={styles.partStepperBar} aria-label={`Tiến độ Part ${selection.question.part}`}>
                <div className={styles.partStepperHeader}>
                  <span>
                    Câu {activePartIndex + 1} / {partQuestions.length} · Part {selection.question.part}
                  </span>
                  <span>
                    Đã ghi âm {recordedCount}/{partQuestions.length} câu
                  </span>
                </div>
                <ol className={styles.partStepper}>
                  {partQuestions.map((item, index) => {
                    const recorded = Boolean(partRecordings[item.id]);
                    const current = item.id === selection.question.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          className={styles.partStepBtn}
                          aria-current={current ? "step" : undefined}
                          data-recorded={recorded ? "true" : undefined}
                          disabled={blocked || draft.recording}
                          onClick={() => selectPartQuestion(item)}
                        >
                          {recorded && <CheckCircle2 size={13} aria-hidden="true" />}
                          Câu {index + 1}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            )}
            <ExaminerVoicePicker selection={voices} disabled={blocked || draft.speaking || draft.recording} />
            <ExaminerQuestion
              key={`${selection.question.id}-${voices.voice?.id ?? "auto"}`}
              question={selection.question}
              disabled={grade.busy || (timedPractice && practicePreparation !== null)}
              autoPlay={!draft.audio}
              voice={voices.voice}
              onSpeaking={draft.setSpeaking}
              onReadComplete={timedPractice ? () => setPromptRead(true) : undefined}
              listening={draft.recording}
              processing={grade.busy}
            />
            <PracticeTools key={selection.question.id} part={selection.question.part} />
            <AudioConsent checked={draft.consent} disabled={blocked} onChange={draft.setConsent} />
            {timedPractice && practicePreparation === null && !promptRead && (
              <Button disabled={blocked || draft.speaking || !draft.consent} onClick={() => setPromptRead(true)}>
                Bắt đầu chuẩn bị
              </Button>
            )}
            {timedPractice && practicePreparation !== 0 && (
              <div className={styles.actions}>
                <PreparationClock remaining={practicePreparation ?? PART_TWO_PREPARATION_SECONDS} />
                {practicePreparation !== null && practicePreparation > 0 && (
                  <Button variant="secondary" disabled={blocked} onClick={() => setPreparationDeadline(Date.now())}>
                    Bắt đầu nói ngay
                  </Button>
                )}
              </div>
            )}
            <Recorder
              draft={{
                ...draft,
                setAudio: (value) => {
                  const nextAudio = typeof value === "function" ? value(draft.audio) : value;
                  draft.setAudio(nextAudio);
                  setPartRecordings((previous) => {
                    const next = { ...previous };
                    if (nextAudio) next[selection.question.id] = nextAudio;
                    else delete next[selection.question.id];
                    return next;
                  });
                  setFinishedAt(nextAudio ? Date.now() / 1000 : undefined);
                },
              }}
              question={selection.question}
              disabled={grade.busy || loadingNext || !canRecord || (timedPractice && practicePreparation !== 0)}
              autoStart={timedPractice && practicePreparation === 0}
              onTimeLimit={timedPractice ? completePartTwo : undefined}
            />
            {loadingNext && timedPractice && partTwoTake && <p role="status">Hết giờ · Đang mở Part 3…</p>}
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
            {effectiveTrialNotice && (
              <div className={styles.error} role="alert">
                <p>{effectiveTrialNotice}</p>
                <div className={styles.actions}>
                  {trial === null && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={checkingTrialOnGrade}
                      onClick={() => void requestGrade("single")}
                    >
                      Thử lại
                    </Button>
                  )}
                  <Button variant="secondary" size="sm" to={loginHref("/speaking?mode=review&section=parts")}>
                    Đăng nhập
                  </Button>
                </div>
              </div>
            )}
            {grade.feedback}
            <div className={styles.examActionBar}>
              {multiQuestionPart && !allPartRecorded && activePartIndex < partQuestions.length - 1 ? (
                <div className={styles.actions}>
                  <ClayButton
                    disabled={blocked || !draft.audio || draft.speaking || !draft.consent}
                    onClick={() => {
                      const nextUnrecorded =
                        partQuestions.find((item, index) => index > activePartIndex && !partRecordings[item.id]) ??
                        partQuestions[activePartIndex + 1];
                      if (nextUnrecorded) selectPartQuestion(nextUnrecorded);
                    }}
                  >
                    Lưu &amp; sang câu tiếp theo
                    <ArrowRight size={17} aria-hidden="true" />
                  </ClayButton>
                  {recordedCount >= 1 && (
                    <Button
                      variant="secondary"
                      disabled={blocked || draft.speaking || !draft.consent}
                      onClick={() => void requestGrade("single")}
                    >
                      Chấm sớm ({recordedCount}/{partQuestions.length} câu)
                    </Button>
                  )}
                </div>
              ) : (
                <GradeButtons
                  label={
                    multiQuestionPart
                      ? `Nộp & chấm trọn Part ${selection.question.part} (${recordedCount}/${partQuestions.length} câu)`
                      : "Chấm câu trả lời"
                  }
                  disabled={
                    blocked ||
                    (multiQuestionPart ? recordedCount === 0 : !draft.audio) ||
                    draft.speaking ||
                    !draft.consent
                  }
                  panel={learner}
                  onGrade={(gradingMode) => void requestGrade(gradingMode)}
                />
              )}
              <div className={styles.actions}>
                {multiQuestionPart && activePartIndex > 0 && (
                  <Button
                    variant="ghost"
                    disabled={blocked || draft.recording}
                    onClick={() => selectPartQuestion(partQuestions[activePartIndex - 1])}
                  >
                    <ArrowLeft size={16} aria-hidden="true" />
                    Câu trước
                  </Button>
                )}
                {multiQuestionPart && activePartIndex < partQuestions.length - 1 && allPartRecorded && (
                  <Button
                    variant="ghost"
                    disabled={blocked || draft.recording}
                    onClick={() => selectPartQuestion(partQuestions[activePartIndex + 1])}
                  >
                    Câu tiếp
                    <ArrowRight size={16} aria-hidden="true" />
                  </Button>
                )}
                {partTwoTake && selection.question.part === 3 && (
                  <Button variant="secondary" disabled={blocked || draft.recording} onClick={reviewPartTwo}>
                    Xem bản ghi Part 2
                  </Button>
                )}
                {!multiQuestionPart && !isAssignedStudyPartTwo && (
                  <Button
                    variant="ghost"
                    disabled={blocked || exhausted || draft.recording}
                    onClick={() => void nextQuestion(continueToPartThree ? 3 : undefined)}
                  >
                    {continueToPartThree ? "Tiếp tục Part 3" : "Luyện câu khác"}
                  </Button>
                )}
                {exhausted && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setSeen([]);
                      chooseAnotherTopic();
                    }}
                  >
                    Luyện lại từ đầu
                  </Button>
                )}
              </div>
            </div>
          </div>
          {learner && (
            <footer className={styles.mockFooter}>
              <ProviderSettings compact />
              <p className={styles.mockAutosave}>Bản ghi âm tự động xóa sau khi chấm xong</p>
            </footer>
          )}
        </GlassSurface>
      )}
      <ConfirmDialog
        open={confirm !== null}
        onCancel={() => setConfirm(null)}
        tone="neutral"
        title={
          confirm === "exit"
            ? "Dừng ghi âm?"
            : multiQuestionPart && selection
              ? `Nộp & chấm trọn Part ${selection.question.part}?`
              : "Nộp câu trả lời?"
        }
        consequence={
          confirm === "exit"
            ? "Phần đang ghi sẽ bị bỏ."
            : guest
              ? trial
                ? `${guestTrialRemaining(trial.remaining, trial.limit)} ${compliance.GUEST_RESULT_NOT_SAVED}`
                : compliance.GUEST_RESULT_NOT_SAVED
              : multiQuestionPart && selection
                ? `Hệ thống sẽ chấm gộp ${recordedCount} câu trả lời của Part ${selection.question.part} theo 4 tiêu chí IELTS và lưu vào lịch sử.`
                : "Hệ thống sẽ chấm và lưu kết quả vào lịch sử."
        }
        confirmLabel={confirm === "exit" ? "Dừng ghi" : "Nộp bài"}
        onConfirm={() => {
          const action = confirm;
          setConfirm(null);
          if (action === "exit") draft.clear();
          else if (action) void score(action);
        }}
      />
    </div>
  );
}

export function MockView({ targetBand, onHistoryChange }: { targetBand: number | null; onHistoryChange: () => void }) {
  const { enter, exit } = useFocusMode();
  const voices = useExaminerVoice();
  const resume = useSpeakingResume();
  const draft = useRecording();
  const [state, setState] = useState<SpeakingState | null>(null);
  const grade = useGrade(Boolean(state && !state.question));
  const [lobbyConsent, setLobbyConsent] = useState(false);
  const [writtenAnswer, setWrittenAnswer] = useState("");
  const timedAnswer = useRef<Blob | null>(null);
  const [dialog, setDialog] = useState<"leave" | "discard" | "replace" | GradingMode | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [microphone, setMicrophone] = useState<"unchecked" | "checking" | "ready">("unchecked");
  const [microphoneLabel, setMicrophoneLabel] = useState("");
  const [microphoneError, setMicrophoneError] = useState("");
  const [speakerMessage, setSpeakerMessage] = useState("");
  const preparationPending = Boolean(state?.question?.prepare_seconds && state.question_since === 0);
  const prepareSeconds = state?.question?.prepare_seconds ?? 0;
  const remaining =
    useCountdown(prepareSeconds && state?.question_since ? (state.question_since + prepareSeconds) * 1000 : null) ?? 0;
  const textOnly = state?.audio_required === false;
  const timedMock = state?.question?.part === 2 && !textOnly;
  const blocked = busy || grade.busy || draft.busy;
  useEffect(() => exit, [exit]);

  async function perform(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(failure(cause));
    } finally {
      setBusy(false);
    }
  }

  async function testMicrophone() {
    setMicrophone("checking");
    setMicrophoneError("");
    setMicrophoneLabel("");
    try {
      const device = await checkSpeakingMicrophone();
      setMicrophone("ready");
      setMicrophoneLabel(device?.label ?? "");
    } catch (cause) {
      setMicrophone("unchecked");
      setMicrophoneError(failure(cause));
    }
  }

  function start(id?: string, replaceSessionId?: string) {
    if (busy || !lobbyConsent) return;
    prepareExaminerAudio();
    void perform(async () => {
      let next: SpeakingState;
      try {
        const resumeState = id ? await speakingApi.resume(id) : null;
        if (!resumeState || (resumeState.audio_required !== false && resumeState.question)) {
          await checkSpeakingMicrophone();
        }
        next = resumeState ?? (await speakingApi.startMock(true, replaceSessionId, true)).state;
      } catch (cause) {
        if (cause instanceof ApiError && ["STALE_MOCK", "MOCK_TOPIC_RETIRED"].includes(cause.code ?? ""))
          resume.refresh();
        throw cause;
      }
      draft.clear();
      draft.setConsent(true);
      setWrittenAnswer("");
      grade.reset();
      setState(next);
      enter({ title: "Speaking · Thi thử", onExitRequest: () => setDialog("leave") });
    });
  }

  function leave() {
    draft.clear();
    setWrittenAnswer("");
    draft.setConsent(false);
    setLobbyConsent(false);
    grade.reset();
    setState(null);
    exit();
    resume.refresh();
  }

  function discard(id: string) {
    void perform(async () => {
      await speakingApi.discard(id);
      leave();
    });
  }

  function synchronize(current: SpeakingState) {
    return speakingApi.resume(current.id).then((updated) => {
      if (updated.question?.id !== current.question?.id) {
        draft.clear();
        setWrittenAnswer("");
      }
      setState(updated);
      if (updated.result) exit();
    });
  }

  function send(current: SpeakingState, recorded?: Blob) {
    const answer = recorded ?? (textOnly ? writtenAnswer.trim() : draft.audio);
    if (!answer) return;
    prepareExaminerAudio();
    void perform(async () => {
      const isTimed = answer === timedAnswer.current;
      const submit = () => speakingApi.respond(current, answer, draft.consent, isTimed);
      try {
        let next: SpeakingState;
        try {
          next = await submit();
        } catch (cause) {
          if (isTimed && cause instanceof ApiError && cause.code === "PART_TWO_IN_PROGRESS") {
            await new Promise((resolve) => window.setTimeout(resolve, 1500));
            next = await submit();
          } else {
            throw cause;
          }
        }
        setState(next);
        if (next.question?.id !== current.question?.id || !next.hint) {
          draft.clear();
          setWrittenAnswer("");
        }
        if (next.status === "ready") onHistoryChange();
      } catch (cause) {
        if (cause instanceof ApiError && cause.code === "STALE_REVISION") await synchronize(current);
        throw cause;
      }
    });
  }

  function beginPreparation() {
    if (!state || !preparationPending || busy) return;
    void perform(async () => setState(await speakingApi.prepareMock(state)));
  }

  const pendingGrade = dialog === "single" || dialog === "panel" ? dialog : null;
  const currentResult = grade.result ?? state?.result;
  if (currentResult)
    return (
      <SpeakingResult
        result={currentResult}
        onBack={leave}
        nextActions={
          <Button variant="secondary" disabled={busy} onClick={leave}>
            Bắt đầu bài thi mới
          </Button>
        }
      />
    );

  if (!state) {
    const saved = resume.state;
    const deviceBusy = busy || microphone === "checking";
    return (
      <>
        <GlassSurface
          tier="solid"
          as="section"
          padding="none"
          className={styles.mockCard}
          aria-labelledby="mock-lobby-title"
        >
          <div className={styles.mockSection}>
            <header className={styles.mockHeader}>
              <span className={styles.mockIcon} aria-hidden="true">
                <Mic size={22} />
              </span>
              <div className={styles.mockHeaderText}>
                <div className={styles.mockTitleRow}>
                  <h2 id="mock-lobby-title">Phòng thi thử</h2>
                  {saved && (
                    <StatusBadge
                      tone={saved.status === "ready" ? "success" : "warning"}
                      icon={<span className={styles.statusDot} />}
                    >
                      {saved.status === "ready" ? "Đã trả lời xong" : "Đang có phiên dở dang"}
                    </StatusBadge>
                  )}
                </div>
                <p className={styles.mockDescription}>
                  Mô phỏng đủ 3 phần IELTS Speaking cùng giám khảo AI chấm điểm tức thì.
                </p>
              </div>
            </header>
            {resume.loading ? (
              <LoadingState label="Đang kiểm tra bài thi đang dở…" lines={2} />
            ) : resume.error ? (
              <ErrorState message={resume.error} onRetry={resume.refresh} />
            ) : (
              <div className={styles.mockSession}>
                {saved ? (
                  <>
                    <div className={styles.mockSessionMeta}>
                      <strong>Đã lưu {saved.turns.length}/9 lượt trả lời</strong>
                      <span className={styles.mockMetaSep} aria-hidden="true">
                        •
                      </span>
                      <StatusBadge
                        tone="info"
                        className={styles.mockModeBadge}
                        icon={saved.audio_required === false ? <FileText size={13} /> : <Mic size={13} />}
                      >
                        Chế độ: {saved.audio_required === false ? "Văn bản" : "Ghi âm"}
                      </StatusBadge>
                    </div>
                    <div className={styles.mockProgress}>
                      <p className={styles.mockProgressHeader}>
                        <span>
                          {saved.question
                            ? saved.part > 1
                              ? `Tiến độ bài thi (Part 1 → Part ${saved.part})`
                              : "Tiến độ bài thi (Part 1)"
                            : "Tiến độ bài thi (Hoàn tất 3 Part)"}
                        </span>
                        <strong className={styles.mockPercent}>{Math.round((saved.turns.length / 9) * 100)}%</strong>
                      </p>
                      <ProgressBar label="Tiến độ phiên đã lưu" value={saved.turns.length} max={9} />
                    </div>
                    {saved.topic_available === false && (
                      <p role="status" className={styles.error}>
                        Bộ đề {saved.topic_id} đã ngừng phục vụ. Hãy chọn Bắt đầu phiên mới để làm đề hiện hành.
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <h3>Đề thi thử ngẫu nhiên</h3>
                    <p className={styles.muted}>
                      Thi liên tục Part 1, Part 2 và Part 3 bằng giọng nói với 9 lượt trả lời. Đề được bốc từ những đề
                      tài khoản chưa hoàn thành.
                    </p>
                  </>
                )}
                <AudioConsent
                  id="mock-audio-consent"
                  checked={lobbyConsent}
                  disabled={deviceBusy}
                  onChange={setLobbyConsent}
                  label="Tôi đồng ý để AI thu và xử lý bản ghi âm giọng nói cho phiên thi này (bản thu chỉ giữ tạm để chấm phát âm và tự động xóa sau khi chấm xong)."
                />
                <div className={styles.actions}>
                  <ClayButton
                    disabled={deviceBusy || !lobbyConsent || saved?.topic_available === false}
                    onClick={() => (saved ? start(saved.id) : start())}
                  >
                    {saved ? (
                      <>
                        <Play size={16} aria-hidden="true" />
                        Khôi phục phiên đã lưu
                      </>
                    ) : (
                      <>
                        Bắt đầu thi thử
                        <ArrowRight size={17} aria-hidden="true" />
                      </>
                    )}
                  </ClayButton>
                  {saved && (
                    <Button
                      variant="secondary"
                      disabled={deviceBusy || !lobbyConsent}
                      onClick={() => setDialog("replace")}
                    >
                      <RotateCcw size={16} aria-hidden="true" />
                      Bắt đầu phiên mới
                    </Button>
                  )}
                </div>
              </div>
            )}
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
          </div>
          <section className={`${styles.mockSection} ${styles.mockDeviceSection}`} aria-labelledby="mock-device-title">
            <div className={styles.toolbar}>
              <h3 id="mock-device-title" className={styles.mockDeviceHeading}>
                <Headphones size={18} aria-hidden="true" className={styles.mockDeviceIcon} />
                Kiểm tra thiết bị trước khi vào phòng
              </h3>
              <StatusBadge
                tone={microphone === "ready" ? "success" : microphone === "checking" ? "info" : "neutral"}
                icon={<span className={styles.statusDot} />}
                role="status"
              >
                {microphone === "ready"
                  ? "Thiết bị sẵn sàng"
                  : microphone === "checking"
                    ? "Đang thử micro…"
                    : "Chưa thử micro"}
              </StatusBadge>
            </div>
            <div className={styles.mockDevices}>
              <ExaminerVoicePicker selection={voices} disabled={deviceBusy} label="Giọng giám khảo AI" />
              <div className={styles.mockDeviceAction}>
                <SpeakerCheck disabled={busy} voice={voices.voice} onStatusChange={setSpeakerMessage} />
              </div>
              <div className={styles.mockDeviceAction}>
                <Button variant="secondary" disabled={deviceBusy} onClick={() => void testMicrophone()}>
                  <Mic size={17} aria-hidden="true" /> Thử micro
                </Button>
              </div>
            </div>
            {speakerMessage && (
              <p className={styles.muted} role="status">
                {speakerMessage}
              </p>
            )}
            {microphone === "ready" && microphoneLabel && (
              <p className={styles.muted} role="status">
                Micro đang dùng: {microphoneLabel}
              </p>
            )}
            {microphoneError && (
              <p className={styles.error} role="alert">
                {microphoneError}
              </p>
            )}
          </section>
          <footer className={styles.mockFooter}>
            {saved && (
              <details className={styles.mockFooterDetails}>
                <summary className={styles.mockFooterSummary}>
                  <Folder size={15} aria-hidden="true" />
                  <span>Quản lý phiên</span>
                  <ChevronDown size={15} aria-hidden="true" className={styles.mockChevron} />
                </summary>
                <div className={styles.mockFooterPanel}>
                  <Button variant="danger" disabled={deviceBusy} onClick={() => setDialog("discard")}>
                    Xóa phiên
                  </Button>
                </div>
              </details>
            )}
            <ProviderSettings compact />
            <p className={styles.mockAutosave}>Tự động lưu tiến độ sau mỗi câu trả lời</p>
          </footer>
        </GlassSurface>
        <ConfirmDialog
          open={dialog === "discard" || dialog === "replace"}
          title={dialog === "replace" ? "Bắt đầu phiên mới?" : "Xóa phiên đang dở?"}
          consequence={
            dialog === "replace"
              ? "Khi mở được phiên mới, phiên đang dở cùng câu trả lời và bản thu của phiên đó sẽ bị xóa."
              : "Phiên thi, các câu trả lời đã lưu và bản thu trong phiên sẽ bị xóa."
          }
          confirmLabel={dialog === "replace" ? "Đồng ý và bắt đầu phiên mới" : "Xóa phiên"}
          busy={busy}
          onCancel={() => setDialog(null)}
          onConfirm={() => {
            const id = resume.state?.id;
            setDialog(null);
            if (!id) return;
            if (dialog === "replace") start(undefined, id);
            else discard(id);
          }}
        />
      </>
    );
  }

  return (
    <GlassSurface tier="solid" as="section" padding="none" className={`${styles.exam} ${styles.mockCard}`}>
      <div className={styles.mockSection}>
        <div className={styles.toolbar}>
          <div className={styles.mockTitleRow}>
            {state.question && <StatusBadge tone="info">Part {state.part}</StatusBadge>}
            <h2>{state.question ? `Part ${state.part} · Câu ${state.turns.length + 1}` : "Chấm bài thi Speaking"}</h2>
          </div>
          <ol className={styles.examParts} aria-label="Các phần thi">
            {[1, 2, 3].map((part) => (
              <li key={part} aria-current={part === state.part ? "step" : undefined}>
                Part {part}
              </li>
            ))}
          </ol>
        </div>
        <div className={styles.mockProgress}>
          <p className={styles.mockProgressHeader}>
            <span>{state.turns.length}/9 lượt đã lưu</span>
            <strong className={styles.mockPercent}>{Math.round((state.turns.length / 9) * 100)}%</strong>
          </p>
          <ProgressBar value={state.turns.length} max={9} label="Tiến độ thi thử" />
        </div>
        {state.turns.length > 0 && (
          <details className={styles.details}>
            <summary>Hội thoại đã lưu ({state.turns.length} lượt)</summary>
            <ol className={styles.previewQuestions}>
              {state.turns.map((turn) => (
                <li key={turn.id} lang="en">
                  <strong>{turn.question}</strong>
                  <p>{turn.transcript || "Hết giờ · Chưa ghi nhận câu trả lời"}</p>
                </li>
              ))}
            </ol>
          </details>
        )}
        {state.question && (
          <>
            {textOnly ? (
              <div lang="en" className={styles.stack}>
                <h3>{state.question.prompt}</h3>
                {state.question.cues.length > 0 && (
                  <ul>
                    {state.question.cues.map((cue) => (
                      <li key={cue}>{cue}</li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <>
                <ExaminerVoicePicker selection={voices} disabled={blocked || draft.speaking || draft.recording} />
                <ExaminerQuestion
                  key={`${state.question.id}-${voices.voice?.id ?? "auto"}`}
                  question={state.question}
                  credential={{ session_id: state.id, token: null }}
                  voice={voices.voice}
                  autoPlay={!timedMock || preparationPending}
                  disabled={busy || grade.busy || (timedMock && !preparationPending)}
                  onSpeaking={draft.setSpeaking}
                  onReadComplete={beginPreparation}
                  listening={draft.recording}
                  processing={busy}
                />
              </>
            )}
            {preparationPending && (
              <Button disabled={blocked || draft.speaking} onClick={beginPreparation}>
                Bắt đầu 60 giây chuẩn bị
              </Button>
            )}
            {(remaining > 0 || preparationPending) && (
              <PreparationClock remaining={preparationPending ? prepareSeconds : remaining} />
            )}
            {state.question.part === 2 && <PartTwoNotes key={state.question.id} defaultOpen />}
            {state.hint && <p role="status">{state.hint}</p>}
            {textOnly ? (
              <Field label="Câu trả lời bằng tiếng Anh">
                <Textarea
                  rows={5}
                  maxLength={12000}
                  value={writtenAnswer}
                  disabled={blocked || preparationPending || remaining > 0}
                  onChange={(event) => setWrittenAnswer(event.target.value)}
                />
              </Field>
            ) : (
              <Recorder
                draft={draft}
                question={state.question}
                disabled={busy || grade.busy || preparationPending || remaining > 0}
                autoStart={timedMock && !preparationPending && remaining === 0}
                onTimeLimit={
                  timedMock
                    ? (audio) => {
                        timedAnswer.current = audio;
                        send(state, audio);
                      }
                    : undefined
                }
              />
            )}
          </>
        )}
        {busy && timedMock && draft.audio && draft.audio === timedAnswer.current && (
          <p role="status">Hết giờ · Đang nộp Part 2 và mở Part 3…</p>
        )}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        {grade.feedback}
        {!state.question && (
          <GradeButtons label="Chấm toàn phiên" disabled={blocked || !draft.consent} panel onGrade={setDialog} />
        )}
        <div className={styles.actions}>
          {state.question && (
            <ClayButton
              disabled={
                blocked ||
                draft.speaking ||
                !draft.consent ||
                preparationPending ||
                remaining > 0 ||
                !(textOnly ? writtenAnswer.trim() : draft.audio)
              }
              onClick={() => send(state)}
            >
              Gửi câu trả lời
            </ClayButton>
          )}
          <Button variant="ghost" disabled={blocked} onClick={() => setDialog("leave")}>
            Tạm rời phòng
          </Button>
        </div>
      </div>
      <footer className={styles.mockFooter}>
        <details className={styles.mockFooterDetails}>
          <summary className={styles.mockFooterSummary}>
            <Folder size={15} aria-hidden="true" />
            <span>Quản lý phiên</span>
            <ChevronDown size={15} aria-hidden="true" className={styles.mockChevron} />
          </summary>
          <div className={`${styles.mockFooterPanel} ${styles.actions}`}>
            <Button variant="secondary" disabled={blocked} onClick={() => void perform(() => synchronize(state))}>
              Đồng bộ phiên
            </Button>
            <Button variant="danger" disabled={blocked} onClick={() => setDialog("discard")}>
              Xóa phiên
            </Button>
          </div>
        </details>
        <p className={styles.mockAutosave}>Tự động lưu tiến độ sau mỗi câu trả lời</p>
      </footer>
      <ConfirmDialog
        open={dialog !== null}
        busy={busy || grade.busy}
        onCancel={() => setDialog(null)}
        title={pendingGrade ? "Chấm bài thi?" : dialog === "discard" ? "Xóa phiên thi?" : "Tạm rời phòng?"}
        consequence={
          pendingGrade
            ? "Hệ thống sẽ xử lý 9 câu đã nộp."
            : dialog === "discard"
              ? "Mọi câu trả lời và bản thu trong phiên này sẽ bị xóa."
              : "Câu đã nộp được giữ lại. Bản ghi đang làm sẽ bị bỏ."
        }
        confirmLabel={pendingGrade ? "Nộp bài" : dialog === "discard" ? "Xóa phiên" : "Tạm rời phòng"}
        onConfirm={() => {
          setDialog(null);
          if (dialog === "leave") leave();
          if (dialog === "discard") discard(state.id);
          if (pendingGrade)
            void grade.run(async (onProgress) => {
              const result = await speakingApi.evaluate(state.id, draft.consent, {
                gradingMode: pendingGrade,
                targetBand,
                onProgress,
              });
              onHistoryChange();
              exit();
              return result;
            });
        }}
      />
    </GlassSurface>
  );
}
