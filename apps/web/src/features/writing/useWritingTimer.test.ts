import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useWritingTimer } from "./useWritingTimer";
import { recommendedWritingSeconds, isOvertime } from "./writingTimer";
import type { WritingTaskType } from "../../types/writing";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("writing timer lifecycle", () => {
  it("restarts at zero for a new essay", () => {
    const { result } = renderHook(() => useWritingTimer(true, "task2"));
    act(() => vi.advanceTimersByTime(12000));
    expect(result.current.elapsedSeconds).toBe(12);
    act(() => {
      result.current.pause();
      result.current.restart();
    });
    expect(result.current.elapsedSeconds).toBe(0);
    act(() => vi.advanceTimersByTime(3000));
    expect(result.current.elapsedSeconds).toBe(3);
  });

  it("resumes after a failed submission without counting network wait", () => {
    const { result } = renderHook(() => useWritingTimer(true, "task2"));
    act(() => vi.advanceTimersByTime(2500));
    let snapshot = 0;
    act(() => {
      snapshot = result.current.stop();
    });
    expect(snapshot).toBe(2);
    expect(result.current.status).toBe("stopped");
    act(() => vi.advanceTimersByTime(30000));
    expect(result.current.elapsedSeconds).toBe(2);
    act(() => {
      result.current.resume();
      vi.advanceTimersByTime(1500);
    });
    expect(result.current.elapsedSeconds).toBe(4);
    act(() => result.current.pause());
    expect(result.current.elapsedSeconds).toBe(4);
    act(() => vi.advanceTimersByTime(10000));
    expect(result.current.elapsedSeconds).toBe(4);
  });

  it("resets on Task changes and releases timers on unmount", () => {
    const { result, rerender, unmount } = renderHook(
      ({ task }: { task: WritingTaskType }) => useWritingTimer(true, task),
      { initialProps: { task: "task1" as WritingTaskType } },
    );
    act(() => vi.advanceTimersByTime(5000));
    rerender({ task: "task2" });
    expect(result.current.elapsedSeconds).toBe(0);
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.elapsedSeconds).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not start a timer in practice mode", () => {
    const { result } = renderHook(() => useWritingTimer(false, "task2"));
    act(() => vi.advanceTimersByTime(5000));
    expect(result.current.elapsedSeconds).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("uses the same 20/40-minute limits as the guidance", () => {
    expect(recommendedWritingSeconds("task1")).toBe(1200);
    expect(recommendedWritingSeconds("task2")).toBe(2400);
    expect(isOvertime(2400, recommendedWritingSeconds("task2"))).toBe(false);
    expect(isOvertime(2401, recommendedWritingSeconds("task2"))).toBe(true);
  });
});
