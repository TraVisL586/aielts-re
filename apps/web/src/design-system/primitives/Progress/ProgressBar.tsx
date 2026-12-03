import { cx } from "../../internal/cx";
import styles from "./ProgressBar.module.css";

export interface ProgressBarProps {
  value: number;
  max?: number;
  /** Bắt buộc: nhãn cho trình đọc màn hình. */
  label: string;
  className?: string;
}

export function ProgressBar({ value, max = 100, label, className }: ProgressBarProps) {
  const safeMax = max > 0 ? max : 1;
  const clamped = Math.min(Math.max(value, 0), safeMax);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={clamped}
      className={cx(styles.track, className)}
    >
      <span className={styles.fill} style={{ inlineSize: `${(clamped / safeMax) * 100}%` }} />
    </div>
  );
}
