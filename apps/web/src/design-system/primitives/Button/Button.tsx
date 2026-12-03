import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { cx, type Size } from "../../internal/cx";
import styles from "./Button.module.css";

export type ButtonVariant = "secondary" | "ghost" | "danger";

export interface ButtonProps extends ComponentPropsWithoutRef<"button"> {
  variant?: ButtonVariant;
  size?: Size;
  /** Có `to` thì render thành Link nội bộ. */
  to?: string;
  iconStart?: ReactNode;
  iconEnd?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", to, iconStart, iconEnd, className, children, type = "button", ...rest },
  ref,
) {
  const cls = cx(styles.button, styles[variant], styles[size], className);
  const content = (
    <>
      {iconStart}
      {children}
      {iconEnd}
    </>
  );
  if (to && !rest.disabled) {
    return (
      <Link to={to} className={cls} data-variant={variant}>
        {content}
      </Link>
    );
  }
  return (
    <button ref={ref} type={type} className={cls} data-variant={variant} {...rest}>
      {content}
    </button>
  );
});
