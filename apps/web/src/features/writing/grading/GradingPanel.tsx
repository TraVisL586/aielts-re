import { AgentProgress, Button, ClayButton, GlassSurface } from "../../../design-system";
import { Mascot, useMascotPhase, type MascotState } from "../../../brand";
import type { WritingRunProgress } from "../useWritingRun";
import { stepsFromEvents } from "./gradingFacts";
import type { GradingState } from "./useWritingGrading";
import styles from "./Grading.module.css";

/** Chỉ sự kiện thật: đang chờ agent chấm → thinking; lỗi hệ thống → error (luôn có chữ đi kèm bên cạnh). */
const GRADING_MASCOT_MAP: Partial<Record<"working" | "error", MascotState>> = { working: "thinking", error: "error" };

export interface GradingPanelProps {
  state: GradingState;
  progress: WritingRunProgress;
  onStop: () => void;
  onResubmit: () => void;
  onEdit: () => void;
  /** Khách hết lượt: phòng viết giữ tạm bài rồi chuyển tới /login (register=true mở form đăng ký). */
  onLogin?: (register: boolean) => void;
}

function statusLine(progress: WritingRunProgress): string {
  if (progress.queueFull)
    return "Hàng chờ chấm đang đông. Bài của bạn vẫn được giữ và sẽ tự gửi lại khi có chỗ, bạn không cần bấm lại.";
  if (progress.reconnecting) return "Mất kết nối. Đang thử lại với cùng lượt chấm, không nộp lại bài.";
  if (progress.phase === "submitting") return "Đang gửi bài…";
  if (progress.phase === "queued") return "Bài đã được nhận, đang chờ tới lượt chấm.";
  if (progress.phase === "fetching_result") return "Đã chấm xong, đang tải kết quả.";
  return "Agent đang chấm bài của bạn.";
}

/** Đang chấm: bước thật từ server. Lỗi: giữ bài, người học tự chọn gửi lại hoặc sửa bài. */
export function GradingPanel({ state, progress, onStop, onResubmit, onEdit, onLogin }: GradingPanelProps) {
  const mascot = useMascotPhase(GRADING_MASCOT_MAP, state.phase === "error" ? "error" : "working");
  if (state.phase === "error" && state.trialExhausted) {
    return (
      <GlassSurface as="section" tier="solid" padding="lg" radius="lg" className={styles.panel} role="alert">
        <h2 className={styles.heading}>Đã hết lượt chấm dùng thử</h2>
        <p>{state.error}</p>
        <p className={styles.muted}>
          Bài viết của bạn được giữ tạm trên trình duyệt này và hiện lại khi bạn quay về phòng sau khi đăng nhập.
        </p>
        <div className={styles.actions}>
          <ClayButton tone="coral" onClick={() => onLogin?.(true)}>
            Đăng ký miễn phí
          </ClayButton>
          <Button variant="secondary" onClick={() => onLogin?.(false)}>
            Đăng nhập
          </Button>
          <Button variant="ghost" onClick={onEdit}>
            Quay lại bài viết
          </Button>
        </div>
      </GlassSurface>
    );
  }
  if (state.phase === "error") {
    return (
      <GlassSurface as="section" tier="solid" padding="lg" radius="lg" className={styles.panel} role="alert">
        <div className={styles.withMascot}>
          <Mascot state={mascot} size={72} decorative />
          <h2 className={styles.heading}>Chưa chấm được bài</h2>
        </div>
        <p>{state.error}</p>
        <p className={styles.muted}>Bài viết của bạn vẫn được giữ nguyên. Hệ thống không tự nộp lại.</p>
        <div className={styles.actions}>
          <ClayButton onClick={onResubmit}>Gửi chấm lại</ClayButton>
          <Button variant="secondary" onClick={onEdit}>
            Sửa bài
          </Button>
        </div>
      </GlassSurface>
    );
  }
  return (
    <GlassSurface as="section" tier="solid" padding="lg" radius="lg" className={styles.panel}>
      <div className={styles.withMascot}>
        <Mascot state={mascot} size={72} decorative />
        <p className={styles.muted}>ACE đang theo dõi từng bước chấm cùng bạn.</p>
      </div>
      <AgentProgress
        title="Đang chấm bài"
        status={statusLine(progress)}
        steps={stepsFromEvents(progress.events, progress.phase === "fetching_result" || progress.phase === "succeeded")}
        budget={progress.snapshot?.step_budget}
        estimatedWait="Hệ thống đang đối chiếu dẫn chứng, thường mất khoảng 20–45 giây."
        actions={
          <Button variant="ghost" onClick={onStop}>
            Dừng theo dõi
          </Button>
        }
      />
    </GlassSurface>
  );
}
