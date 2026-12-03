import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useFocusMode } from "../../../app/providers";
import { Button, ClayButton, ErrorState, GlassSurface, LoadingState } from "../../../design-system";
import { studyApi, StudyApiError, type LearningLesson } from "../../../services/studyService";
import { writingRooms, type WritingRoom as Room } from "../writingRooms";
import { WritingRoom } from "./WritingRoom";
import styles from "./WritingRoom.module.css";

function resolveLessonRoom(lesson: LearningLesson): Room {
  const matched = lesson.activity.resource_id
    ? writingRooms.find((candidate) => candidate.id === lesson.activity.resource_id)
    : undefined;
  return {
    id: matched?.id || lesson.activity.resource_id || lesson.activity.id,
    title: lesson.title || matched?.title || "Bài viết theo lộ trình",
    taskType: "Task 2",
    topic: matched?.topic || "Bài viết Task 2 theo lộ trình học",
    source: matched?.source || "Do AI tạo đề",
    promptText: lesson.activity.prompt || matched?.promptText || "",
    attribution: matched?.attribution,
  };
}

/** Route /writing/focus/:activityId (focus): tải buổi viết Task 2 từ UC05 và gắn submission với study_activity_id. */
export function WritingFocusRoute() {
  const { activityId = "" } = useParams();
  const navigate = useNavigate();
  const { enter, exit } = useFocusMode();
  const [lesson, setLesson] = useState<LearningLesson | null>(null);
  const [loading, setLoading] = useState(true);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState("");
  const [errorCode, setErrorCode] = useState("");
  const launchRequestId = useRef(`focus-launch-${activityId}-${crypto.randomUUID().slice(0, 8)}`);
  const lessonPath = activityId ? `/study/learn/${encodeURIComponent(activityId)}` : "/study";

  const loadLesson = useCallback(async () => {
    if (!activityId) {
      setLesson(null);
      setError("Thiếu mã buổi học để mở phòng viết.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    setErrorCode("");
    try {
      const loaded = await studyApi<LearningLesson>(`/learning/${encodeURIComponent(activityId)}`);
      setLesson(loaded);
    } catch (err) {
      setLesson(null);
      setError((err as Error).message);
      setErrorCode(err instanceof StudyApiError ? err.code : "");
    } finally {
      setLoading(false);
    }
  }, [activityId]);

  useEffect(() => {
    void loadLesson();
  }, [loadLesson]);

  const activeEssay = Boolean(lesson && lesson.format === "essay" && lesson.status === "active");

  useEffect(() => () => exit(), [exit]);

  useEffect(() => {
    if (activeEssay) return;
    enter({
      title: lesson?.title ? `Task 2 · ${lesson.title}` : "Bài viết theo lộ trình",
      onExitRequest: () => {
        exit();
        navigate(lessonPath);
      },
    });
  }, [activeEssay, enter, exit, lesson?.title, lessonPath, navigate]);

  async function launchLesson() {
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
    } catch (err) {
      setError((err as Error).message);
      setErrorCode(err instanceof StudyApiError ? err.code : "");
    } finally {
      setLaunching(false);
    }
  }

  const isErasurePending = errorCode === "LEARNING_ERASURE_PENDING" || errorCode === "PENDING_ERASURE";

  if (loading) {
    return <LoadingState label="Đang tải bài viết theo lộ trình…" />;
  }

  if (!lesson) {
    return (
      <ErrorState
        title={isErasurePending ? "Tài khoản đang chờ xóa dữ liệu" : undefined}
        message={error || "Không tải được bài viết từ lộ trình."}
        onRetry={isErasurePending ? undefined : () => void loadLesson()}
        secondaryAction={
          <Button variant="secondary" to={isErasurePending ? "/account" : lessonPath}>
            {isErasurePending ? "Kiểm tra tài khoản" : "Về lộ trình"}
          </Button>
        }
      />
    );
  }

  if (lesson.format !== "essay") {
    return (
      <ErrorState
        title="Buổi học không phải bài viết Task 2"
        message="Hoạt động này thuộc dạng luyện tập khác. Quay lại màn buổi học để tiếp tục đúng định dạng."
        secondaryAction={<Button to={lessonPath}>Về buổi học</Button>}
      />
    );
  }

  if (lesson.status === "completed") {
    return (
      <GlassSurface as="section" tier="panel" padding="lg" radius="xl" className={styles.notFound} role="status">
        <h1 className={styles.title}>{lesson.title}</h1>
        <p>Buổi viết theo lộ trình này đã hoàn thành và ghi nhận kết quả.</p>
        <Button to={lessonPath}>Xem kết quả ở buổi học</Button>
      </GlassSurface>
    );
  }

  if (lesson.status !== "active") {
    if (!lesson.can_start) {
      return (
        <ErrorState
          title="Chưa thể bắt đầu buổi viết"
          message={lesson.blocked_reason || "Buổi học này chưa sẵn sàng để mở."}
          secondaryAction={<Button to={lessonPath}>Về buổi học</Button>}
        />
      );
    }
    return (
      <GlassSurface as="section" tier="solid" padding="lg" radius="xl" className={styles.notFound}>
        <div className={styles.meta}>
          <span className={styles.kicker}>Writing · Lộ trình học</span>
        </div>
        <h1 className={styles.title}>{lesson.title}</h1>
        {lesson.steps.length ? (
          <ul>
            {lesson.steps.map((step, index) => (
              <li key={index}>{step}</li>
            ))}
          </ul>
        ) : null}
        {error ? <p role="alert">{error}</p> : null}
        <div className={styles.dockActions}>
          <ClayButton disabled={launching} onClick={() => void launchLesson()}>
            {launching ? "Đang mở phòng viết…" : "Bắt đầu viết"}
          </ClayButton>
          <Button variant="secondary" to={lessonPath}>
            Về buổi học
          </Button>
        </div>
      </GlassSurface>
    );
  }

  const resolvedRoom = resolveLessonRoom(lesson);
  return <WritingRoom key={activityId} room={resolvedRoom} studyActivityId={activityId} initialStudyLesson={lesson} />;
}
