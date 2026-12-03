import { useId, useState, type ReactNode } from "react";
import { cx } from "../../internal/cx";
import { Button } from "../Button/Button";
import { Field, Input } from "../Field/Field";
import styles from "./Dialog.module.css";
import { useModalDialog } from "./useModalDialog";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Hàng nút ở cuối hộp thoại. */
  actions?: ReactNode;
  className?: string;
}

export function Dialog({ open, onClose, title, description, children, actions, className }: DialogProps) {
  const ref = useModalDialog(open, onClose);
  const id = useId();
  if (!open) return null;
  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-desc` : undefined}
      className={cx(styles.dialog, className)}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={styles.body}>
        <h2 id={`${id}-title`} className={styles.title}>
          {title}
        </h2>
        {description ? (
          <p id={`${id}-desc`} className={styles.description}>
            {description}
          </p>
        ) : null}
        {children}
        {actions ? <div className={styles.actions}>{actions}</div> : null}
      </div>
    </dialog>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  title: ReactNode;
  /** Bắt buộc: nói rõ điều gì sẽ xảy ra và có hoàn tác được không. */
  consequence: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "danger" | "neutral";
  /** Người dùng phải gõ đúng chuỗi này mới bật nút xác nhận (dùng cho xóa dữ liệu học tập). */
  requireText?: string;
  busy?: boolean;
}

/** Bắt buộc cho hành động không hoàn tác (nộp phần thi, duyệt/sửa điểm, xóa dữ liệu). */
export function ConfirmDialog({
  open,
  onCancel,
  onConfirm,
  title,
  consequence,
  confirmLabel,
  cancelLabel = "Hủy",
  tone = "danger",
  requireText,
  busy = false,
}: ConfirmDialogProps) {
  const [typed, setTyped] = useState("");
  const blocked = busy || (requireText !== undefined && typed.trim() !== requireText);
  const close = () => {
    setTyped("");
    onCancel();
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      title={title}
      description={consequence}
      actions={
        <>
          <Button variant="ghost" onClick={close} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "secondary"}
            onClick={onConfirm}
            disabled={blocked}
            aria-busy={busy || undefined}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {requireText !== undefined ? (
        <Field label={`Gõ "${requireText}" để xác nhận`}>
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </Field>
      ) : null}
    </Dialog>
  );
}
