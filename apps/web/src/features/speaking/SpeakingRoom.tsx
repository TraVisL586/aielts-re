import styles from "./Media.module.css";
import {
  AgentProgress,
  type AgentStep,
  Button,
  ClayButton,
  ConfirmDialog,
  Field,
  GlassSurface,
  IconButton,
  Select,
  StatusBadge,
} from "../../design-system";
import { useFocusMode } from "../../app/providers/FocusModeProvider";
import { useEffect, useRef, useState } from "react";
import { SpeakerCheck } from "./SpeakerCheck";
import { ChevronDown, MessageCircle, MessageSquareText, Mic, MicOff, Users, X } from "lucide-react";
import {
  speakingApi,
  type Assessment,
  type GradeOptions,
  type GradingEvent,
  type Part,
  type Question,
  type Topic,
} from "../../services/speakingService";
import { AudioPlayer, audioTime } from "./AudioPlayer";
import { ExaminerAvatar } from "./ExaminerAvatar";
import { PartTwoNotes } from "./PracticeTools";
import { useSession } from "../auth";
import { RoomRecordings, saveRoomRecording } from "./RoomRecordings";
import { SpeakingResult, type RoomSessionMetrics } from "./SpeakingResults";
import { SpeakingConversation } from "./liveAudio";
import { useLiveSpeechPreview } from "./liveSpeechPreview";
import { countdownTime, PART_TWO_ANSWER_SECONDS, PART_TWO_PREPARATION_SECONDS, useCountdown } from "./partTwoTiming";

type Props = {
  topics: Topic[];
  topicsLoading?: boolean;
  topicsError?: string;
  onRetryTopics?: () => void;
  targetBand?: number | null;
  onHistoryChange?: () => void;
};
type Message = { role: "user" | "examiner"; turn: number; text: string; provisional?: boolean };

type SessionSnapshot = {
  candidateAudio: Blob;
  fullAudio: Blob;
  question: string;
  part: Part;
  topicId: string;
  startedAt: number;
  finishedAt: number;
  turnsCount: number;
  avgResponseSeconds?: number;
  examinerStyle: "exam" | "coach";
  criterionFocus: "all" | "FC" | "LR" | "GRA";
};

const ROOM_STAGES: Record<GradingEvent["stage"], string> = {
  stt: "Chuyển ghi âm thành văn bản nguyên văn",
  prepare: "Chuẩn bị bài làm",
  score: "Chấm 4 tiêu chí IELTS (FC, LR, GRA, PR)",
  verify: "Kiểm tra dẫn chứng & lỗi phát âm/từ vựng",
  examiner: "Chấm độc lập",
  finalize: "Lưu lịch sử & hoàn tất kết quả",
};

