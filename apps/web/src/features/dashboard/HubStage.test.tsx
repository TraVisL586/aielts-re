import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { detectWebGL, HubStage } from "./HubStage";
import { HUD_TIMING } from "./hud/AceTerminalHud";
import { ACE_GUEST_PROMPTS, STATIONS } from "./stations";

describe("HubStage (bản lite)", () => {
  it("jsdom không có WebGL nên dùng bản lite, không tạo canvas", () => {
    expect(detectWebGL()).toBe(false);
    const { container } = render(
      <HubStage
        reduced={false}
        priorityStation="writing"
        describe={(s) => s.description}
        prompts={ACE_GUEST_PROMPTS}
        intro={null}
        onIntroduced={() => undefined}
        onSelectStation={() => undefined}
      />,
    );
    expect(container.querySelector("canvas")).toBeNull();
    expect(container.querySelector('[data-mode="lite"]')).toBeTruthy();
  });

  it("có đủ 4 nút trạm và nút ACE dùng được bằng bàn phím", () => {
    const onSelect = vi.fn();
    render(
      <HubStage
        reduced
        priorityStation={null}
        describe={(s) => s.description}
        prompts={ACE_GUEST_PROMPTS}
        intro={null}
        onIntroduced={() => undefined}
        onSelectStation={onSelect}
      />,
    );
    for (const station of STATIONS) {
      expect(screen.getByRole("button", { name: new RegExp(`^${station.title} —`) })).toBeTruthy();
    }
    const ace = screen.getByRole("button", { name: "ACE — nghe gợi ý tiếp theo" });
    ace.focus();
    expect(document.activeElement).toBe(ace);

    fireEvent.click(screen.getByRole("button", { name: /^Writing —/ }));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "writing", href: "/writing" }));
  });

  it("bấm ACE ở chế độ giảm chuyển động hiện đủ câu ngay", () => {
    render(
      <HubStage
        reduced
        priorityStation={null}
        describe={(s) => s.description}
        prompts={["Câu nhắc thử nghiệm."]}
        intro={null}
        onIntroduced={() => undefined}
        onSelectStation={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "ACE — nghe gợi ý tiếp theo" }));
    expect(screen.getByRole("status").textContent).toContain("Câu nhắc thử nghiệm.");
  });

  it("rê chuột vào ACE hiện nhanh, giữ nguyên câu khi rời chuột và đổi câu khi rê lại", () => {
    vi.useFakeTimers();
    try {
      render(
        <HubStage
          reduced={false}
          priorityStation={null}
          describe={(s) => s.description}
          prompts={["Câu thứ nhất.", "Câu thứ hai."]}
          intro={null}
          onIntroduced={() => undefined}
          onSelectStation={() => undefined}
        />,
      );

      const ace = screen.getByRole("button", { name: "ACE — nghe gợi ý tiếp theo" });
      const status = screen.getByRole("status");
      expect(status.getAttribute("data-visible")).toBe("false");

      fireEvent.mouseEnter(ace);
      act(() => {
        vi.advanceTimersByTime(HUD_TIMING.dwellOpenMs);
      });
      expect(status.getAttribute("data-visible")).toBe("true");

      // Gõ nhanh hết câu thứ nhất (mỗi nhịp gõ 2 ký tự)
      act(() => {
        vi.advanceTimersByTime(HUD_TIMING.typeIntervalMs * 10);
      });
      expect(status.textContent).toContain("Câu thứ nhất.");

      // Rời chuột khỏi mascot -> HUD vẫn giữ nguyên hiển thị
      fireEvent.mouseLeave(ace);
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(status.getAttribute("data-visible")).toBe("true");
      expect(status.textContent).toContain("Câu thứ nhất.");

      // Rê chuột lại vào mascot -> chuyển sang câu thứ hai sau dwellCycleMs
      fireEvent.mouseEnter(ace);
      act(() => {
        vi.advanceTimersByTime(HUD_TIMING.dwellCycleMs + HUD_TIMING.typeIntervalMs * 10);
      });
      expect(status.getAttribute("data-visible")).toBe("true");
      expect(status.textContent).toContain("Câu thứ hai.");
    } finally {
      vi.useRealTimers();
    }
  });

  it("tooltip trạm giữ nguyên vị trí (--tip-x/--tip-y) khi rời chuột để mờ dần tại chỗ", () => {
    render(
      <HubStage
        reduced
        priorityStation={null}
        describe={(s) => s.description}
        prompts={ACE_GUEST_PROMPTS}
        intro={null}
        onIntroduced={() => undefined}
        onSelectStation={() => undefined}
      />,
    );

    const vocabBtn = screen.getByRole("button", { name: /^Từ vựng —/ });
    const tooltipEl = vocabBtn.parentElement?.querySelector(
      '[role="tooltip"], [aria-hidden="true"].lg-card',
    ) as HTMLElement | null;
    expect(tooltipEl).toBeTruthy();

    fireEvent.mouseEnter(vocabBtn, { clientX: 340, clientY: 280 });
    expect(tooltipEl?.getAttribute("data-visible")).toBe("true");
    const hoveredTipX = tooltipEl?.style.getPropertyValue("--tip-x");
    const hoveredTipY = tooltipEl?.style.getPropertyValue("--tip-y");
    expect(hoveredTipX).toBeTruthy();
    expect(hoveredTipY).toBeTruthy();
    expect(hoveredTipX).not.toBe("0px");

    fireEvent.mouseLeave(vocabBtn);
    expect(tooltipEl?.getAttribute("data-visible")).toBe("false");
    expect(tooltipEl?.style.getPropertyValue("--tip-x")).toBe(hoveredTipX);
    expect(tooltipEl?.style.getPropertyValue("--tip-y")).toBe(hoveredTipY);
  });

  it("ẩn tooltip và giữ im ACE HUD khi overlayOpen hoặc activeModule khác null", () => {
    vi.useFakeTimers();
    try {
      render(
        <HubStage
          reduced={false}
          activeModule="writing"
          overlayOpen
          priorityStation={null}
          describe={(s) => s.description}
          prompts={["Câu nhắc 1."]}
          intro={null}
          onIntroduced={() => undefined}
          onSelectStation={() => undefined}
        />,
      );

      const vocabBtn = screen.getByRole("button", { name: /^Từ vựng —/ });
      const tooltipEl = vocabBtn.parentElement?.querySelector(
        '[role="tooltip"], [aria-hidden="true"].lg-card',
      ) as HTMLElement | null;

      fireEvent.mouseEnter(vocabBtn, { clientX: 300, clientY: 250 });
      expect(tooltipEl?.getAttribute("data-visible")).toBe("false");

      const ace = screen.getByRole("button", { name: "ACE — nghe gợi ý tiếp theo" });
      fireEvent.mouseEnter(ace);
      act(() => {
        vi.advanceTimersByTime(HUD_TIMING.dwellOpenMs + 100);
      });
      expect(screen.getByRole("status").getAttribute("data-visible")).toBe("false");
    } finally {
      vi.useRealTimers();
    }
  });
});
