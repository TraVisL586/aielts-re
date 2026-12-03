import { Clock3 } from "lucide-react";
import type { ReactNode } from "react";
import { compliance, formatBand } from "../../content/compliance";
import { cx } from "../../internal/cx";
import styles from "./Estimate.module.css";

export type EstimateKind = "ai" | "teacher-approved";

export interface EstimateLabelProps {
  /** Band do server trả về; FE không làm tròn hay tính lại. */
  value: number;
  kind: EstimateKind;
  scale?: "band";
  size?: "sm" | "md" | "lg";
  /** Tên tiêu chí hoặc "Band tổng" để đọc ra cho trình đọc màn hình. */
  caption?: string;
  className?: string;
}

const kindText: Record<EstimateKind, string> = {
  ai: "Ước lượng · AI",
  "teacher-approved": "Giáo viên đã duyệt",
};

/** Mọi con số band hiển thị cho người dùng phải đi qua component này (đề tài 1.5.2). */
export function EstimateLabel({ value, kind, size = "md", caption, className }: EstimateLabelProps) {
  const band = formatBand(value);
  return (
    <span
      className={cx(styles.label, styles[size], className)}
      data-kind={kind}
      aria-label={`${caption ? `${caption}: ` : ""}band ${band}, ${kindText[kind].toLowerCase()}`}
    >
      <span className={styles.value} aria-hidden="true">
        {band}
      </span>
      <span className={styles.kind} aria-hidden="true">
        {kindText[kind]}
      </span>
    </span>
  );
}

export interface EstimateNoticeProps {
  variant?: "full" | "compact";
  className?: string;
}

/** Câu disclaimer chuẩn đi kèm mọi màn có band. */
export function EstimateNotice({ variant = "full", className }: EstimateNoticeProps) {
  return (
    <p className={cx(styles.notice, styles[variant], className)} data-variant={variant}>
      {compliance.AI_SCORE_DISCLAIMER}
    </p>
  );
}

/** Thay chỗ band khi điểm đang chờ giáo viên duyệt. Cố ý không nhận prop band. */
export function PendingReviewNotice({ children }: { children?: ReactNode }) {
  return (
    <div className={styles.pending} role="status">
      <Clock3 size={18} aria-hidden="true" />
      <span>{children ?? compliance.PENDING_TEACHER_REVIEW}</span>
    </div>
  );
}
