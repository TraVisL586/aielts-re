import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useFocusMode } from "../../app/providers";
import {
  Button,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorState,
  Field,
  GlassSurface,
  LoadingState,
  Textarea,
  Toast,
} from "../../design-system";
import { vocabApi, VocabularyError, type Feedback, type Session } from "../../services/vocabularyService";
import { useSession } from "../auth";
import { clearReviewDraft, readReviewDraft, writeReviewDraft, type PendingVocabularyRequest } from "./reviewDraft";
import { useVocabularyAudio } from "./useVocabularyAudio";
import { VocabularyReview } from "./VocabularyReview";
import styles from "./VocabularyRoute.module.css";
import { VocabularySummary } from "./VocabularySummary";

const newRequestId = () => crypto.randomUUID();

/** Phiên ôn từ vựng tập trung (`/vocabulary/review/:sessionId`), tách khỏi danh sách để giảm xao nhãng. */
export function VocabularyReviewRoute() {
  const { sessionId = "" } = useParams<{ sessionId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { status: authStatus, identity } = useSession();
  const { enter, exit } = useFocusMode();

  const ownerKey =
    authStatus === "learner" || authStatus === "teacher"
      ? identity?.actorId || identity?.username || identity?.displayName || authStatus
      : "guest";
  const studyActivity = searchParams.get("study_activity");

  const [session, setSession] = useState<Session | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [answer, setAnswer] = useState("");
  const [clarification, setClarification] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [errorCode, setErrorCode] = useState("");
  const [notice, setNotice] = useState("");
  const [stopOpen, setStopOpen] = useState(false);
  const [report, setReport] = useState<{ sense_id: string; event_id?: string } | null>(null);
  const [reportNote, setReportNote] = useState("");
  const [accent, setAccent] = useState("en-GB");

  const pending = useRef<PendingVocabularyRequest | null>(null);
  const working = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const answerRef = useRef(answer);
  const busyRef = useRef(busy);
  answerRef.current = answer;
  busyRef.current = busy;

  const audio = useVocabularyAudio(`review:${sessionId}:${session?.challenge?.challenge_id || ""}`, accent, setNotice);

  const applyRestoredSession = useCallback(
    (latest: Session) => {
      setSession(latest);
      const draft = readReviewDraft(latest, ownerKey);
      setAnswer(draft?.answer || "");
      pending.current = draft?.pending || null;
      setFeedback(null);
      setClarification("");
      if (draft?.pending) {
        setNotice("Lượt gửi trước chưa được xác nhận. Thử gửi lại để đối chiếu; ứng dụng giữ nguyên mã yêu cầu.");
      } else if (draft?.answer) {
        setNotice("Đã khôi phục câu trả lời đang nhập trong tab này. Câu chưa gửi chưa được tính.");
      }
    },
    [ownerKey],
  );

  const loadSession = useCallback(async () => {
    if (!sessionId) {
      setSession(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    setErrorCode("");
    try {
      const loadedSession = await vocabApi<Session>(`/sessions/${encodeURIComponent(sessionId)}`);
      applyRestoredSession(loadedSession);
    } catch (err) {
      setError((err as Error).message);
      setErrorCode(err instanceof VocabularyError ? err.code : "");
    } finally {
      setLoading(false);
    }
  }, [applyRestoredSession, sessionId]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  // Đăng ký trạng thái FocusMode khi buổi ôn đang diễn ra để nút Thoát/Esc hỏi xác nhận khi còn dữ liệu dở.
  useEffect(() => {
    const isActive = session?.status === "active";
    const isFinished = Boolean(session && session.status !== "active" && !feedback);
    enter({
      title: isFinished ? "Tổng kết buổi ôn" : "Phiên ôn từ vựng",
      onExitRequest: () => {
        if (isActive && (answerRef.current.trim() || pending.current?.kind.startsWith("answer:") || busyRef.current)) {
          setStopOpen(true);
          return;
        }
        exit();
        navigate(studyActivity ? `/study/learn/${encodeURIComponent(studyActivity)}` : "/vocabulary");
      },
    });
  }, [enter, exit, feedback, navigate, session, studyActivity]);

  useEffect(() => {
    if (session?.status === "active" && !feedback && !busy && !loading) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [session?.status, session?.cursor, session?.challenge?.hinted, feedback, busy, loading]);

  useEffect(() => {
    const prevent = (event: BeforeUnloadEvent) => {
      if (busy || (session?.status === "active" && answer.trim())) {
        event.preventDefault();
      }
    };
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, [answer, busy, session?.status]);

  function makeRequest(kind: string, data: Record<string, unknown>) {
    if (pending.current?.kind !== kind) {
      pending.current = { kind, payload: { ...data, request_id: newRequestId() } };
    }
    if (session && kind.startsWith("answer:")) {
      writeReviewDraft(session, answer, pending.current, ownerKey);
    }
    return pending.current.payload;
  }

  async function runAction(operation: () => Promise<void>) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError("");
    setErrorCode("");
    setNotice("");
    try {
      await operation();
    } catch (err) {
      if (
        err instanceof VocabularyError &&
        !["CONNECTION_ERROR", "STORAGE_BUSY", "STORAGE_UNAVAILABLE", "AUTH_REQUIRED"].includes(err.code)
      ) {
        pending.current = null;
        if (session) writeReviewDraft(session, answer, null, ownerKey);
      }
      setError((err as Error).message);
      setErrorCode(err instanceof VocabularyError ? err.code : "");
      setStopOpen(false);
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  async function submitAnswer(action = "answer", nextMode?: string) {
    if (!session?.challenge) return;
    const challenge = session.challenge;
    await runAction(async () => {
      const replay = action === "retry" ? pending.current : null;
      if (action === "retry" && !replay) return;
      const sent = action === "answer" ? answer : "";
      const kind = ["answer:" + challenge.challenge_id, action, nextMode, sent].join(":");
      let result: { session: Session; feedback: Feedback | null; clarification?: string };
      try {
        result = await vocabApi(
          `/sessions/${encodeURIComponent(session.session_id)}/answer`,
          replay?.payload ||
            makeRequest(kind, {
              challenge_id: challenge.challenge_id,
              answer: sent,
              action,
              ...(nextMode ? { mode: nextMode } : {}),
            }),
        );
      } catch (err) {
        if (!(err instanceof VocabularyError) || !["SESSION_ENDED", "STALE_CHALLENGE"].includes(err.code)) {
          throw err;
        }
        const latest = await vocabApi<Session>(`/sessions/${encodeURIComponent(session.session_id)}`);
        clearReviewDraft(session.session_id, ownerKey);
        pending.current = null;
        setSession(latest);
        setFeedback(null);
        setClarification("");
        setAnswer("");
        setNotice(
          "Buổi ôn vừa thay đổi ở một tab khác nên câu trả lời này không được tính. Đây là tiến độ mới nhất đã lưu.",
        );
        return;
      }
      pending.current = null;
      setSession(result.session);
      setFeedback(result.feedback);
      setClarification(result.clarification || "");
      const moved = result.session.cursor !== session.cursor;
      const switched = (replay?.payload.action || action) === "switch";
      if (moved || switched) {
        setAnswer("");
        clearReviewDraft(session.session_id, ownerKey);
      } else {
        writeReviewDraft(result.session, answer, null, ownerKey);
      }
      if (!result.feedback && result.session.status !== "active" && result.clarification) {
        setNotice(result.clarification);
      }
    });
  }

  async function stopSession() {
    if (!session) return;
    await runAction(async () => {
      const result = await vocabApi<Session>(`/sessions/${encodeURIComponent(session.session_id)}/end`, {});
      clearReviewDraft(session.session_id, ownerKey);
      pending.current = null;
      setSession(result);
      setAnswer("");
      setFeedback(null);
      setClarification("");
      setStopOpen(false);
    });
  }

  async function sendReport() {
    if (!report) return;
    await runAction(async () => {
      await vocabApi(
        "/reports",
        makeRequest(`report:${report.sense_id}:${reportNote}`, {
          ...report,
          note: reportNote,
        }),
      );
      pending.current = null;
      setReport(null);
      setReportNote("");
      setNotice("Đã ghi nhận vấn đề để nhóm rà soát. Lịch ôn của bạn không đổi.");
    });
  }

  async function startNextSession() {
    await runAction(async () => {
      const created = await vocabApi<Session>("/sessions", makeRequest("start", { limit: 5, mode: "auto" }));
      pending.current = null;
      setAnswer("");
      setFeedback(null);
      setClarification("");
      try {
        localStorage.setItem("uc06-session", created.session_id);
      } catch {
        /* URL đã chứa sessionId. */
      }
      navigate(
        `/vocabulary/review/${encodeURIComponent(created.session_id)}${
          studyActivity ? `?study_activity=${encodeURIComponent(studyActivity)}` : ""
        }`,
      );
    });
  }

  const hasPendingAnswer = Boolean(pending.current?.kind.startsWith("answer:"));

  return (
    <div className={styles.reviewPage}>
      {studyActivity && (session?.status !== "completed" || feedback) ? (
        <GlassSurface as="aside" tier="panel" radius="lg" padding="md" className={styles.studyContext}>
          <strong>Buổi ôn từ lộ trình của bạn</strong>
          <p>Kết quả đã lưu sẽ được đối chiếu với buổi học này. Dừng sớm vẫn giữ các lượt đã làm.</p>
          <div className={styles.contextLinks}>
            <Link to="/study">Trở lại lộ trình</Link>
            {session && session.status !== "active" && session.status !== "completed" ? (
              <Link to={`/study/learn/${encodeURIComponent(studyActivity)}`}>Xem kết quả buổi học</Link>
            ) : null}
          </div>
        </GlassSurface>
      ) : null}

      <Toast open={Boolean(notice)} tone="info" message={notice} onDismiss={() => setNotice("")} />

      {error && !report && session ? (
        <div className={styles.inlineAlert} role="alert">
          <p>{error}</p>
        </div>
      ) : null}

      {loading ? (
        <LoadingState label="Đang mở buổi ôn từ vựng…" />
      ) : !session ? (
        error ? (
          <ErrorState
            title={errorCode === "PENDING_ERASURE" ? "Tài khoản đang chờ xóa dữ liệu" : undefined}
            message={error}
            onRetry={errorCode === "PENDING_ERASURE" ? undefined : () => void loadSession()}
            secondaryAction={
              <Button variant="secondary" to={errorCode === "PENDING_ERASURE" ? "/account" : "/vocabulary"}>
                {errorCode === "PENDING_ERASURE" ? "Kiểm tra tài khoản" : "Về Ôn hôm nay"}
              </Button>
            }
          />
        ) : (
          <EmptyState
            title="Không tìm thấy buổi ôn này"
            description="Phiên ôn có thể đã hết hạn hoặc bị xóa."
            action={
              <Button variant="secondary" to="/vocabulary">
                Về Ôn hôm nay
              </Button>
            }
          />
        )
      ) : session.status === "active" || feedback ? (
        <VocabularyReview
          session={session}
          feedback={feedback}
          answer={answer}
          clarification={clarification}
          busy={busy}
          retry={hasPendingAnswer}
          input={inputRef}
          audioStatus={audio.status}
          accent={accent}
          onAnswer={(value) => {
            setAnswer(value);
            if (!error) pending.current = null;
            writeReviewDraft(session, value, pending.current, ownerKey);
          }}
          onSubmit={(action, nextMode) => void submitAnswer(action, nextMode)}
          onStop={() => setStopOpen(true)}
          onNext={() => setFeedback(null)}
          onSummary={() => void stopSession()}
          onReport={(item) => setReport({ sense_id: item.sense_id || "", event_id: item.event_id })}
          onSpeak={(word) => void audio.speak(word)}
          onAccent={setAccent}
        />
      ) : (
        <VocabularySummary
          session={session}
          busy={busy}
          studyActivityId={studyActivity}
          onHome={() => {
            exit();
            navigate("/vocabulary");
          }}
          onStart={() => void startNextSession()}
          onResume={() => void loadSession()}
          onDetail={(senseId) =>
            navigate(
              `/vocabulary?screen=detail&sense=${encodeURIComponent(senseId)}&session=${encodeURIComponent(session.session_id)}&from=summary`,
            )
          }
        />
      )}

      <ConfirmDialog
        open={stopOpen}
        tone="neutral"
        title="Dừng ở đây cũng được"
        consequence={
          <>
            {session?.cursor || 0} lượt đã lưu vẫn được giữ.{" "}
            {answer.trim()
              ? "Câu trả lời đang gõ chưa được gửi và sẽ không tính là sai."
              : "Các câu chưa làm giữ nguyên lịch."}
            {hasPendingAnswer ? " Hiện có yêu cầu chưa xác nhận: hãy quay lại thử gửi lại trước khi kết thúc." : ""}
          </>
        }
        cancelLabel="Tiếp tục học"
        confirmLabel="Kết thúc và xem tổng kết"
        busy={busy || hasPendingAnswer}
        onCancel={() => setStopOpen(false)}
        onConfirm={() => void stopSession()}
      />

      <Dialog
        open={Boolean(report)}
        onClose={() => {
          if (!busy) setReport(null);
        }}
        title="Báo vấn đề với nội dung này"
        description="Nội dung được lưu để nhóm rà soát, không đổi lịch ôn. Đừng ghi thông tin riêng tư."
        actions={
          <>
            <Button variant="ghost" disabled={busy} onClick={() => setReport(null)}>
              Hủy
            </Button>
            <Button variant="secondary" disabled={busy || !reportNote.trim()} onClick={() => void sendReport()}>
              Gửi báo vấn đề
            </Button>
          </>
        }
      >
        {error && report ? (
          <p className={styles.inlineAlert} role="alert">
            {error}
          </p>
        ) : null}
        <Field label="Mô tả vấn đề">
          <Textarea
            aria-label="Nội dung báo vấn đề"
            value={reportNote}
            onChange={(event) => setReportNote(event.target.value)}
            maxLength={2000}
            autoResize
          />
        </Field>
      </Dialog>
    </div>
  );
}
