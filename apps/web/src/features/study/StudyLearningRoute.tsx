import { ArrowLeft, ArrowRight, BookOpen, CalendarClock, CheckCircle2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useFocusMode } from "../../app/providers";
import { Mascot, useMascotPhase } from "../../brand";
import {
  Button,
  ClayButton,
  ConfirmDialog,
  DemoDataNotice,
  ErrorState,
  Field,
  GlassSurface,
  LoadingState,
  StatusBadge,
  Textarea,
  Toast,
} from "../../design-system";
import { isDemoDataEnabled, studyApi, StudyApiError, type LearningLesson } from "../../services/studyService";
import { STUDY_MASCOT_MAP } from "./mascotPhase";
import styles from "./StudyLearningRoute.module.css";

/**
 * Phòng thực hiện buổi học (`/study/learn/:activityId`, shell `focus`).
 * Tách rạch ròi giữa `GET /learning/:id` (xem trước / trạng thái hiện tại) và
 * `POST /learning/:id/launch` (chỉ chạy khi người học bấm nút bắt đầu / tiếp tục).
 */
export function StudyLearningRoute() {
  const { activityId = "" } = useParams<{ activityId: string }>();
  return <StudyLearningPage key={activityId} activityId={activityId} />;
}

function StudyLearningPage({ activityId }: { activityId: string }) {
  const navigate = useNavigate();
  const { enter, exit } = useFocusMode();

  const [lesson, setLesson] = useState<LearningLesson | null>(null);
  const [loading, setLoading] = useState(true);
  const [launching, setLaunching] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState("");
  const [error, setError] = useState("");
  const [errorCode, setErrorCode] = useState("");
  const [notice, setNotice] = useState("");
  const [essayDraft, setEssayDraft] = useState("");
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);

  const launchRequestId = useRef(crypto.randomUUID());
  const selfConfirmRequestId = useRef(crypto.randomUUID());
  const practiceSubmitKey = useRef<{ answer: string; id: string } | null>(null);
  const draftDirtyRef = useRef(false);

  const practiceActive = Boolean(lesson && lesson.format === "practice" && lesson.status === "active");
  draftDirtyRef.current = Boolean(practiceActive && lesson && essayDraft !== (lesson.draft || ""));

  const loadLesson = useCallback(async () => {
    if (!activityId) {
      setLesson(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    setErrorCode("");
    try {
      const loaded = await studyApi<LearningLesson>(`/learning/${encodeURIComponent(activityId)}`);
      setLesson(loaded);
      setEssayDraft(loaded.draft || "");
    } catch (err) {
      setError((err as Error).message);
      setErrorCode(err instanceof StudyApiError ? err.code : "");
    } finally {
      setLoading(false);
    }
  }, [activityId]);

  useEffect(() => {
    void loadLesson();
  }, [loadLesson]);

  useEffect(() => {
    enter({
      title: lesson?.title || "Buổi học",
      onExitRequest: () => {
        if (draftDirtyRef.current) {
          setConfirmExitOpen(true);
          return;
        }
        exit();
        navigate("/study");
      },
    });
  }, [enter, exit, lesson?.title, navigate]);

  useEffect(() => {
    if (!lesson?.pending && !["pending", "running"].includes(lesson?.analysis_status || "")) return undefined;
    const timer = window.setInterval(() => {
      void studyApi<LearningLesson>(`/learning/${encodeURIComponent(activityId)}`)
        .then((next) => setLesson(next))
        .catch((err) => setError((err as Error).message));
    }, 2500);
    return () => window.clearInterval(timer);
  }, [activityId, lesson?.analysis_status, lesson?.pending]);

  async function launchActivity() {
    if (!lesson || launching) return;
    setLaunching(true);
    setError("");
    setErrorCode("");
    try {
      const launched = await studyApi<LearningLesson>(`/learning/${encodeURIComponent(activityId)}/launch`, {
        revision: lesson.revision,
        request_id: launchRequestId.current,
      });
      setLesson(launched);
      setEssayDraft(launched.draft || "");
      if (launched.format === "vocabulary" && launched.vocabulary_session) {
        navigate(
          `/vocabulary/review/${encodeURIComponent(launched.vocabulary_session)}?study_activity=${encodeURIComponent(activityId)}`,
        );
        return;
      }
      if (launched.destination) {
        navigate(launched.destination);
        return;
      }
      if (launched.activity.link === "/speaking" || launched.format === "speaking") {
        navigate(`/speaking?mode=review&section=parts&study_activity=${encodeURIComponent(activityId)}`);
        return;
      }
      if (launched.format === "essay") {
        navigate(`/writing/focus/${encodeURIComponent(activityId)}?study_activity=${encodeURIComponent(activityId)}`);
      }
    } catch (err) {
      setError((err as Error).message);
      setErrorCode(err instanceof StudyApiError ? err.code : "");
    } finally {
      setLaunching(false);
    }
  }

  const flushDraft = useCallback(async () => {
    if (!lesson || lesson.status !== "active" || essayDraft === (lesson.draft || "")) return lesson;
    setSavingDraft("Đang lưu bản nháp…");
    try {
      const updated = await studyApi<LearningLesson>(`/learning/${encodeURIComponent(activityId)}/draft`, {
        version: lesson.version,
        answer: essayDraft,
      });
      setLesson(updated);
      setSavingDraft("Đã lưu bản nháp");
      return updated;
    } catch (err) {
      setSavingDraft("Chưa lưu bản nháp");
      throw err;
    }
  }, [activityId, essayDraft, lesson]);

  useEffect(() => {
    if (!practiceActive || !lesson || essayDraft === (lesson.draft || "") || submitting || launching) return undefined;
    const timer = window.setTimeout(() => {
      void flushDraft().catch((err) => setError((err as Error).message));
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [essayDraft, flushDraft, launching, lesson, practiceActive, submitting]);

  async function submitPractice(allowIncompleteFocus = false) {
    if (!lesson || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const latestLesson = (await flushDraft()) || lesson;
      const turnKey = `${allowIncompleteFocus ? 1 : 0}:${essayDraft}`;
      if (practiceSubmitKey.current?.answer !== turnKey) {
        practiceSubmitKey.current = { answer: turnKey, id: crypto.randomUUID() };
      }
      const result = await studyApi<LearningLesson>(`/learning/${encodeURIComponent(activityId)}/submit`, {
        version: latestLesson.version,
        answer: essayDraft,
        request_id: practiceSubmitKey.current.id,
        allow_incomplete_focus: allowIncompleteFocus,
      });
      setLesson(result);
      practiceSubmitKey.current = null;
      setNotice("Đã lưu kết quả bài luyện tập.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function checkPracticeFocus() {
    if (!lesson?.focus || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const updated = await studyApi<LearningLesson>(`/learning/${encodeURIComponent(activityId)}/check-focus`, {});
      setLesson(updated);
    } catch (err) {
      setError(`Chưa kiểm chứng được điểm đích: ${(err as Error).message}`);
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmOfflineDone() {
    if (!lesson || launching || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      await studyApi(`/activities/${encodeURIComponent(activityId)}`, {
        revision: lesson.revision,
        request_id: selfConfirmRequestId.current,
        status: "completed",
      });
      await loadLesson();
      setNotice("Đã ghi nhận tự xác nhận hoàn thành buổi học.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  const demoEnabled = isDemoDataEnabled();
  const celebrateMascot = useMascotPhase(STUDY_MASCOT_MAP, "celebrate", activityId);
  const isSpeakingLesson = Boolean(
    lesson &&
    lesson.activity.report_practice?.exercise !== "self_review" &&
    (lesson.format === "speaking" ||
      lesson.activity.link === "/speaking" ||
      lesson.activity.report_practice?.skill === "speaking"),
  );
  const next = lesson?.next_activity;
  const nextIsFuture = Boolean(next?.date && lesson?.today && next.date > lesson.today);
  const feedback = lesson?.format === "practice" ? lesson.feedback : lesson?.focus_feedback;
  const practiceFeedback = feedback ? (
    <div className={styles.feedbackBox} role="status">
      <h2>Phản hồi bài luyện</h2>
      <p>{feedback.summary}</p>
      {feedback.evidence ? <blockquote className={styles.quote}>{feedback.evidence}</blockquote> : null}
      {feedback.corrections?.length ? (
        <ul className={styles.stepsList}>
          {feedback.corrections.map((correction, index) => (
            <li key={index}>
              <del>{correction.original}</del> → <strong>{correction.suggestion}</strong>. {correction.reason}
            </li>
          ))}
        </ul>
      ) : null}
      {feedback.next_step ? (
        <p>
          <strong>Bước luyện tiếp theo.</strong> {feedback.next_step}
        </p>
      ) : null}
    </div>
  ) : null;

  return (
    <div className={styles.page}>
      <GlassSurface as="header" tier="solid" padding="lg" radius="xl" className={styles.headerCard}>
        <div>
          <Button variant="ghost" to="/study" iconStart={<ArrowLeft size={16} aria-hidden="true" />}>
            Về lộ trình
          </Button>
        </div>
        <span className={styles.kicker}>
          {lesson
            ? `${
                lesson.format === "vocabulary"
                  ? "TỪ VỰNG · ÔN CÁCH QUÃNG"
                  : isSpeakingLesson
                    ? "SPEAKING · BUỔI LUYỆN"
                    : lesson.format === "report_practice"
                      ? "BÁO CÁO TIẾN ĐỘ · BÀI LUYỆN"
                      : "WRITING · BUỔI HỌC"
              } · ${lesson.activity.minutes} phút dự kiến`
            : "Buổi học"}
        </span>
        <h1>{lesson?.title || "Buổi học theo lộ trình"}</h1>
        {lesson ? (
          <p>
            {lesson.planned
              ? "Đã mở đúng buổi trong kế hoạch."
              : "Luyện ngoài kế hoạch · kết quả được giữ riêng, không cộng ngược vào giờ kế hoạch."}
          </p>
        ) : null}
      </GlassSurface>

      {demoEnabled ? <DemoDataNotice scope="Lộ trình học" /> : null}
      <Toast open={Boolean(notice)} tone="info" message={notice} onDismiss={() => setNotice("")} />

      {loading ? (
        <LoadingState label="Đang chuẩn bị buổi học của bạn…" />
      ) : !lesson ? (
        <ErrorState
          title={errorCode === "PENDING_ERASURE" ? "Tài khoản đang chờ xóa dữ liệu" : undefined}
          message={error || "Không tải được thông tin buổi học."}
          onRetry={errorCode === "PENDING_ERASURE" ? undefined : () => void loadLesson()}
          secondaryAction={
            <Button variant="secondary" to={errorCode === "PENDING_ERASURE" ? "/account" : "/study"}>
              {errorCode === "PENDING_ERASURE" ? "Kiểm tra tài khoản" : "Về lộ trình"}
            </Button>
          }
        />
      ) : (
        <>
          {error ? (
            <div className={styles.errorBox} role="alert">
              <p>{error}</p>
            </div>
          ) : null}

          {!lesson.can_start && lesson.status !== "completed" && lesson.status !== "active" ? (
            <GlassSurface
              as="section"
              tier="panel"
              radius="xl"
              padding="lg"
              className={styles.blockedCard}
              role="status"
            >
              <CalendarClock size={22} aria-hidden="true" />
              <div className={styles.grow}>
                <p>{lesson.blocked_reason}</p>
                <div className={styles.actions}>
                  {lesson.can_reschedule ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      to={`/study?reschedule_activity=${encodeURIComponent(activityId)}`}
                    >
                      Đề xuất đổi lịch buổi này
                    </Button>
                  ) : null}
                  <Button variant="ghost" size="sm" to="/study">
                    Về lịch học
                  </Button>
                  {lesson.format === "practice" || lesson.format === "essay" ? (
                    <Button variant="secondary" to="/study?section=suggestions">
                      Chọn bài Writing để luyện ngay
                    </Button>
                  ) : null}
                </div>
              </div>
            </GlassSurface>
          ) : null}

          {lesson.source ? (
            <GlassSurface as="section" tier="panel" radius="xl" padding="lg" className={styles.sectionCard}>
              <h2>
                <BookOpen size={18} aria-hidden="true" /> Từ bài của bạn
              </h2>
              <blockquote className={styles.quote}>{lesson.source.quote}</blockquote>
              {lesson.source.corrections.map((c, i) => (
                <p key={i}>
                  <strong>Gợi ý đã chấm:</strong> {c.suggestion} {c.reason}
                </p>
              ))}
            </GlassSurface>
          ) : null}

          {lesson.activity.report_practice ? (
            <GlassSurface as="section" tier="solid" radius="xl" padding="lg" className={styles.sectionCard}>
              <h2>Minh chứng từ báo cáo</h2>
              <Button
                variant="secondary"
                to={
                  "/reports?" +
                  new URLSearchParams({
                    submission: lesson.activity.report_practice.submission_id,
                    revision: String(lesson.activity.report_practice.publication_revision),
                  })
                }
              >
                Xem lần chấm nguồn
              </Button>
            </GlassSurface>
          ) : null}

          <GlassSurface as="section" tier="panel" radius="xl" padding="lg" className={styles.sectionCard}>
            <h2>Việc cần làm</h2>
            <ol className={styles.stepsList}>
              {lesson.steps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </GlassSurface>

          {lesson.status === "completed" ? (
            <GlassSurface
              as="section"
              tier="card"
              radius="xl"
              padding="lg"
              className={styles.completeCard}
              role="status"
            >
              <div className={styles.completeRow}>
                <Mascot state={celebrateMascot} size={56} decorative />
                <div className={styles.grow}>
                  <StatusBadge tone="success">
                    <CheckCircle2 size={15} aria-hidden="true" />
                    {lesson.completion_source === "learner_confirmed"
                      ? "Đã tự xác nhận hoàn thành"
                      : "Đã ghi nhận hoàn thành"}
                  </StatusBadge>
                  <h2>
                    {lesson.completion_source === "learner_confirmed"
                      ? "Đã tự xác nhận hoàn thành"
                      : "Đã ghi nhận hoàn thành"}
                  </h2>
                  <p>
                    {lesson.completion_source === "learner_confirmed"
                      ? "Trạng thái do bạn tự xác nhận."
                      : lesson.completion_source === "uc03_verified"
                        ? "Đã đối chiếu và ghi nhận tự động từ lượt luyện Speaking."
                        : "Kết quả được nối về lộ trình tự động."}{" "}
                    Hoàn thành chưa đồng nghĩa tăng band hoặc đã khắc phục điểm yếu.
                  </p>
                </div>
              </div>
              {practiceFeedback}
              {lesson.format === "practice" && lesson.draft && lesson.feedback ? (
                <details>
                  <summary>Xem lại bài đã nộp</summary>
                  <p className={styles.submittedDraft}>{lesson.draft}</p>
                </details>
              ) : null}
              {next && !lesson.plan_needs_review ? <p>Buổi tiếp theo · {next.title}</p> : null}
              <div className={styles.actions}>
                <ClayButton
                  to={
                    lesson.plan_needs_review
                      ? "/study?review_proposal=1"
                      : next
                        ? `/study/learn/${encodeURIComponent(next.id)}`
                        : "/study"
                  }
                  iconEnd={<ArrowRight size={17} />}
                >
                  {lesson.plan_needs_review
                    ? "Xem kế hoạch cập nhật"
                    : next
                      ? nextIsFuture
                        ? "Xem trước buổi tiếp theo"
                        : "Mở buổi học tiếp theo"
                      : "Về lộ trình"}
                </ClayButton>
                {nextIsFuture || !next ? (
                  <Button variant="secondary" to="/study?section=suggestions">
                    Chọn bài Writing để luyện ngay
                  </Button>
                ) : null}
                {lesson.format === "essay" && lesson.focus && !lesson.focus_feedback ? (
                  <Button variant="secondary" disabled={submitting} onClick={() => void checkPracticeFocus()}>
                    Kiểm tra điểm đích
                  </Button>
                ) : null}
                {lesson.format === "vocabulary" && lesson.vocabulary_session ? (
                  <Button
                    variant="secondary"
                    to={`/vocabulary/review/${encodeURIComponent(lesson.vocabulary_session)}?study_activity=${encodeURIComponent(activityId)}`}
                  >
                    Xem lại chi tiết lượt ôn từ vựng
                  </Button>
                ) : null}
                {isSpeakingLesson ? (
                  <Button variant="secondary" to="/speaking?mode=review&section=parts">
                    Luyện thêm Speaking
                  </Button>
                ) : null}
              </div>
            </GlassSurface>
          ) : null}

          {lesson.status !== "completed" &&
          (lesson.can_start ||
            lesson.status === "active" ||
            (lesson.format === "report_practice" && !isSpeakingLesson)) ? (
            <GlassSurface as="section" tier="card" radius="xl" padding="lg" className={styles.practiceCard}>
              {isSpeakingLesson ? (
                <>
                  <h2>Luyện Speaking theo câu / chủ đề</h2>
                  <p>
                    {lesson.activity.instructions ||
                      "Mở chế độ Ôn luyện từng Part trong Speaking để luyện theo câu hoặc chủ đề, không bắt buộc thi đủ 3 part."}
                  </p>
                  <p>
                    Chỉ khi bạn hoàn thành và chấm xong một lượt nói trong Speaking, hệ thống mới tự ghi nhận hoàn thành
                    buổi học (chỉ mở trang không tính hoàn thành).
                  </p>
                  <div className={styles.actions}>
                    <ClayButton
                      disabled={launching}
                      loading={launching}
                      iconEnd={<ArrowRight size={17} />}
                      onClick={() => void launchActivity()}
                    >
                      {lesson.status === "active" ? "Tiếp tục luyện Speaking" : "Bắt đầu luyện Speaking"}
                    </ClayButton>
                  </div>
                </>
              ) : lesson.format === "report_practice" ? (
                <>
                  <h2>Bài luyện từ báo cáo tiến độ</h2>
                  <p>
                    {lesson.activity.instructions ||
                      lesson.activity.done_when ||
                      "Thực hiện bài luyện theo tiêu chí đã công bố rồi tự xác nhận hoàn thành."}
                  </p>
                  <div className={styles.actions}>
                    <ClayButton
                      disabled={submitting || !lesson.can_start}
                      loading={submitting}
                      iconEnd={<CheckCircle2 size={17} />}
                      onClick={() => void confirmOfflineDone()}
                    >
                      Đánh dấu đã hoàn thành
                    </ClayButton>
                    {!lesson.activity.report_practice?.exercise ? (
                      <Button variant="secondary" to={lesson.activity.link || "/writing"}>
                        {lesson.activity.link === "/speaking" ? "Mở phòng Speaking" : "Mở phòng Writing"}
                      </Button>
                    ) : null}
                  </div>
                </>
              ) : lesson.format === "practice" && lesson.status === "active" ? (
                <>
                  <h2>Bài luyện tập của bạn</h2>
                  {lesson.focus ? <p>Trọng tâm: {lesson.focus.description}</p> : null}
                  <Field
                    label="Bài luyện của bạn"
                    hint={savingDraft || (lesson.min_words ? `Tối thiểu ${lesson.min_words} từ gợi ý.` : undefined)}
                  >
                    <Textarea
                      aria-label="Bài luyện của bạn"
                      value={essayDraft}
                      disabled={submitting}
                      autoResize
                      onChange={(event) => setEssayDraft(event.target.value)}
                    />
                  </Field>
                  {practiceFeedback}
                  <div className={styles.actions}>
                    <ClayButton
                      disabled={submitting || !essayDraft.trim()}
                      loading={submitting}
                      onClick={() => void submitPractice(false)}
                    >
                      {submitting ? "Đang chấm bài…" : "Nộp bài luyện"}
                    </ClayButton>
                    {lesson.activity.report_practice &&
                    (lesson.practice_attempts ?? 0) >= 2 &&
                    feedback?.focus_outcome !== "correct" ? (
                      <Button
                        variant="secondary"
                        disabled={submitting || !essayDraft.trim()}
                        onClick={() => void submitPractice(true)}
                      >
                        Ghi nhận bài luyện có hỗ trợ
                      </Button>
                    ) : null}
                    <Button variant="ghost" to="/study?section=suggestions">
                      Chọn một đề Writing đầy đủ
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <h2>Sẵn sàng bắt đầu buổi học?</h2>
                  <p>
                    {lesson.format === "vocabulary"
                      ? "Phiên ôn từ vựng SRS được mở riêng theo đúng nhóm thẻ của buổi này."
                      : lesson.format === "essay"
                        ? "Mở phòng Writing tập trung và giữ liên kết về lộ trình sau khi chấm xong."
                        : "Mở bài luyện tập viết ngắn để nhận phản hồi ngay trên lộ trình."}
                  </p>
                  <div className={styles.actions}>
                    <ClayButton
                      disabled={launching}
                      loading={launching}
                      iconEnd={<ArrowRight size={17} />}
                      onClick={() => void launchActivity()}
                    >
                      {lesson.status === "active" ? "Tiếp tục buổi học" : "Bắt đầu buổi học"}
                    </ClayButton>
                    {lesson.format === "practice" ? (
                      <Button variant="secondary" to="/study?section=suggestions">
                        Chọn một đề Writing đầy đủ
                      </Button>
                    ) : null}
                    {lesson.can_start ? (
                      <Button
                        variant="ghost"
                        disabled={submitting || launching}
                        onClick={() => void confirmOfflineDone()}
                      >
                        Tôi đã học ngoài ứng dụng
                      </Button>
                    ) : null}
                  </div>
                </>
              )}
            </GlassSurface>
          ) : null}

          {lesson.status === "completed" && ["pending", "running"].includes(lesson.analysis_status || "") ? (
            <p className={styles.statusNote} role="status">
              Đang cập nhật hồ sơ từ bài vừa học… Kết quả hoàn thành đã được lưu.
            </p>
          ) : null}

          {lesson.analysis_status === "failed" ? (
            <p className={styles.statusNote} role="status">
              {lesson.analysis_error} Bạn vẫn giữ kết quả đã hoàn thành.
            </p>
          ) : null}
        </>
      )}

      <footer className={styles.footer}>
        Phản hồi luyện tập có thể sai; không phải điểm thi IELTS chính thức. Kế hoạch mới vẫn cần bạn xem và áp dụng.
      </footer>

      <ConfirmDialog
        open={confirmExitOpen}
        tone="neutral"
        title="Rời buổi học khi chưa lưu bản nháp?"
        consequence="Phần đang sửa gần nhất chưa đồng bộ sẽ không giữ lại nếu bạn thoát ngay."
        cancelLabel="Ở lại tiếp tục"
        confirmLabel="Rời về lộ trình"
        onCancel={() => setConfirmExitOpen(false)}
        onConfirm={() => {
          setConfirmExitOpen(false);
          exit();
          navigate("/study");
        }}
      />
    </div>
  );
}
