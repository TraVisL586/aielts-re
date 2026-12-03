import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

/** "system" = theo prefers-reduced-motion của hệ điều hành. */
export type MotionPreference = "system" | "reduce" | "full";

export const MOTION_STORAGE_KEY = "aielts_motion_pref_v1";

interface MotionContextValue {
  /** true khi phải tắt chuyển động không cần thiết (mascot về static, HUD hiện đủ chữ, Hub dùng bản lite). */
  reduced: boolean;
  preference: MotionPreference;
  setUserPreference: (preference: MotionPreference) => void;
}

const MotionContext = createContext<MotionContextValue | null>(null);

function readStoredPreference(): MotionPreference {
  try {
    const value = window.localStorage.getItem(MOTION_STORAGE_KEY);
    return value === "reduce" || value === "full" ? value : "system";
  } catch {
    return "system";
  }
}

function systemPrefersReduced(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;
}

export function MotionProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState<MotionPreference>(readStoredPreference);
  const [systemReduced, setSystemReduced] = useState(systemPrefersReduced);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return undefined;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setSystemReduced(query.matches);
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);

  const setUserPreference = useCallback((next: MotionPreference) => {
    setPreference(next);
    try {
      if (next === "system") window.localStorage.removeItem(MOTION_STORAGE_KEY);
      else window.localStorage.setItem(MOTION_STORAGE_KEY, next);
    } catch {
      // Bộ nhớ trình duyệt bị chặn: lựa chọn chỉ còn hiệu lực trong phiên này.
    }
  }, []);

  const reduced = preference === "reduce" || (preference === "system" && systemReduced);

  // CSS toàn cục (base/motion.css) đọc data-motion để tắt chuyển động khi người dùng tự chọn trong app,
  // kể cả khi hệ điều hành không bật giảm chuyển động.
  useEffect(() => {
    const root = document.documentElement;
    if (preference === "system") root.removeAttribute("data-motion");
    else root.setAttribute("data-motion", preference);
    return () => root.removeAttribute("data-motion");
  }, [preference]);

  const value = useMemo<MotionContextValue>(
    () => ({ reduced, preference, setUserPreference }),
    [reduced, preference, setUserPreference],
  );

  return <MotionContext.Provider value={value}>{children}</MotionContext.Provider>;
}

/** Ngoài MotionProvider (ví dụ test đơn lẻ) thì theo hệ điều hành và không lưu lựa chọn. */
export function useMotion(): MotionContextValue {
  const ctx = useContext(MotionContext);
  return (
    ctx ?? {
      reduced: systemPrefersReduced(),
      preference: "system",
      setUserPreference: () => undefined,
    }
  );
}

/**
 * true sau `ms` kể từ lần đổi `eventKey` gần nhất; false ngay khi eventKey đổi.
 * eventKey null/undefined = không có sự kiện → luôn true. Dùng để mascot trở về `static`.
 */
export function useSettle(eventKey: string | number | null | undefined, ms: number): boolean {
  const [settledKey, setSettledKey] = useState<typeof eventKey>(null);
  useEffect(() => {
    if (eventKey === null || eventKey === undefined) return undefined;
    const timer = window.setTimeout(() => setSettledKey(eventKey), ms);
    return () => window.clearTimeout(timer);
  }, [eventKey, ms]);
  return eventKey === null || eventKey === undefined || settledKey === eventKey;
}

/**
 * Chỉ bật hiệu ứng so le (`.ds-stagger`) ở lần hiện danh sách ban đầu (docs/design-system/motion.md).
 * Ngay khi `filterKey` thay đổi so với lần mount đầu tiên, khóa về `false` để đổi bộ lọc không so le lại.
 */
export function useInitialStagger(filterKey: string, hasItems = true): boolean {
  const { reduced } = useMotion();
  const initialKeyRef = useRef(filterKey);
  const [filterChanged, setFilterChanged] = useState(false);

  useEffect(() => {
    if (!filterChanged && filterKey !== initialKeyRef.current) {
      setFilterChanged(true);
    }
  }, [filterChanged, filterKey]);

  return !reduced && !filterChanged && filterKey === initialKeyRef.current && hasItems;
}
