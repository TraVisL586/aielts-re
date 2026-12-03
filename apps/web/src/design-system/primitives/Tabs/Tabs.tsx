import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "../../internal/cx";
import styles from "./Tabs.module.css";

export interface TabItem<V extends string = string> {
  value: V;
  label: ReactNode;
  disabled?: boolean;
}

export interface TabsProps<V extends string> {
  items: ReadonlyArray<TabItem<V>>;
  value: V;
  onChange: (value: V) => void;
  /** Tên của nhóm tab cho trình đọc màn hình. */
  label: string;
  /** Tiền tố id; panel dùng `tabPanelId(idBase, value)` để đặt id khớp aria-controls. */
  idBase?: string;
  className?: string;
}

export const tabId = (base: string, value: string) => `${base}-tab-${value}`;
export const tabPanelId = (base: string, value: string) => `${base}-panel-${value}`;

/** Tab có roving tabindex, mũi tên trái/phải, Home/End. Panel do nơi dùng tự render với role="tabpanel". */
export function Tabs<V extends string>({ items, value, onChange, label, idBase, className }: TabsProps<V>) {
  const autoId = useId();
  const base = idBase ?? `t${autoId}`;
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const enabled = items.filter((i) => !i.disabled);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = enabled.findIndex((i) => i.value === value);
    let next = -1;
    if (event.key === "ArrowRight") next = (current + 1) % enabled.length;
    else if (event.key === "ArrowLeft") next = (current - 1 + enabled.length) % enabled.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = enabled.length - 1;
    if (next < 0) return;
    event.preventDefault();
    const target = enabled[next];
    onChange(target.value);
    refs.current[items.indexOf(target)]?.focus();
  };

  return (
    <div role="tablist" aria-label={label} className={cx(styles.list, className)} onKeyDown={onKeyDown}>
      {items.map((item, index) => {
        const selected = item.value === value;
        return (
          <button
            key={item.value}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="tab"
            id={tabId(base, item.value)}
            aria-selected={selected}
            aria-controls={tabPanelId(base, item.value)}
            tabIndex={selected ? 0 : -1}
            disabled={item.disabled}
            data-active={selected ? "true" : undefined}
            className={styles.tab}
            onClick={() => onChange(item.value)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