export function SpeakingRoom({
  topics,
  topicsLoading = false,
  topicsError = "",
  onRetryTopics,
  targetBand = null,
  onHistoryChange,
}: Props) {
  const { identity } = useSession();
  const owner = identity?.actorId;
  const [part, setPart] = useState<Part>(1);
  const [sessionPart, setSessionPart] = useState<Part>(1);
  const [preparationDeadline, setPreparationDeadline] = useState<number | null>(null);
  const [answerDeadline, setAnswerDeadline] = useState<number | null>(null);
  const preparationRemaining = useCountdown(preparationDeadline);
  const answerRemaining = useCountdown(answerDeadline);
  const [topic, setTopic] = useState("");
  const [examinerStyle, setExaminerStyle] = useState<"exam" | "coach">("exam");
  const [criterionFocus, setCriterionFocus] = useState<"all" | "FC" | "LR" | "GRA">("all");
  const [partTwoCue, setPartTwoCue] = useState<Question | null>(null);
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [answering, setAnswering] = useState(false);
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [showTranscript, setShowTranscript] = useState(true);
  const [holdTurn, setHoldTurn] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [liveCaptionTurn, setLiveCaptionTurn] = useState<number | null>(null);
  const [hasCandidateSpeech, setHasCandidateSpeech] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");
  const [recordingsRevision, setRecordingsRevision] = useState(0);
  const [recordingsError, setRecordingsError] = useState("");
  const [speakerMessage, setSpeakerMessage] = useState("");
  const [consent, setConsent] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [grading, setGrading] = useState(false);
  const [gradingSteps, setGradingSteps] = useState<AgentStep[]>([]);
  const [gradingError, setGradingError] = useState("");
  const [roomResult, setRoomResult] = useState<Assessment | null>(null);
  const [roomAudio, setRoomAudio] = useState<Blob | null>(null);
  const [roomMetrics, setRoomMetrics] = useState<RoomSessionMetrics | null>(null);
  const [lastSnapshot, setLastSnapshot] = useState<SessionSnapshot | null>(null);
  const [openingHistoryRunId, setOpeningHistoryRunId] = useState<string | null>(null);
  const { enter, exit } = useFocusMode();
  const startButton = useRef<HTMLButtonElement>(null);
  const roomTitle = useRef<HTMLHeadingElement>(null);
  const conversation = useRef<SpeakingConversation | null>(null);
  const preservedAudio = useRef<{ fullSession: Blob | null; candidateOnly: Blob | null } | null>(null);
  const preservedMeta = useRef<{
    question: string;
    part: Part;
    topicId: string;
    startedAt: number;
    finishedAt: number;
    turnsCount: number;
    avgResponseSeconds?: number;
  } | null>(null);
  const sessionPartRef = useRef<Part>(part);
  const topicRef = useRef(topic);
  const examinerStyleRef = useRef(examinerStyle);
  const criterionFocusRef = useRef(criterionFocus);
  const [hasPreservedAudio, setHasPreservedAudio] = useState(false);
  const answerTurn = useRef(0);
  const examinerSpeaking = useRef(false);
  const partTwoComplete = useRef(false);
  const authoritativeTurns = useRef<Set<number>>(new Set());
  const previewRef = useRef("");
  const sessionStartedAt = useRef(0);
  const answerReadyAt = useRef<number | null>(null);
  const responseLatencies = useRef<number[]>([]);
  const messagesRef = useRef<Message[]>([]);
  const transcript = useRef<HTMLOListElement>(null);
  const liveCaption = useRef<HTMLDivElement>(null);
  const followTranscript = useRef(true);

  messagesRef.current = messages;

  const liveUserText =
    liveCaptionTurn !== null
      ? (messages.find((message) => message.role === "user" && message.turn === liveCaptionTurn)?.text ?? "").trim()
      : "";
  const previewUserText = useLiveSpeechPreview(
    active && ready && showTranscript && answering && !paused,
    liveCaptionTurn,
  );
  previewRef.current = previewUserText;
  const displayedUserSpeech = liveUserText || previewUserText;
  const displayedMessages =
    liveCaptionTurn !== null &&
    displayedUserSpeech &&
    !messages.some((message) => message.role === "user" && message.turn === liveCaptionTurn)
      ? [...messages, { role: "user" as const, turn: liveCaptionTurn, text: displayedUserSpeech, provisional: true }]
      : messages;

  useEffect(() => {
    const list = transcript.current;
    if (list && followTranscript.current) list.scrollTop = list.scrollHeight;
  }, [displayedMessages]);

  useEffect(() => {
    const caption = liveCaption.current;
    if (caption) caption.scrollTop = caption.scrollHeight;
  }, [displayedUserSpeech]);

  useEffect(() => {
    if (active) roomTitle.current?.focus();
  }, [active]);

  useEffect(() => {
    if (!active || !ready) return;
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [active, ready]);

  useEffect(() => {
    if (!active || !ready || preparationDeadline === null) return;
    const timer = window.setTimeout(
      () => {
        setPreparationDeadline(null);
        if (conversation.current?.beginAnswer(PART_TWO_ANSWER_SECONDS)) {
          answerTurn.current++;
          setLiveCaptionTurn(answerTurn.current);
          setAnswering(true);
          setAnswerDeadline(Date.now() + PART_TWO_ANSWER_SECONDS * 1000);
        }
      },
      Math.max(0, preparationDeadline - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [active, ready, preparationDeadline]);

  useEffect(
    () => () => {
      conversation.current?.close();
      exit();
    },
    [exit],
  );

  function closeLiveResources() {
    conversation.current?.close();
    conversation.current = null;
    setActive(false);
    setReady(false);
    setSpeaking(false);
    setAnswering(false);
    setRecording(false);
    setLiveCaptionTurn(null);
    setPreparationDeadline(null);
    setAnswerDeadline(null);
    setConfirmExit(false);
    exit();
  }

  async function runRoomGrading(snapshot: SessionSnapshot, gradingMode: GradeOptions["gradingMode"] = "single") {
    setGrading(true);
    setGradingError("");
    setGradingSteps([]);
    setRoomResult(null);
    setRoomAudio(snapshot.fullAudio);
    setRoomMetrics({
      avgResponseSeconds: snapshot.avgResponseSeconds,
      turnsCount: snapshot.turnsCount,
      examinerStyle: snapshot.examinerStyle,
      criterionFocus: snapshot.criterionFocus,
    });
    try {
      const assessed = await speakingApi.assessRoom(
        snapshot.candidateAudio,
        true,
        {
          question: snapshot.question,
          part: snapshot.part,
          topicId: snapshot.topicId || undefined,
        },
        {
          gradingMode,
          targetBand: targetBand ?? null,
          attemptStartedAt: snapshot.startedAt,
          attemptFinishedAt: snapshot.finishedAt,
          onProgress: (event) =>
            setGradingSteps((old) => {
              const id = `${event.role}-${event.stage}`;
              const stepStatus =
                event.status === "completed" ? "done" : event.status === "failed" ? "error" : "running";
              const label =
                event.role === "single"
                  ? ROOM_STAGES[event.stage]
                  : `${ROOM_STAGES[event.stage]} · ${event.role === "moderator" ? "Điều phối" : `Giám khảo ${event.role}`}`;
              const next = { id, label, status: stepStatus } satisfies AgentStep;
              return old.some((step) => step.id === id)
                ? old.map((step) => (step.id === id ? next : step))
                : [...old, next];
            }),
        },
      );
      setRoomResult(assessed);
      if (owner) {
        await saveRoomRecording(owner, snapshot.fullAudio, {
          runId: assessed.run_id,
          topicTitle: assessed.attempt?.topic_title ?? `Phòng luyện nói · Part ${snapshot.part}`,
          part: snapshot.part,
          overall: assessed.overall,
          durationSeconds:
            assessed.attempt?.duration_seconds ?? Math.max(1, Math.round(snapshot.finishedAt - snapshot.startedAt)),
          turnsCount: snapshot.turnsCount,
          avgResponseSeconds: snapshot.avgResponseSeconds,
          examinerStyle: snapshot.examinerStyle,
          criterionFocus: snapshot.criterionFocus,
        }).then(
          () => setRecordingsRevision((value) => value + 1),
          () => setRecordingsError("Đã chấm xong nhưng trình duyệt không lưu được file ghi âm."),
        );
      }
      onHistoryChange?.();
    } catch (cause) {
      setGradingError(cause instanceof Error ? cause.message : "Chưa chấm được phiên luyện nói. Hãy thử lại.");
    } finally {
      setGrading(false);
    }
  }

  function collectSessionMeta(now: number) {
    const examinerQuestions = messagesRef.current
      .filter((message) => message.role === "examiner")
      .map((message) => message.text.trim())
      .filter(Boolean)
      .join(" | ");
    const userTurnsCount = Math.max(
      messagesRef.current.filter((message) => message.role === "user").length,
      answerTurn.current,
    );
    const latencies = responseLatencies.current;
    return {
      question: examinerQuestions || `Live Speaking Room Part ${sessionPartRef.current}`,
      part: sessionPartRef.current,
      topicId: topicRef.current,
      startedAt: sessionStartedAt.current || now,
      finishedAt: now,
      turnsCount: userTurnsCount,
      avgResponseSeconds: latencies.length
        ? Number((latencies.reduce((sum, value) => sum + value, 0) / latencies.length).toFixed(2))
        : undefined,
    };
  }

  function downloadTemporaryAudio(audio: Blob) {
    const url = URL.createObjectURL(audio);
    const link = document.createElement("a");
    link.href = url;
    link.download = `aielts-luyen-noi-tam-${Math.round(Date.now() / 1000)}.wav`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function finishSession(shouldGrade = true) {
    const liveCaptured = conversation.current?.captureSessionAudio?.() ?? null;
    const useLive = Boolean(liveCaptured?.candidateOnly);
    const captured = useLive
      ? liveCaptured!
      : (preservedAudio.current ?? liveCaptured ?? { fullSession: null, candidateOnly: null });
    const meta = !useLive && preservedMeta.current ? preservedMeta.current : collectSessionMeta(Date.now() / 1000);
    preservedAudio.current = null;
    preservedMeta.current = null;
    setHasPreservedAudio(false);
    closeLiveResources();

    const fullAudio = captured.fullSession ?? captured.candidateOnly;
    if (shouldGrade && captured.candidateOnly && fullAudio) {
      const snapshot: SessionSnapshot = {
        candidateAudio: captured.candidateOnly,
        fullAudio,
        question: meta.question,
        part: meta.part,
        topicId: meta.topicId,
        startedAt: meta.startedAt,
        finishedAt: meta.finishedAt,
        turnsCount: meta.turnsCount,
        avgResponseSeconds: meta.avgResponseSeconds,
        examinerStyle: examinerStyleRef.current,
        criterionFocus: criterionFocusRef.current,
      };
      setLastSnapshot(snapshot);
      void runRoomGrading(snapshot, "single");
      return;
    }

    window.requestAnimationFrame(() => startButton.current?.focus());
  }

  async function openHistorySession(runId: string, audio: Blob) {
    setOpeningHistoryRunId(runId);
    setRecordingsError("");
    setGradingError("");
    try {
      const loaded = await speakingApi.historyResult(runId);
      setRoomResult(loaded);
      setRoomAudio(audio);
      setLastSnapshot(null);
    } catch {
      setRecordingsError("Chưa tải được kết quả phân tích IELTS của phiên này.");
    } finally {
      setOpeningHistoryRunId(null);
    }
  }

  function backToLobby() {
    setRoomResult(null);
    setRoomAudio(null);
    setGradingError("");
    setGradingSteps([]);
    window.requestAnimationFrame(() => startButton.current?.focus());
  }

  function start(reconnect = false) {
    if (!owner || !consent) return;
    if (!reconnect) {
      preservedAudio.current = null;
      preservedMeta.current = null;
      setHasPreservedAudio(false);
    }
    conversation.current?.close();
    roomTitle.current?.focus();
    setError("");
    setRecordingsError("");
    setGradingError("");
    setRoomResult(null);
    setRoomAudio(null);
    setRoomMetrics(null);
    setLastSnapshot(null);
    setPartTwoCue(null);
    setMessages([]);
    setLiveCaptionTurn(null);
    setHasCandidateSpeech(false);
    authoritativeTurns.current = new Set();
    previewRef.current = "";
    answerReadyAt.current = null;
    responseLatencies.current = [];
    sessionStartedAt.current = Date.now() / 1000;
    if (part === 2 && topic && typeof speakingApi.topicDetail === "function") {
      void speakingApi
        .topicDetail(topic)
        .then((detail) => {
          const cue = detail.questions.find((item) => item.part === 2) ?? null;
          setPartTwoCue(cue);
        })
        .catch(() => setPartTwoCue(null));
    }
    examinerSpeaking.current = false;
    followTranscript.current = true;
    answerTurn.current = 0;
    partTwoComplete.current = false;
    sessionPartRef.current = part;
    topicRef.current = topic;
    examinerStyleRef.current = examinerStyle;
    criterionFocusRef.current = criterionFocus;
    setSessionPart(part);
    setPreparationDeadline(null);
    setAnswerDeadline(null);
    setElapsed(0);
    setPaused(false);
    setHoldTurn(false);
    setReady(false);
    setSpeaking(false);
    setAnswering(false);
    setRecording(false);
    setActive(true);
    enter({
      title: "Speaking · Hội thoại",
      onExitRequest: () => {
        if (conversation.current || preservedAudio.current?.candidateOnly) setConfirmExit(true);
        else finishSession(false);
      },
    });
    const live = new SpeakingConversation({
      onReady: () => setReady(true),
      onSpeaking: (isSpeaking) => {
        examinerSpeaking.current = isSpeaking;
        setSpeaking(isSpeaking);
        if (isSpeaking) setLiveCaptionTurn(null);
      },
      onAnswerReady: (canAnswer) => {
        if (!canAnswer) return;
        if (part === 2 && !partTwoComplete.current) {
          setPreparationDeadline(Date.now() + PART_TWO_PREPARATION_SECONDS * 1000);
        } else if (live.beginAnswer()) {
          answerTurn.current++;
          answerReadyAt.current = performance.now();
          setLiveCaptionTurn(answerTurn.current);
          setAnswering(true);
        }
      },
      onAnswerStarted: () => {
        if (answerReadyAt.current !== null) {
          const latencySeconds = Math.max(0, (performance.now() - answerReadyAt.current) / 1000);
          responseLatencies.current.push(latencySeconds);
          answerReadyAt.current = null;
        }
        setRecording(true);
        setHasCandidateSpeech(true);
        setLiveCaptionTurn(answerTurn.current);
      },
      onAnswerEnded: () => {
        const turn = answerTurn.current;
        const preview = previewRef.current.trim();
        if (preview) {
          setMessages((previous) =>
            previous.some((message) => message.role === "user" && message.turn === turn)
              ? previous
              : [...previous, { role: "user", turn, text: preview, provisional: true }],
          );
        }
        setAnswering(false);
        setRecording(false);
        if (part === 2 && !partTwoComplete.current) {
          partTwoComplete.current = true;
          setAnswerDeadline(null);
          sessionPartRef.current = 3;
          setSessionPart(3);
        }
      },
      onTranscript: (role, text, meta) => {
        const turn = meta?.turn ?? answerTurn.current;
        const replace = Boolean(meta?.replace);
        if (role === "user") {
          setHasCandidateSpeech(true);
          if (replace) {
            authoritativeTurns.current.add(turn);
          } else if (authoritativeTurns.current.has(turn)) {
            return;
          }
          if (!examinerSpeaking.current && turn === answerTurn.current) setLiveCaptionTurn(turn);
        }
        setMessages((previous) => {
          const index = previous.findIndex((message) => message.role === role && message.turn === turn);
          if (index < 0) return [...previous, { role, turn, text, provisional: false }];
          const existing = previous[index];
          const nextText = replace || existing.provisional ? text : existing.text + text;
          return previous.map((message, position) =>
            position === index ? { ...message, text: nextText, provisional: false } : message,
          );
        });
      },
      onError: (message) => {
        const activeConversation = conversation.current ?? live;
        const captured = activeConversation?.captureSessionAudio?.() ?? null;
        if (captured && (captured.candidateOnly || (!preservedAudio.current?.candidateOnly && captured.fullSession))) {
          preservedAudio.current = captured;
          preservedMeta.current = collectSessionMeta(Date.now() / 1000);
          setHasPreservedAudio(Boolean(captured.candidateOnly));
        }
        conversation.current = null;
        setError(message);
        setReady(false);
        setSpeaking(false);
        setAnswering(false);
        setRecording(false);
        setPreparationDeadline(null);
        setAnswerDeadline(null);
        setPaused(false);
      },
    });
    conversation.current = live;
    void live.start(part, topic, { style: examinerStyle, focus: criterionFocus });
  }

  const status = error
    ? "Buổi trò chuyện đã dừng"
    : !ready
      ? "Đang kết nối phòng luyện nói…"
      : speaking
        ? "Giám khảo đang nói"
        : answering
          ? paused
            ? "Micro đang tắt"
            : recording
              ? "Đang ghi âm"
              : "Đang chờ bạn nói"
          : preparationRemaining !== null
            ? "Đang chuẩn bị Part 2"
            : "Đang chờ giám khảo…";

  if (!active && grading) {
    return (
      <GlassSurface as="section" tier="solid" padding="lg" className={styles.voiceRoom}>
        <AgentProgress
          title="Đang chấm phiên luyện nói theo 4 tiêu chí IELTS"
          steps={gradingSteps}
          status="Đang chuyển transcript nguyên văn và phân tích phát âm (PR), từ vựng (LR), ngữ pháp (GRA) và độ trôi chảy (FC)…"
        />
      </GlassSurface>
    );
  }

  if (!active && roomResult) {
    return (
      <SpeakingResult
        result={roomResult}
        sessionAudio={roomAudio}
        roomMetrics={roomMetrics}
        onBack={backToLobby}
        nextActions={
          <>
            {lastSnapshot && roomResult.attempt?.grading_mode !== "panel" && (
              <Button variant="secondary" onClick={() => void runRoomGrading(lastSnapshot, "panel")}>
                <Users size={17} aria-hidden="true" />
                Chấm lại với 2 giám khảo
              </Button>
            )}
            <ClayButton onClick={backToLobby}>Luyện phiên mới</ClayButton>
          </>
        }
      />
    );
  }

  if (!active && gradingError) {
    return (
      <GlassSurface as="section" tier="solid" padding="lg" className={styles.voiceRoom}>
        <div className={styles.audio}>
          <h2>Chưa chấm được phiên luyện nói</h2>
          <p className={styles.error} role="alert">
            {gradingError}
          </p>
          {roomAudio && (
            <div className={styles.audio}>
              <p className={styles.muted}>
                Bản ghi toàn bộ phiên từ đầu đến cuối vẫn được giữ an toàn trên trình duyệt:
              </p>
              <AudioPlayer audio={roomAudio} disabled={false} />
            </div>
          )}
          <div className={styles.actions}>
            {lastSnapshot && (
              <ClayButton onClick={() => void runRoomGrading(lastSnapshot, "single")}>Thử chấm lại</ClayButton>
            )}
            {roomAudio && (
              <Button variant="secondary" onClick={() => downloadTemporaryAudio(roomAudio)}>
                Tải bản ghi tạm
              </Button>
            )}
            <Button variant="secondary" onClick={backToLobby}>
              Quay lại phòng luyện nói
            </Button>
          </div>
        </div>
      </GlassSurface>
    );
  }

  return (
    <>
      {!active && (
        <GlassSurface as="section" tier="solid" padding="none" className={styles.roomCard}>
          <div className={styles.roomSetup}>
            <div className={styles.roomPreview}>
              <ExaminerAvatar size={260} />
            </div>
            <div className={styles.roomSetupContent}>
              <div className={styles.roomTitleRow}>
                <h2>Phòng luyện nói của bạn</h2>
                <StatusBadge tone="info">Hội thoại trực tiếp</StatusBadge>
              </div>
              <p className={styles.muted}>
                {part === 2
                  ? "Part 2 có 01:00 chuẩn bị và 02:00 ghi âm tự động. Sau đó, giám khảo chuyển sang Part 3. Khi kết thúc, AI chấm 4 tiêu chí IELTS và lưu bản ghi toàn phiên."
                  : "Micro bắt đầu khi bạn nói sau câu hỏi của giám khảo và dừng sau 5 giây im lặng. Khi kết thúc, hệ thống chấm 4 tiêu chí IELTS và lưu bản ghi toàn bộ phiên."}
              </p>
              <div className={styles.roomOptions}>
                <Field label="Phần luyện">
                  <Select value={part} onChange={(event) => setPart(Number(event.target.value) as Part)}>
                    <option value={1}>Part 1 · Làm quen</option>
                    <option value={2}>Part 2 · Kể chuyện</option>
                    <option value={3}>Part 3 · Thảo luận</option>
                  </Select>
                </Field>
                <Field label="Chủ đề">
                  <Select value={topic} disabled={topicsLoading} onChange={(event) => setTopic(event.target.value)}>
                    <option value="">Trò chuyện chủ đề tự do</option>
                    {topics.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Kiểu giám khảo IELTS">
                  <Select
                    value={examinerStyle}
                    onChange={(event) => setExaminerStyle(event.target.value as "exam" | "coach")}
                  >
                    <option value="exam">Sát phòng thi (chỉ hỏi nối tiếp)</option>
                    <option value="coach">Gia sư IELTS 1–1 (gợi ý nâng band ngắn)</option>
                  </Select>
                </Field>
                <Field label="Trọng tâm tiêu chí IELTS">
                  <Select
                    value={criterionFocus}
                    onChange={(event) => setCriterionFocus(event.target.value as "all" | "FC" | "LR" | "GRA")}
                  >
                    <option value="all">Tổng hợp 4 tiêu chí</option>
                    <option value="FC">FC · Mở rộng ý &amp; trôi chảy</option>
                    <option value="LR">LR · Từ vựng &amp; paraphrase</option>
                    <option value="GRA">GRA · Ngữ pháp &amp; câu phức</option>
                  </Select>
                </Field>
              </div>
              {topicsError && (
                <p className={styles.error} role="alert">
                  {topicsError}{" "}
                  <Button type="button" variant="ghost" onClick={onRetryTopics}>
                    Tải lại chủ đề
                  </Button>
                </p>
              )}
              <label className={styles.roomConsent} htmlFor="room-audio-consent">
                <input
                  id="room-audio-consent"
                  type="checkbox"
                  checked={consent}
                  onChange={(event) => setConsent(event.target.checked)}
                />
                <span className={styles.roomConsentText}>
                  <span>Tôi đồng ý để AI thu và xử lý giọng nói trong phiên hội thoại này để chấm điểm IELTS.</span>
                  <span className={styles.roomConsentNote}>
                    Bản ghi toàn phiên chỉ lưu cục bộ trên trình duyệt của bạn và có thể xóa bất cứ lúc nào.
                  </span>
                </span>
              </label>
              <div className={styles.roomSetupActions}>
                <ClayButton
                  ref={startButton}
                  className={styles.roomStartButton}
                  type="button"
                  disabled={!consent}
                  onClick={() => start(false)}
                >
                  <MessageCircle size={19} aria-hidden="true" />
                  Vào phòng luyện nói
                </ClayButton>
                <SpeakerCheck onStatusChange={setSpeakerMessage} />
              </div>
              {speakerMessage && (
                <p className={styles.dataNote} role="status">
                  {speakerMessage}
                </p>
              )}
              {recordingsError && (
                <p className={styles.error} role="alert">
                  {recordingsError}
                </p>
              )}
              {messages.length > 0 && (
                <p className={styles.dataNote}>
                  Buổi vừa rồi có {messages.filter((message) => message.role === "user").length} lượt trả lời của bạn.
                </p>
              )}
            </div>
          </div>
          {owner && (
            <footer className={styles.roomLobbyFooter}>
              <RoomRecordings
                key={owner}
                owner={owner}
                revision={recordingsRevision}
                openingRunId={openingHistoryRunId}
                onOpenResult={(runId, audio) => void openHistorySession(runId, audio)}
              />
              <p className={styles.roomFooterHint}>Điểm IELTS và bản ghi toàn phiên được lưu trong lịch sử của bạn</p>
            </footer>
          )}
        </GlassSurface>
      )}
      {active && (
        <GlassSurface
          as="section"
          tier="solid"
          padding="none"
          className={styles.voiceRoom}
          aria-labelledby="speaking-room-title"
        >
          <header className={styles.voiceHeader}>
            <div className={styles.roomTitleRow}>
              <h2 id="speaking-room-title" ref={roomTitle} tabIndex={-1}>
                Phòng luyện nói
              </h2>
              <StatusBadge tone="info">Part {sessionPart}</StatusBadge>
            </div>
            <span className={styles.voiceTimer}>
              Part {sessionPart} · {audioTime(elapsed)}
            </span>
          </header>
          <div className={styles.voiceMain}>
            <div className={styles.voiceConversation}>
              <ExaminerAvatar
                size={200}
                activity={
                  error ? "idle" : speaking ? "speaking" : paused ? "paused" : answering ? "listening" : "thinking"
                }
              />
            </div>
            {sessionPart === 2 && partTwoCue && (
              <div className={styles.roomCueCard} aria-label="Cue Card Part 2">
                <StatusBadge tone="info">IELTS Part 2 · Cue Card</StatusBadge>
                <h3 lang="en">{partTwoCue.prompt}</h3>
                {partTwoCue.cues.length > 0 && (
                  <ul lang="en">
                    {partTwoCue.cues.map((cue) => (
                      <li key={cue}>{cue}</li>
                    ))}
                  </ul>
                )}
                <PartTwoNotes key={partTwoCue.id} />
              </div>
            )}
            {sessionPart !== 2 && (
              <p className={styles.roomExamTip}>
                {sessionPart === 1
                  ? "Nghe câu hỏi trực tiếp bằng tai như phòng thi IELTS thật. Nếu nghe chưa rõ, hãy nói “Could you repeat the question, please?”"
                  : "Giám khảo hỏi xoáy theo ý bạn vừa nói. Nếu cần giải thích hoặc diễn đạt lại, hãy nói “Could you rephrase that?”"}
              </p>
            )}
            {showTranscript && (displayedUserSpeech || (recording && !paused)) && (
              <div
                ref={liveCaption}
                className={styles.liveUserCaption}
                data-active={Boolean(displayedUserSpeech) || undefined}
                role="region"
                aria-label="Lời nói trực tiếp của bạn"
                aria-live="polite"
              >
                <p
                  lang={displayedUserSpeech ? "en" : "vi"}
                  className={displayedUserSpeech ? styles.liveUserText : styles.liveUserPlaceholder}
                >
                  {displayedUserSpeech || "Đang nghe bạn nói…"}
                </p>
              </div>
            )}
          </div>
          <footer className={styles.voiceFooter}>
            {preparationRemaining !== null && (
              <p className={styles.clock} role="timer" aria-label="Thời gian chuẩn bị">
                Chuẩn bị · {countdownTime(preparationRemaining)}
              </p>
            )}
            {answerRemaining !== null && (
              <p className={styles.clock} role="timer" aria-label="Thời gian trả lời còn lại">
                Trả lời · {countdownTime(answerRemaining)}
              </p>
            )}
            {recordingsError && (
              <p className={styles.error} role="alert">
                {recordingsError}
              </p>
            )}
            <div className={styles.voiceToolbar}>
              <Button
                variant="secondary"
                aria-pressed={showTranscript}
                onClick={() => setShowTranscript(!showTranscript)}
              >
                Phụ đề
              </Button>
              <Button
                variant="secondary"
                aria-pressed={holdTurn}
                disabled={!ready || sessionPart === 2}
                onClick={() => {
                  conversation.current?.setHoldTurn(!holdTurn);
                  setHoldTurn(!holdTurn);
                }}
              >
                Giữ lượt
              </Button>
              {holdTurn && recording && (
                <Button variant="secondary" onClick={() => conversation.current?.endAnswer()}>
                  Nói xong
                </Button>
              )}
            </div>
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
            <div className={styles.liveControls}>
              <IconButton
                variant="secondary"
                label={paused ? "Bật lại micro" : "Tắt micro"}
                icon={paused ? <MicOff size={20} /> : <Mic size={20} />}
                disabled={!ready}
                onClick={() => {
                  conversation.current?.setPaused(!paused);
                  setPaused(!paused);
                }}
              />
              {error ? (
                <div className={styles.actions}>
                  <ClayButton type="button" onClick={() => start(true)}>
                    Thử kết nối lại
                  </ClayButton>
                  {(hasCandidateSpeech || hasPreservedAudio) && (
                    <Button
                      variant="secondary"
                      type="button"
                      onClick={() => {
                        const fallback =
                          conversation.current?.captureSessionAudio?.().fullSession ??
                          preservedAudio.current?.fullSession ??
                          preservedAudio.current?.candidateOnly;
                        if (fallback) downloadTemporaryAudio(fallback);
                      }}
                    >
                      Tải bản ghi tạm
                    </Button>
                  )}
                </div>
              ) : (
                <p className={styles.liveStatus} role="status" data-listening={answering && !paused}>
                  {status}
                </p>
              )}
              <IconButton
                variant="secondary"
                label="Kết thúc hội thoại"
                icon={<X size={20} />}
                onClick={
                  error && !hasCandidateSpeech && !hasPreservedAudio
                    ? () => finishSession(false)
                    : () => setConfirmExit(true)
                }
              />
            </div>
            <details className={styles.voiceTranscriptDrawer}>
              <summary className={styles.providerCompactSummary}>
                <MessageSquareText size={15} aria-hidden="true" />
                <span>Transcript hội thoại{displayedMessages.length > 0 ? ` (${displayedMessages.length})` : ""}</span>
                <ChevronDown size={15} aria-hidden="true" className={styles.providerChevron} />
              </summary>
              <div className={styles.voiceTranscriptBody}>
                {displayedMessages.length > 0 ? (
                  <ol
                    ref={transcript}
                    className={styles.voiceHistory}
                    aria-label="Hội thoại trực tiếp"
                    tabIndex={0}
                    onScroll={({ currentTarget: list }) => {
                      followTranscript.current = list.scrollHeight - list.scrollTop - list.clientHeight < 24;
                    }}
                  >
                    {displayedMessages.map((message) => (
                      <li key={`${message.role}-${message.turn}`} data-speaker={message.role}>
                        <strong>{message.role === "user" ? "Bạn" : "Giám khảo"}</strong>
                        <p lang="en">{message.text}</p>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className={styles.muted}>Chưa có nội dung hội thoại.</p>
                )}
              </div>
            </details>
          </footer>
        </GlassSurface>
      )}
      <ConfirmDialog
        open={confirmExit}
        title={
          hasCandidateSpeech || hasPreservedAudio ? "Kết thúc & chấm điểm phiên luyện nói?" : "Kết thúc hội thoại?"
        }
        consequence={
          hasCandidateSpeech || hasPreservedAudio
            ? "Hệ thống sẽ lưu bản ghi toàn phiên từ đầu đến cuối, chấm 4 tiêu chí IELTS (FC, LR, GRA, PR) và phân tích lỗi phát âm, từ vựng, ngữ pháp."
            : "Cuộc gọi sẽ ngắt và buổi luyện này sẽ kết thúc."
        }
        confirmLabel={hasCandidateSpeech || hasPreservedAudio ? "Kết thúc & Chấm điểm" : "Kết thúc"}
        onCancel={() => setConfirmExit(false)}
        onConfirm={() => finishSession(hasCandidateSpeech || hasPreservedAudio)}
      />
    </>
  );
}
