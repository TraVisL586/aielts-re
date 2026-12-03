import { useMotion } from "../design-system";
import { cx } from "../design-system/internal/cx";
import { AceFigure } from "./AceFigure";
import styles from "./Mascot.module.css";

export type MascotState =
  "static" | "idle" | "thinking" | "searching" | "listening" | "speaking" | "celebrate" | "encourage" | "error";

export const MASCOT_STATE_LABEL: Record<MascotState, string> = {
  static: "ACE đang chờ",
  idle: "ACE đang chào bạn",
  thinking: "ACE đang suy nghĩ",
  searching: "ACE đang tìm kiếm",
  listening: "ACE đang lắng nghe",
  speaking: "ACE đang nói",
  celebrate: "ACE đang chúc mừng",
  encourage: "ACE đang động viên",
  error: "ACE gặp sự cố",
};

export type AceGaze = "center" | "look-top" | "look-mid" | "cover";

export interface MascotProps {
  state?: MascotState;
  /** ace: SVG 2D · examiner: ảnh giám khảo dùng trong Speaking. */
  variant?: "ace" | "examiner";
  /** Hướng nhìn hoặc che mắt của ACE 2D (chỉ áp dụng cho variant="ace", ví dụ ở /login). */
  gaze?: AceGaze;
  /** Cạnh dài, px. Gợi ý: 56–88 đồng hành · 120 trạng thái rỗng · 160 login · 190 examiner. */
  size?: number;
  /** true khi đã có chữ bên cạnh mô tả cùng nội dung → aria-hidden. */
  decorative?: boolean;
  className?: string;
}

const SRC = {
  examiner: "/assets/branding/aielts-examiner.webp",
} as const;

/**
 * Mascot ACE 2D/examiner.
 * - ace: SVG inline (AceFigure), mỗi state cử động bộ phận riêng: chớp mắt, ăng-ten, tai, visor, nhún người.
 * - examiner: ảnh, chuyển động cả khối.
 * Giảm chuyển động → luôn hiển thị như `static`. Bảng state ↔ chuyển động: docs/design-system/ace-mascot.md.
 */
export function Mascot({
  state = "static",
  variant = "ace",
  gaze,
  size = 88,
  decorative = false,
  className,
}: MascotProps) {
  const { reduced } = useMotion();
  const shown: MascotState = reduced ? "static" : state;
  const shownGaze = variant === "ace" && gaze && gaze !== "center" ? gaze : undefined;
  return (
    <span
      className={cx(styles.mascot, className)}
      data-state={shown}
      data-variant={variant}
      data-gaze={shownGaze}
      style={{ inlineSize: size, blockSize: size }}
      {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": MASCOT_STATE_LABEL[state] })}
    >
      {variant === "ace" ? <AceFigure /> : <img src={SRC.examiner} alt="" draggable={false} className={styles.image} />}
    </span>
  );
}
