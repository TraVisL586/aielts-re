import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cx, type Tone } from "../../internal/cx";
import styles from "./StatusBadge.module.css";

export interface StatusBadgeProps extends ComponentPropsWithoutRef<"span"> {
  tone?: Tone;
  icon?: ReactNode;
  /** Luôn có chữ: trạng thái không được chỉ truyền đạt bằng màu. */
  children: ReactNode;
}

export function StatusBadge({ tone = "neutral", icon, children, className, ...rest }: StatusBadgeProps) {
  return (
    <span data-tone={tone} className={cx(styles.badge, styles[tone], className)} {...rest}>
      {icon ? <span aria-hidden="true">{icon}</span> : null}
      {children}
    </span>
  );
}
