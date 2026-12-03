import { useId, type ReactNode } from "react";
import { cx } from "../../internal/cx";
import styles from "./SegmentedControl.module.css";

export interface SegmentOption<V extends string = string> {
  value: V;
  label: ReactNode;
  disabled?: boolean;
}

export interface SegmentedControlProps<V extends string> {
  /** 2–4 lựa chọn, ví dụ Ôn tập / Thi thử. */
  options: ReadonlyArray<SegmentOption<V>>;
  value: V;
  onChange: (value: V) => void;
  label: string;
  className?: string;
}

/** Nhóm radio dạng viên: dùng input radio thật nên có sẵn điều hướng mũi tên của trình duyệt. */
export function SegmentedControl<V extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: SegmentedControlProps<V>) {
  const name = `seg${useId()}`;
  return (
    <fieldset className={cx(styles.group, className)}>
      <legend className="ds-visually-hidden">{label}</legend>
      {options.map((option) => (
        <label key={option.value} className={styles.option} data-active={option.value === value ? "true" : undefined}>
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={option.value === value}
            disabled={option.disabled}
            onChange={() => onChange(option.value)}
            className={styles.input}
          />
          <span>{option.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
