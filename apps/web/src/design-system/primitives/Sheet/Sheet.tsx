import { X } from "lucide-react";
import { useId, type ReactNode } from "react";
import { cx } from "../../internal/cx";
import { useModalDialog } from "../Dialog/useModalDialog";
import { IconButton } from "../IconButton/IconButton";
import styles from "./Sheet.module.css";

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  /** right: trượt từ phải (desktop) · bottom: từ dưới lên. Màn ≤600px luôn là bottom. */
  side?: "right" | "bottom";
  children?: ReactNode;
  className?: string;
}

/** Ngăn kéo modal: bẫy focus, Esc/bấm nền để đóng, trả focus khi đóng. */
export function Sheet({ open, onClose, title, description, side = "right", children, className }: SheetProps) {
  const ref = useModalDialog(open, onClose);
  const id = useId();
  if (!open) return null;
  return (
    <dialog
      ref={ref}
      data-side={side}
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-desc` : undefined}
      className={cx(styles.sheet, className)}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={styles.inner}>
        <header className={cx("lg-chrome", styles.header)}>
          <div>
            <h2 id={`${id}-title`} className={styles.title}>
              {title}
            </h2>
            {description ? (
              <p id={`${id}-desc`} className={styles.description}>
                {description}
              </p>
            ) : null}
          </div>
          <IconButton label="Đóng" icon={<X size={18} />} onClick={onClose} />
        </header>
        <div className={styles.content}>{children}</div>
      </div>
    </dialog>
  );
}
