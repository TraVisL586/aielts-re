import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { cx, type Tone } from "../../internal/cx";
import styles from "./ChoiceChip.module.css";

export interface ChipProps extends ComponentPropsWithoutRef<"span"> {
  tone?: Tone;
}

/** Nhãn tĩnh dạng viên (không bấm được). */
export function Chip({ tone = "neutral", className, ...rest }: ChipProps) {
  return <span data-tone={tone} className={cx(styles.chip, styles[tone], className)} {...rest} />;
}

export interface ChoiceChipProps extends ComponentPropsWithoutRef<"button"> {
  pressed: boolean;
}

/** Chip bật/tắt (aria-pressed). Nhóm nhiều chip đặt trong phần tử role="group" có aria-label. */
export const ChoiceChip = forwardRef<HTMLButtonElement, ChoiceChipProps>(function ChoiceChip(
  { pressed, className, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-pressed={pressed}
      data-active={pressed ? "true" : undefined}
      className={cx(styles.chip, styles.choice, className)}
      {...rest}
    />
  );
});
