import { AlertTriangle } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { FLAG_LABELS } from "../../content/compliance";
import { cx } from "../../internal/cx";
import {
  EstimateLabel,
  EstimateNotice,
  PendingReviewNotice,
  type EstimateKind,
} from "../../primitives/Estimate/Estimate";
import styles from "./Result.module.css";

export interface ResultFlagsProps {
  flags: ReadonlyArray<string>;
  /** Nhãn bổ sung cho cờ riêng của từng UC; cờ chung lấy FLAG_LABELS. */
  labels?: Readonly<Record<string, string>>;
}

/** Cờ của kết quả chấm, mỗi cờ luôn có chữ giải thích (không chỉ màu). */
export function ResultFlags({ flags, labels }: ResultFlagsProps) {
  if (flags.length === 0) return null;
  return (
    <ul className={styles.flags} aria-label="Cờ cần lưu ý">
      {flags.map((flag) => (
        <li key={flag} className={styles.flag} data-flag={flag}>
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{(FLAG_LABELS as Record<string, string>)[flag] ?? labels?.[flag] ?? flag}</span>
        </li>
      ))}
    </ul>
  );
}

export interface ResultHeaderProps {
  title: ReactNode;
  /** Band tổng do server tính. null khi điểm đang chờ giáo viên duyệt. */
  band: number | null;
  kind: EstimateKind;
  flags?: ReadonlyArray<string>;
  flagLabels?: Readonly<Record<string, string>>;
  /** Thông tin phụ: số từ do server đếm, thời gian làm bài… */
  meta?: ReactNode;
  /** Một CTA bước tiếp theo (ClayButton) và hành động phụ. */
  actions?: ReactNode;
  className?: string;
}

/** Đầu màn kết quả: band (hoặc chờ duyệt) + câu ước lượng + cờ + bước tiếp theo. */
export function ResultHeader({
  title,
  band,
  kind,
  flags = [],
  flagLabels,
  meta,
  actions,
  className,
}: ResultHeaderProps) {
  return (
    <header className={cx(styles.header, className)}>
      <div className={styles.score}>
        {band === null ? (
          <PendingReviewNotice />
        ) : (
          <EstimateLabel value={band} kind={kind} size="lg" caption="Band tổng" />
        )}
      </div>
      <div className={styles.summary}>
        <h2 className={styles.title}>{title}</h2>
        {meta ? <div className={styles.meta}>{meta}</div> : null}
        <EstimateNotice variant="compact" />
        <ResultFlags flags={flags} labels={flagLabels} />
      </div>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </header>
  );
}

export interface CriterionScoreProps {
  name: string;
  /** Mã ngắn, ví dụ "TR", "CC". */
  code?: string;
  /** null = "Chưa đánh giá" (not_assessed). */
  band: number | null;
  kind: EstimateKind;
  comment?: ReactNode;
  /** Mã descriptor rubric đã dùng. */
  descriptorRefs?: ReadonlyArray<string>;
  children?: ReactNode;
  className?: string;
}

/** Điểm một tiêu chí: band qua EstimateLabel (hoặc "Chưa đánh giá"), nhận xét, mã descriptor. */
export function CriterionScore({
  name,
  code,
  band,
  kind,
  comment,
  descriptorRefs = [],
  children,
  className,
}: CriterionScoreProps) {
  const ratio = band === null ? 0 : Math.min(Math.max(band / 9, 0), 1);
  return (
    <article className={cx(styles.criterion, className)} aria-label={name}>
      <div className={styles.criterionHead}>
        <div>
          {code ? <p className={styles.code}>{code}</p> : null}
          <h3 className={styles.criterionName}>{name}</h3>
        </div>
        {band === null ? (
          <span className={styles.notAssessed}>Chưa đánh giá</span>
        ) : (
          <EstimateLabel value={band} kind={kind} caption={name} />
        )}
      </div>
      {band !== null ? (
        <div className={styles.bandMeter} aria-hidden="true">
          <span className={styles.bandMeterFill} style={{ "--criterion-ratio": String(ratio) } as CSSProperties} />
        </div>
      ) : null}
      {comment ? <p className={styles.comment}>{comment}</p> : null}
      {children}
      {descriptorRefs.length > 0 ? (
        <p className={styles.descriptors}>
          <span>Mã descriptor:</span>
          {descriptorRefs.map((ref) => (
            <code key={ref}>{ref}</code>
          ))}
        </p>
      ) : null}
    </article>
  );
}
