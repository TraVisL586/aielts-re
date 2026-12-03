import type { ReactNode } from "react";
import { Mascot, useMascotPhase, type MascotState } from "../../brand";
import styles from "./WritingAce.module.css";

/**
 * Bảng phase → state của mascot trong Writing (docs/design-system/ace-mascot.md):
 * chỉ theo sự kiện thật, không ăn mừng một con số band, không chuyển động cạnh ô đang gõ (editor luôn `static`).
 */
export type WritingAcePhase = "greeting" | "resting" | "review";

const WRITING_ACE_MAP: Partial<Record<WritingAcePhase, MascotState>> = {
  greeting: "idle",
  resting: "static",
  // Kết quả có cờ cần xem lại: động viên, không phán xét.
  review: "encourage",
};

export interface WritingAceProps {
  phase: WritingAcePhase;
  /** Đổi giá trị mỗi lần có sự kiện mới để phát lại động tác. */
  eventKey?: string | number | null;
  size?: number;
  /** Chữ cạnh mascot; có chữ thì mascot chỉ là trang trí. */
  children?: ReactNode;
  className?: string;
}

/** ACE đứng cạnh một dòng chữ ngắn, dùng chung cho các màn Writing. */
export function WritingAce({ phase, eventKey, size = 56, children, className }: WritingAceProps) {
  const state = useMascotPhase(WRITING_ACE_MAP, phase, eventKey);
  return (
    <div className={[styles.ace, className].filter(Boolean).join(" ")}>
      <Mascot state={state} size={size} decorative={children != null} />
      {children != null ? <div className={styles.text}>{children}</div> : null}
    </div>
  );
}
