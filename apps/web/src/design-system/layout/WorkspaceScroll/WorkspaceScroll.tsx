import {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  type ComponentPropsWithoutRef,
  type MutableRefObject,
  type UIEvent,
} from "react";
import { cx } from "../../internal/cx";
import styles from "./WorkspaceScroll.module.css";

const MEMORY_POSITIONS = new Map<string, number>();
const STORAGE_PREFIX = "ds-scroll:";

function readPosition(scrollKey: string): number | null {
  const inMemory = MEMORY_POSITIONS.get(scrollKey);
  if (typeof inMemory === "number" && Number.isFinite(inMemory)) return inMemory;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_PREFIX + scrollKey);
    if (raw === null) return null;
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 0) {
      MEMORY_POSITIONS.set(scrollKey, parsed);
      return parsed;
    }
  } catch {
    // Bộ nhớ phiên bị chặn: dùng bản ghi trong bộ nhớ tab.
  }
  return null;
}

function writePosition(scrollKey: string, top: number): void {
  const safeTop = Math.max(0, top);
  MEMORY_POSITIONS.set(scrollKey, safeTop);
  try {
    window.sessionStorage.setItem(STORAGE_PREFIX + scrollKey, String(safeTop));
  } catch {
    // Best effort.
  }
}

export function clearWorkspaceScrollPositions(): void {
  MEMORY_POSITIONS.clear();
  try {
    for (let i = window.sessionStorage.length - 1; i >= 0; i -= 1) {
      const k = window.sessionStorage.key(i);
      if (k?.startsWith(STORAGE_PREFIX)) window.sessionStorage.removeItem(k);
    }
  } catch {
    // Best effort.
  }
}

export interface WorkspaceScrollProps extends ComponentPropsWithoutRef<"div"> {
  /** Nhãn mô tả vùng cuộn cho trình đọc màn hình (`aria-label`). */
  label: string;
  /** Khóa lưu và khôi phục `scrollTop` khi quay lại bằng Back hoặc đổi tab. */
  scrollKey?: string;
}

/**
 * Vùng cuộn có tên (`role="region"`), nhận được focus bàn phím (`tabIndex={0}`)
 * và giữ vị trí cuộn khi có `scrollKey`.
 */
export const WorkspaceScroll = forwardRef<HTMLDivElement, WorkspaceScrollProps>(function WorkspaceScroll(
  { label, scrollKey, className, onScroll, children, ...rest },
  forwardedRef,
) {
  const innerRef = useRef<HTMLDivElement | null>(null);

  const mergeRef = useCallback(
    (node: HTMLDivElement | null) => {
      innerRef.current = node;
      if (typeof forwardedRef === "function") forwardedRef(node);
      else if (forwardedRef) (forwardedRef as MutableRefObject<HTMLDivElement | null>).current = node;
    },
    [forwardedRef],
  );

  useEffect(() => {
    if (!scrollKey || !innerRef.current) return;
    const saved = readPosition(scrollKey);
    if (saved !== null) innerRef.current.scrollTop = saved;
  }, [scrollKey]);

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    if (scrollKey) writePosition(scrollKey, event.currentTarget.scrollTop);
    onScroll?.(event);
  };

  return (
    <div
      ref={mergeRef}
      role="region"
      aria-label={label}
      tabIndex={0}
      onScroll={handleScroll}
      className={cx(styles.scroll, className)}
      {...rest}
    >
      {children}
    </div>
  );
});
