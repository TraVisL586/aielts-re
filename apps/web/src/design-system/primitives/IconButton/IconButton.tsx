import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { cx, type Size } from "../../internal/cx";
import styles from "./IconButton.module.css";

export interface IconButtonProps extends Omit<ComponentPropsWithoutRef<"button">, "children" | "aria-label"> {
  /** Bắt buộc, tiếng Việt; thành aria-label và title. */
  label: string;
  icon: ReactNode;
  size?: Size;
  variant?: "secondary" | "ghost" | "danger";
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon, size = "md", variant = "ghost", className, type = "button", title, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={title ?? label}
      data-variant={variant}
      className={cx(styles.icon, styles[variant], styles[size], className)}
      {...rest}
    >
      <span aria-hidden="true" className={styles.glyph}>
        {icon}
      </span>
    </button>
  );
});
