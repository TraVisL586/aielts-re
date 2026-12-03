import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

export type ShellVariant = "immersive" | "workspace" | "focus";

export interface FocusOptions {
  /** Tên phòng hiển thị trên FocusBar, ví dụ "Writing Task 2 · Environment". */
  title?: string;
  /**
   * Gọi khi người học bấm "Thoát" hoặc Esc. Không truyền → thoát ngay.
   * Truyền khi thoát có thể mất dữ liệu: module mở ConfirmDialog rồi tự gọi exit().
   */
  onExitRequest?: () => void;
}

interface FocusModeValue {
  /** true khi trang hiện tại đã gọi enter() (tự hết khi đổi đường dẫn). */
  active: boolean;
  title?: string;
  enter: (options?: FocusOptions) => void;
  exit: () => void;
  /** Dùng bởi FocusBar/Esc: gọi onExitRequest nếu có, không thì exit(). */
  requestExit: () => void;
}

const FocusModeContext = createContext<FocusModeValue | null>(null);

interface FocusState {
  path: string;
  options: FocusOptions;
}

/** Thay ZenModeContext cũ. Đặt trong router (RootLayout) vì focus gắn với đường dẫn đang mở. */
export function FocusModeProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [state, setState] = useState<FocusState | null>(null);
  const pathRef = useRef(pathname);
  pathRef.current = pathname;

  const enter = useCallback((options: FocusOptions = {}) => setState({ path: pathRef.current, options }), []);
  const exit = useCallback(() => setState(null), []);
  const active = state !== null && state.path === pathname;

  const value = useMemo<FocusModeValue>(
    () => ({
      active,
      title: active ? state?.options.title : undefined,
      enter,
      exit,
      requestExit: () => {
        if (active && state?.options.onExitRequest) state.options.onExitRequest();
        else setState(null);
      },
    }),
    [active, state, enter, exit],
  );

  return <FocusModeContext.Provider value={value}>{children}</FocusModeContext.Provider>;
}

const NOOP_FOCUS: FocusModeValue = {
  active: false,
  enter: () => undefined,
  exit: () => undefined,
  requestExit: () => undefined,
};

/** Feature gọi enter() khi người học bắt đầu làm bài/thi/phiên ôn và exit() khi nộp, hủy hoặc rời trang. */
export function useFocusMode(): FocusModeValue {
  return useContext(FocusModeContext) ?? NOOP_FOCUS;
}

const ShellVariantContext = createContext<ShellVariant>("workspace");

export const ShellVariantProvider = ShellVariantContext.Provider;

/** Biến thể shell đang hiển thị (đã tính cả focus mode). Chỉ để đọc. */
export function useShellVariant(): ShellVariant {
  return useContext(ShellVariantContext);
}
