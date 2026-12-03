import { AlertTriangle } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { cx } from "../../internal/cx";
import { useMotion } from "../../motion/MotionProvider";
import { Button } from "../../primitives/Button/Button";
import { GlassSurface, type GlassTier } from "../../primitives/GlassSurface/GlassSurface";
import styles from "./States.module.css";

export type LoadingLayout = "lines" | "cards" | "list" | "detail";

export interface LoadingStateProps {
  /** Chữ hiển thị nếu quá delayMs (mặc định 800ms). */
  label?: string;
  lines?: number;
  delayMs?: number;
  /** Bố cục khung xương khớp với nội dung sắp hiện (docs/design-system/motion.md). */
  layout?: LoadingLayout;
  className?: string;
}

/**
 * Khung xương khi đang đọc dữ liệu (`docs/ux/states.md`):
 * chỉ hiện chữ "Đang tải…" khi chờ quá `delayMs` (mặc định 800ms).
 */
export function LoadingState({
  label = "Đang tải…",
  lines = 3,
  delayMs = 800,
  layout = "lines",
  className,
}: LoadingStateProps) {
  const { reduced } = useMotion();
  const [showLabel, setShowLabel] = useState(delayMs <= 0);

  useEffect(() => {
    if (delayMs <= 0) {
      setShowLabel(true);
      return undefined;
    }
    setShowLabel(false);
    const timer = window.setTimeout(() => setShowLabel(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs]);

  const count = Math.max(1, lines);

  return (
    <GlassSurface
      as="section"
      tier="panel"
      padding="lg"
      radius="xl"
      role="status"
      aria-busy="true"
      aria-live="polite"
      aria-label={label}
      data-reduced={reduced ? "true" : undefined}
      data-layout={layout}
      className={cx(styles.loading, className)}
    >
      {layout === "cards" ? (
        <div className={styles.skeletonCards} aria-hidden="true">
          {Array.from({ length: 3 }, (_, idx) => (
            <div key={idx} className={styles.skeletonCard}>
              <span className={cx(styles.skeletonLine, styles.skeletonShort)} />
              <span className={cx(styles.skeletonLine, styles.skeletonTitle)} />
              <span className={styles.skeletonLine} />
              <span className={cx(styles.skeletonLine, styles.skeletonMedium)} />
            </div>
          ))}
        </div>
      ) : layout === "list" ? (
        <div className={styles.skeletonList} aria-hidden="true">
          {Array.from({ length: 4 }, (_, idx) => (
            <div key={idx} className={styles.skeletonRow}>
              <div className={styles.skeletonRowText}>
                <span className={cx(styles.skeletonLine, styles.skeletonTitle)} />
                <span className={cx(styles.skeletonLine, styles.skeletonMedium)} />
              </div>
              <span className={cx(styles.skeletonLine, styles.skeletonPill)} />
            </div>
          ))}
        </div>
      ) : layout === "detail" ? (
        <div className={styles.skeletonDetail} aria-hidden="true">
          <span className={cx(styles.skeletonLine, styles.skeletonTitle)} />
          <div className={styles.skeletonColumns}>
            <div className={styles.skeletonCard}>
              <span className={cx(styles.skeletonLine, styles.skeletonShort)} />
              <span className={styles.skeletonLine} />
              <span className={cx(styles.skeletonLine, styles.skeletonMedium)} />
            </div>
            <div className={styles.skeletonCard}>
              <span className={cx(styles.skeletonLine, styles.skeletonShort)} />
              <span className={styles.skeletonLine} />
              <span className={cx(styles.skeletonLine, styles.skeletonMedium)} />
            </div>
          </div>
        </div>
      ) : (
        <div className={styles.skeletonLines} aria-hidden="true">
          {Array.from({ length: count }, (_, idx) => (
            <span key={idx} className={styles.skeletonLine} />
          ))}
        </div>
      )}
      {showLabel ? <p className={styles.loadingLabel}>{label}</p> : null}
    </GlassSurface>
  );
}

export interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
  secondaryAction?: ReactNode;
  /** Slot minh họa (vd `<Mascot />` do feature truyền vào để giữ ranh giới tầng DS). */
  illustration?: ReactNode;
  tier?: Extract<GlassTier, "panel" | "solid" | "card">;
  className?: string;
}

/** Trạng thái rỗng (người mới hoặc đã hoàn thành hết việc). */
export function EmptyState({
  title,
  description,
  action,
  secondaryAction,
  illustration,
  tier = "panel",
  className,
}: EmptyStateProps) {
  return (
    <GlassSurface as="section" tier={tier} padding="lg" radius="xl" className={cx(styles.state, className)}>
      {illustration ? <div className={styles.illustration}>{illustration}</div> : null}
      <h2 className={styles.title}>{title}</h2>
      {description ? <p className={styles.description}>{description}</p> : null}
      {action || secondaryAction ? (
        <div className={styles.actions}>
          {action}
          {secondaryAction}
        </div>
      ) : null}
    </GlassSurface>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  retrying?: boolean;
  secondaryAction?: ReactNode;
  /** Slot minh họa (vd `<Mascot state="error" />` do feature truyền vào). */
  illustration?: ReactNode;
  className?: string;
}

/** Trạng thái lỗi chặn luồng (`role="alert"`), luôn nói rõ chuyện gì xảy ra và cho thử lại. */
export function ErrorState({
  title = "Không tải được dữ liệu",
  message,
  onRetry,
  retryLabel = "Thử lại",
  retrying = false,
  secondaryAction,
  illustration,
  className,
}: ErrorStateProps) {
  return (
    <GlassSurface
      as="section"
      tier="solid"
      padding="lg"
      radius="xl"
      role="alert"
      className={cx(styles.state, className)}
    >
      {illustration ? <div className={styles.illustration}>{illustration}</div> : null}
      <div className={styles.headRow}>
        <AlertTriangle size={20} aria-hidden="true" className={styles.errorIcon} />
        <h2 className={styles.title}>{title}</h2>
      </div>
      <p className={styles.description}>{message}</p>
      {onRetry || secondaryAction ? (
        <div className={styles.actions}>
          {onRetry ? (
            <Button variant="secondary" onClick={onRetry} disabled={retrying} aria-busy={retrying || undefined}>
              {retrying ? "Đang thử lại…" : retryLabel}
            </Button>
          ) : null}
          {secondaryAction}
        </div>
      ) : null}
    </GlassSurface>
  );
}
