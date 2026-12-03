import { X } from "lucide-react";
import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { cx, type Tone } from "../../internal/cx";
import { Button } from "../Button/Button";
import { IconButton } from "../IconButton/IconButton";
import styles from "./Toast.module.css";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastProps extends ComponentPropsWithoutRef<"div"> {
  tone?: Tone;
  message: string;
  action?: ToastAction;
  onDismiss?: () => void;
  open?: boolean;
}

/**
 * Thông báo ngắn ở lớp status (`role="status"`). Lỗi chặn luồng dùng `ErrorState`, không dùng Toast.
 */
export const Toast = forwardRef<HTMLDivElement, ToastProps>(function Toast(
  { tone = "info", message, action, onDismiss, open = true, className, ...rest },
  ref,
) {
  if (!open) return null;
  return (
    <div
      ref={ref}
      role="status"
      aria-live="polite"
      data-tone={tone}
      className={cx(styles.toast, styles[tone], className)}
      {...rest}
    >
      <p className={styles.message}>{message}</p>
      {action || onDismiss ? (
        <div className={styles.actions}>
          {action ? (
            <Button variant="ghost" size="sm" onClick={action.onClick}>
              {action.label}
            </Button>
          ) : null}
          {onDismiss ? (
            <IconButton label="Đóng thông báo" size="sm" variant="ghost" icon={<X size={16} />} onClick={onDismiss} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
});
