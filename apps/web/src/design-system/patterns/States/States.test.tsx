import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "../../primitives/Button/Button";
import { EmptyState, ErrorState, LoadingState } from "./States";

afterEach(() => {
  vi.useRealTimers();
});

describe("States", () => {
  it("LoadingState chỉ hiển thị chữ Đang tải sau 800ms", () => {
    vi.useFakeTimers();
    render(<LoadingState />);
    const status = screen.getByRole("status");
    expect(status.getAttribute("aria-busy")).toBe("true");
    expect(screen.queryByText("Đang tải…")).toBeNull();

    act(() => {
      vi.advanceTimersByTime(799);
    });
    expect(screen.queryByText("Đang tải…")).toBeNull();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByText("Đang tải…")).toBeTruthy();
  });

  it("LoadingState hỗ trợ skeleton theo bố cục cards, list, detail", () => {
    const { container, rerender } = render(<LoadingState layout="cards" delayMs={0} />);
    expect(container.querySelector('[data-layout="cards"]')).toBeTruthy();

    rerender(<LoadingState layout="list" delayMs={0} />);
    expect(container.querySelector('[data-layout="list"]')).toBeTruthy();

    rerender(<LoadingState layout="detail" delayMs={0} />);
    expect(container.querySelector('[data-layout="detail"]')).toBeTruthy();
  });

  it("EmptyState hiển thị tiêu đề, mô tả, illustration slot và hành động", () => {
    render(
      <EmptyState
        title="Hôm nay chưa có thẻ đến hạn"
        description="Bạn có thể khám phá chủ đề mới."
        illustration={<span data-testid="empty-art">art</span>}
        action={<Button>Khám phá</Button>}
      />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Hôm nay chưa có thẻ đến hạn" })).toBeTruthy();
    expect(screen.getByText("Bạn có thể khám phá chủ đề mới.")).toBeTruthy();
    expect(screen.getByTestId("empty-art")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Khám phá" })).toBeTruthy();
  });

  it("ErrorState dùng role alert và gọi onRetry khi bấm Thử lại", () => {
    const onRetry = vi.fn();
    render(
      <ErrorState
        message="Mất kết nối máy chủ."
        onRetry={onRetry}
        illustration={<span data-testid="err-art">err</span>}
      />,
    );
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByText("Mất kết nối máy chủ.")).toBeTruthy();
    expect(screen.getByTestId("err-art")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
