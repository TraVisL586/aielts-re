import { AgentProgress, Button, GlassSurface, PendingReviewNotice } from "../../design-system";
import { Mascot, useMascotPhase, type MascotState } from "../../brand";
import type { PublishedPanel } from "../../types/panel";
import type { WritingAssessment } from "../../types/writing";
import { EXAMINER_STEPS, isReusedSource, MODERATOR_STEPS, PANEL_STATUS_TEXT, roleSteps } from "./panelProgress";
import type { RunAttempt, usePanelRun } from "./usePanelRun";
import { PanelReportLink } from "./PanelReviewActions";
import styles from "./Panel.module.css";

type Controller = ReturnType<typeof usePanelRun>;

/** Chỉ sự kiện thật của lượt chấm: đang chạy → thinking; lỗi → error; đã dừng theo dõi → đứng yên. */
const ATTEMPT_MASCOT_MAP: Partial<Record<"working" | "error" | "paused", MascotState>> = {
  working: "thinking",
  error: "error",
  paused: "static",
};

export interface PanelAttemptProps {
  attempt: RunAttempt<WritingAssessment | PublishedPanel>;
  kind: "single" | "panel";
  controller: Pick<Controller, "stop" | "retry" | "refresh">;
  connected: boolean;
}

function statusLine(attempt: PanelAttemptProps["attempt"]): string {
  if (attempt.phase === "submitting") return "Đang gửi bài…";
  if (attempt.phase === "queued")
    return "Hàng chờ chấm đang đông. Bài của bạn vẫn được giữ và sẽ tự gửi lại khi có chỗ, bạn không cần bấm lại.";
  if (attempt.phase === "reconnecting") return "Mất kết nối. Đang nối lại cùng lượt chấm, không nộp lại bài.";
  if (attempt.phase === "paused") return "Đã dừng theo dõi. Lượt chấm trên máy chủ vẫn tiếp tục.";
  return (attempt.view && PANEL_STATUS_TEXT[attempt.view.processing_status]) ?? "Đang chấm bài.";
}

/** Tiến trình một lượt chấm UC07 (chấm đơn A hoặc hội đồng A/B/moderator) với bước thật từ server. */
export function PanelAttempt({ attempt, kind, controller, connected }: PanelAttemptProps) {
  const busy = ["submitting", "queued", "observing", "reconnecting"].includes(attempt.phase);
  const error = attempt.error;
  const mascot = useMascotPhase(
    ATTEMPT_MASCOT_MAP,
    error ? "error" : attempt.phase === "paused" ? "paused" : "working",
  );
  const canRetry =
    attempt.phase === "paused" ||
    (attempt.phase === "error" &&
      error !== null &&
      (error.status >= 500 ||
        error.status === 429 ||
        ["CONNECTION_ERROR", "HOST_NOT_CONNECTED", "NETWORK_ERROR"].includes(error.code)));
  const canResumeAfterAuth = connected && attempt.runId && error && (error.status === 401 || error.status === 403);
  const events = attempt.events;
  const reused = isReusedSource(events);
  const moderatorCalled =
    kind === "panel" && Boolean(attempt.view?.moderator_called || events.some((event) => event.role === "moderator"));

  if (attempt.phase === "waiting") {
    return (
      <GlassSurface as="section" tier="solid" padding="lg" radius="lg" className={styles.attempt}>
        <h2 className={styles.heading}>Lượt hội đồng</h2>
        <PendingReviewNotice />
        <p className={styles.muted}>Đã lưu lượt chấm để chờ duyệt. Điểm chỉ hiện sau khi giáo viên duyệt.</p>
        {attempt.runId && <PanelReportLink runId={attempt.runId} />}
        {connected ? (
          <Button variant="secondary" onClick={() => void controller.refresh(kind)}>
            Kiểm tra trạng thái hội đồng
          </Button>
        ) : null}
      </GlassSurface>
    );
  }

  return (
    <GlassSurface
      as="section"
      tier="solid"
      padding="lg"
      radius="lg"
      className={styles.attempt}
      aria-label={kind === "single" ? "Lượt chấm đơn" : "Lượt hội đồng"}
    >
      <div className={styles.withMascot}>
        <Mascot state={mascot} size={72} decorative />
        <h2 className={styles.heading}>{kind === "single" ? "Giám khảo A đang chấm" : "Hội đồng đang chấm"}</h2>
      </div>
      <p className={styles.muted} role="status">
        {statusLine(attempt)}
      </p>
      <div className={kind === "panel" ? styles.examiners : undefined}>
        <AgentProgress
          title="Giám khảo A"
          estimatedWait={
            kind === "panel"
              ? "Hội đồng hai giám khảo thường mất khoảng 30–60 giây."
              : "Giám khảo đang chấm và kiểm chứng, thường mất 20–45 giây."
          }
          steps={roleSteps(
            events.filter((event) => event.role === "A"),
            EXAMINER_STEPS,
            { reused },
          )}
        />
        {kind === "panel" ? (
          <AgentProgress
            title="Giám khảo B"
            estimatedWait="Giám khảo B đang chấm độc lập song song."
            steps={roleSteps(
              events.filter((event) => event.role === "B"),
              EXAMINER_STEPS,
            )}
          />
        ) : null}
      </div>
      {kind === "panel" ? (
        moderatorCalled ? (
          <AgentProgress
            title="Moderator phân xử"
            steps={roleSteps(
              events.filter((event) => event.role === "moderator" || event.role === "panel"),
              MODERATOR_STEPS,
            )}
          />
        ) : (
          <p className={styles.muted}>Moderator chỉ tham gia khi điểm của hai giám khảo lệch nhau.</p>
        )
      ) : null}
      {error ? (
        <p className={styles.error} role="alert">
          {attempt.phase === "expired" ? "Lượt chấm hoặc bản chấm đơn đã hết hạn. " : ""}
          {error.message} Bài viết của bạn vẫn được giữ; hệ thống không tự nộp lại. (Mã hỗ trợ: {error.code})
        </p>
      ) : null}
      <div className={styles.controls}>
        {busy ? (
          <Button variant="ghost" onClick={controller.stop}>
            Dừng theo dõi
          </Button>
        ) : null}
        {canResumeAfterAuth ? (
          <Button variant="secondary" onClick={() => void controller.refresh(kind)}>
            Kết nối lại lượt chấm
          </Button>
        ) : connected && canRetry ? (
          <Button variant="secondary" onClick={() => void controller.retry(kind)}>
            {attempt.runId ? "Kết nối lại lượt chấm" : "Thử lại yêu cầu đã gửi"}
          </Button>
        ) : null}
      </div>
    </GlassSurface>
  );
}
