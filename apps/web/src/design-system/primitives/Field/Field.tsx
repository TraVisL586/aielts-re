import {
  cloneElement,
  forwardRef,
  isValidElement,
  useId,
  type ComponentPropsWithoutRef,
  type ReactElement,
  type ReactNode,
} from "react";
import { cx, type Size } from "../../internal/cx";
import styles from "./Field.module.css";

export interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  /** Có error thì control nhận aria-invalid và mô tả lỗi. */
  error?: ReactNode;
  required?: boolean;
  /** Một control duy nhất (Input/Textarea/Select). Field tự nối id, aria-describedby, aria-invalid. */
  children: ReactElement;
  className?: string;
}

export function Field({ label, hint, error, required, children, className }: FieldProps) {
  const autoId = useId();
  const childProps = (isValidElement(children) ? children.props : {}) as Record<string, unknown>;
  const id = (childProps.id as string | undefined) ?? `f${autoId}`;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [childProps["aria-describedby"], hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cx(styles.field, className)} data-invalid={error ? "true" : undefined}>
      <label htmlFor={id} className={styles.label}>
        {label}
        {required ? <span className={styles.required}> (bắt buộc)</span> : null}
      </label>
      {cloneElement(children, {
        id,
        required,
        "aria-describedby": describedBy,
        "aria-invalid": error ? true : undefined,
      } as Record<string, unknown>)}
      {hint ? (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

type ControlSize = { size?: Size };

export const Input = forwardRef<HTMLInputElement, Omit<ComponentPropsWithoutRef<"input">, "size"> & ControlSize>(
  function Input({ size = "md", className, ...rest }, ref) {
    return <input ref={ref} className={cx(styles.control, styles[size], className)} {...rest} />;
  },
);

export interface TextareaProps extends ComponentPropsWithoutRef<"textarea"> {
  /** Tự giãn chiều cao theo nội dung (dùng field-sizing khi trình duyệt hỗ trợ). */
  autoResize?: boolean;
}

/** Ô nhập nhiều dòng thông thường. Editor bài viết là component riêng của Writing. */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { autoResize = false, className, ...rest },
  ref,
) {
  return (
    <textarea
      ref={ref}
      className={cx(styles.control, styles.textarea, autoResize && styles.autoResize, className)}
      {...rest}
    />
  );
});

export const Select = forwardRef<HTMLSelectElement, Omit<ComponentPropsWithoutRef<"select">, "size"> & ControlSize>(
  function Select({ size = "md", className, ...rest }, ref) {
    return <select ref={ref} className={cx(styles.control, styles.select, styles[size], className)} {...rest} />;
  },
);
