import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, ClayButton, ErrorState, GlassSurface, StatusBadge } from "../../design-system";
import { studyApi, type LearningLesson } from "../../services/studyService";
import styles from "./StudyVocabCompletion.module.css";

export interface StudyVocabCompletionProps {
  activityId: string;
  sessionId: string;
}

export function StudyVocabCompletion({ activityId, sessionId }: StudyVocabCompletionProps) {
  const [status, setStatus] = useState("Đang nối kết quả ôn về lộ trình…");
  const [error, setError] = useState<string | null>(null);
  const [lesson, setLesson] = useState<LearningLesson | null>(null);

  async function sync() {
    setError(null);
    setStatus("Đang nối kết quả ôn về lộ trình…");
    try {
      const loaded = await studyApi<LearningLesson>("/learning/" + encodeURIComponent(activityId));
      setLesson(loaded);
      setStatus(
        loaded.vocabulary_session === sessionId && loaded.status === "completed"
          ? "Đã tự ghi nhận hoàn thành từ buổi ôn. Chưa kết luận điểm yếu đã được khắc phục."
          : "Buổi ôn đã lưu trong sổ tay; chưa đủ kết quả hoặc chưa gắn với buổi học này.",
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }

  useEffect(() => {
    void sync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activityId, sessionId]);

  if (error) {
    return (
      <ErrorState
        title="Chưa nối lại được kết quả với lộ trình"
        message={error}
        onRetry={() => void sync()}
        retryLabel="Nối lại kết quả"
        secondaryAction={
          <Button variant="ghost" to="/study">
            Trở lại lộ trình
          </Button>
        }
      />
    );
  }

  const completedInPlan = lesson?.vocabulary_session === sessionId && lesson.status === "completed";
  const nextHref = lesson?.plan_needs_review
    ? "/study?review_proposal=1"
    : lesson?.next_activity
      ? lesson.next_activity.due_today
        ? "/study/learn/" + encodeURIComponent(lesson.next_activity.id)
        : "/study?open_activity=" + encodeURIComponent(lesson.next_activity.id)
      : null;

  return (
    <GlassSurface
      as="section"
      tier="panel"
      padding="md"
      radius="xl"
      aria-label="Kết nối kế hoạch học"
      className={styles.card}
    >
      <div>
        <StatusBadge tone={completedInPlan ? "success" : "info"}>
          {completedInPlan ? "Đã khớp kế hoạch học" : "Đang đối chiếu kế hoạch"}
        </StatusBadge>
      </div>
      <p role="status" className={styles.status}>
        {status}
      </p>
      {completedInPlan && !lesson.plan_needs_review && lesson.next_activity ? (
        <p className={styles.status}>Buổi tiếp theo · {lesson.next_activity.title}</p>
      ) : null}
      <div className={styles.actions}>
        {completedInPlan && lesson?.plan_needs_review ? (
          <ClayButton to="/study?review_proposal=1" iconEnd={<ArrowRight size={16} aria-hidden="true" />}>
            Xem kế hoạch cập nhật
          </ClayButton>
        ) : completedInPlan && lesson?.next_activity && nextHref ? (
          <ClayButton to={nextHref} iconEnd={<ArrowRight size={16} aria-hidden="true" />}>
            Qua bài tiếp theo
          </ClayButton>
        ) : null}
        <Button variant="secondary" to={"/study/learn/" + encodeURIComponent(activityId)}>
          Xem kết quả buổi học
        </Button>
        <Button variant="ghost" to="/study">
          Trở lại lộ trình
        </Button>
      </div>
    </GlassSurface>
  );
}
