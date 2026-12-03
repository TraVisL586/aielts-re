import { Construction, FlaskConical } from "lucide-react";
import type { ReactNode } from "react";
import { compliance } from "../../content/compliance";
import { cx } from "../../internal/cx";
import styles from "./Notices.module.css";

export interface NotImplementedProps {
  /** Mô tả việc chưa có, ví dụ "Danh sách học viên". */
  label?: string;
  /** inline: chỉ badge; mặc định: khối giữ chỗ cả vùng. */
  inline?: boolean;
  children?: ReactNode;
}

/** Tính năng chưa triển khai (501). Nút liên quan phải disabled ở nơi dùng. */
export function NotImplemented({ label, inline = false, children }: NotImplementedProps) {
  const badge = (
    <span className={styles.badge} title={label ? `${label}: chưa triển khai` : undefined}>
      <Construction size={14} aria-hidden="true" />
      {compliance.NOT_IMPLEMENTED}
    </span>
  );
  if (inline) return badge;
  return (
    <div className={styles.block} data-testid="not-implemented">
      {badge}
      {label ? <p className={styles.blockLabel}>{label}</p> : null}
      {children}
    </div>
  );
}

/** Banner bắt buộc khi hiển thị dữ liệu mẫu (VITE_DEMO_DATA=true hoặc nội dung mẫu). */
export function DemoDataNotice({ scope }: { scope?: string }) {
  return (
    <div className={cx(styles.banner)} role="note">
      <FlaskConical size={16} aria-hidden="true" />
      <span>
        {scope ? <strong>{scope}: </strong> : null}
        {compliance.DEMO_DATA}
      </span>
    </div>
  );
}

export interface SourceAttributionProps {
  source: string;
  author?: string;
  /** Thiếu license thì nội dung đi kèm không được hiển thị (đề tài 1.5.1). */
  license: string | null | undefined;
  href?: string;
}

/** Ghi công đề/ảnh/bài đọc có giấy phép mở. Trả null khi thiếu license để nơi dùng ẩn nội dung. */
export function SourceAttribution({ source, author, license, href }: SourceAttributionProps) {
  if (!license) return null;
  const name = href ? (
    <a href={href} target="_blank" rel="noreferrer noopener">
      {source}
    </a>
  ) : (
    source
  );
  return (
    <p className={styles.attribution}>
      Nguồn: {name}
      {author ? ` · Tác giả: ${author}` : ""} · Giấy phép: {license}
    </p>
  );
}

/** Dùng để quyết định có render đề/ảnh hay không trước khi gọi SourceAttribution. */
export const hasLicense = (license: string | null | undefined): license is string => Boolean(license?.trim());
