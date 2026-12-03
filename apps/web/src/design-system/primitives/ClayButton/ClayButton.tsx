import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { cx, type Size } from "../../internal/cx";
import styles from "./ClayButton.module.css";

export interface ClayButtonProps extends ComponentPropsWithoutRef<"button"> {
  /** primary: hành động chính trong phòng học · coral: CTA đăng ký/khởi động. Tối đa một nút clay mỗi view. */
  tone?: "primary" | "coral";
  size?: Size;
  to?: string;
  /** Giữ chiều rộng, khóa nút và đặt aria-busy. */
  loading?: boolean;
  iconStart?: ReactNode;
  iconEnd?: ReactNode;
}

export const ClayButton = forwardRef<HTMLButtonElement, ClayButtonProps>(function ClayButton(
  {
    tone = "primary",
    size = "md",
    to,
    loading = false,
    iconStart,
    iconEnd,
    className,
    children,
    disabled,
    type = "button",
    ...rest
  },
  ref,
) {
  const cls = cx("clay-keycap", tone === "coral" && "clay-keycap-coral", styles.clay, styles[size], className);
  const content = (
    <>
      <span className={cx(styles.label, loading && styles.hidden)}>
        {iconStart}
        {children}
        {iconEnd}
      </span>
      {loading ? <span className={styles.spinner} aria-hidden="true" /> : null}
    </>
  );
  if (to && !loading && !disabled) {
    return (
      <Link to={to} className={cls} data-tone={tone}>
        {content}
      </Link>
    );
  }
  return (
    <button
      ref={ref}
      type={type}
      className={cls}
      data-tone={tone}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {content}
    </button>
  );
});
