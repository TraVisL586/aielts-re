import { act, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MotionProvider } from "../design-system";
import { Mascot } from "./Mascot";
import { SETTLE_MS, useMascotPhase } from "./useMascotPhase";

describe("Mascot", () => {
  it("không decorative thì có role img và nhãn trạng thái", () => {
    render(<Mascot state="thinking" />);
    expect(screen.getByRole("img", { name: "ACE đang suy nghĩ" })).toBeTruthy();
  });

  it("decorative thì ẩn khỏi trình đọc màn hình", () => {
    const { container } = render(<Mascot state="idle" decorative />);
    expect(container.firstElementChild?.getAttribute("aria-hidden")).toBe("true");
  });

  it("giảm chuyển động ép data-state về static để tắt toàn bộ animation lặp", () => {
    window.localStorage.setItem("aielts_motion_pref_v1", "reduce");
    try {
      const { rerender } = render(
        <MotionProvider>
          <Mascot state="thinking" />
        </MotionProvider>,
      );
      expect(screen.getByRole("img", { name: "ACE đang suy nghĩ" }).getAttribute("data-state")).toBe("static");

      for (const [state, label] of [
        ["idle", "ACE đang chào bạn"],
        ["speaking", "ACE đang nói"],
        ["celebrate", "ACE đang chúc mừng"],
      ] as const) {
        rerender(
          <MotionProvider>
            <Mascot state={state} variant="examiner" />
          </MotionProvider>,
        );
        expect(screen.getByRole("img", { name: label }).getAttribute("data-state")).toBe("static");
      }
    } finally {
      window.localStorage.removeItem("aielts_motion_pref_v1");
    }
  });

  it("gắn data-gaze cho ACE 2D khi nhìn theo ô nhập hoặc che mắt, bỏ qua với examiner", () => {
    const { rerender } = render(<Mascot state="idle" gaze="look-mid" />);
    expect(screen.getByRole("img").getAttribute("data-gaze")).toBe("look-mid");

    rerender(<Mascot state="static" gaze="cover" />);
    expect(screen.getByRole("img").getAttribute("data-gaze")).toBe("cover");

    rerender(<Mascot state="static" gaze="center" />);
    expect(screen.getByRole("img").getAttribute("data-gaze")).toBeNull();

    rerender(<Mascot variant="examiner" state="idle" gaze="cover" />);
    expect(screen.getByRole("img").getAttribute("data-gaze")).toBeNull();
  });
});

describe("useMascotPhase", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  type Phase = "ready" | "grading" | "saved";
  const map = { grading: "thinking", saved: "celebrate" } as const;

  it("celebrate về static sau 1,8s; thinking giữ nguyên", () => {
    const { result, rerender } = renderHook(({ phase, key }) => useMascotPhase<Phase>(map, phase, key), {
      initialProps: { phase: "grading" as Phase, key: 1 },
    });
    expect(result.current).toBe("thinking");
    act(() => vi.advanceTimersByTime(10_000));
    expect(result.current).toBe("thinking");

    rerender({ phase: "saved", key: 2 });
    expect(result.current).toBe("celebrate");
    act(() => vi.advanceTimersByTime(SETTLE_MS.event));
    expect(result.current).toBe("static");

    rerender({ phase: "saved", key: 3 });
    expect(result.current).toBe("celebrate");
  });

  it("phase không có trong bảng → static", () => {
    const { result } = renderHook(() => useMascotPhase<Phase>(map, "ready"));
    expect(result.current).toBe("static");
  });

  it("giảm chuyển động luôn static", () => {
    window.localStorage.setItem("aielts_motion_pref_v1", "reduce");
    const { result } = renderHook(() => useMascotPhase<Phase>(map, "grading"), {
      wrapper: MotionProvider,
    });
    expect(result.current).toBe("static");
    window.localStorage.removeItem("aielts_motion_pref_v1");
  });
});
