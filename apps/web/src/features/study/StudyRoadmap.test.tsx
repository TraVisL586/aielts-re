import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { MotionProvider } from "../../design-system";
import type { Activity } from "../../services/studyService";
import { renderWithProviders } from "../../test/render";
import { StudyRoadmap } from "./StudyRoadmap";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

beforeAll(() => {
  class TestPointerEvent extends MouseEvent {
    pointerId: number;
    pointerType: string;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
      this.pointerType = init.pointerType ?? "mouse";
    }
  }
  Object.defineProperty(window, "PointerEvent", { configurable: true, value: TestPointerEvent });
});

const activity = (id: string, date: string, stage: string): Activity => ({
  id,
  date,
  week: "2026-11-16",
  minutes: 20,
  title: `Bước ${id}`,
  link: "/writing",
  status: "planned",
  stage,
});

const activities = [activity("review", "2026-11-16", "review"), activity("practice", "2026-11-17", "practice")];

function view(ledger: Activity[] = []) {
  return renderWithProviders(
    <StudyRoadmap
      activities={activities}
      ledger={ledger}
      today="2026-11-17"
      renderDetails={(a) => <p>Hướng dẫn {a.id}</p>}
    />,
  );
}

describe("StudyRoadmap", () => {
  it("opens a node in a detail dialog and returns focus on close", () => {
    view();
    expect(screen.queryByText("Hướng dẫn review")).toBeNull();
    const review = screen.getByRole("button", { name: /Bước review/ });
    fireEvent.click(review);
    expect(review.getAttribute("aria-expanded")).toBe("true");
    expect(within(screen.getByRole("dialog")).getByText("Hướng dẫn review")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Đóng chi tiết hoạt động" }));
    expect(document.activeElement).toBe(review);
    fireEvent.click(within(screen.getByRole("list")).getByRole("button", { name: /Bước practice/ }));
    expect(screen.queryByText("Hướng dẫn review")).toBeNull();
    expect(screen.getByText("Hướng dẫn practice")).toBeTruthy();
  });

  it("shows real progress and lets users choose a compact list", () => {
    view([{ ...activities[0], status: "completed" }]);
    expect(screen.getByText("Đã hoàn thành")).toBeTruthy();
    const list = screen.getByRole("button", { name: "Danh sách" });
    fireEvent.click(list);
    expect(list.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("Bước review")).toBeTruthy();
  });

  it("opens the next scheduled activity instead of an overdue one", () => {
    view();
    fireEvent.click(screen.getByRole("button", { name: /Bước tiếp theo/ }));
    expect(screen.getByText("Hướng dẫn practice")).toBeTruthy();
    expect(screen.queryByText("Hướng dẫn review")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Đóng chi tiết hoạt động" }));
  });

  it("centres an ongoing step far along the desktop route and follows the next step after completion", () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(900);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(340);
    const scroll = vi.fn();
    vi.stubGlobal("ResizeObserver", undefined);
    const original = HTMLElement.prototype.scrollTo;
    HTMLElement.prototype.scrollTo = scroll;
    try {
      const long = Array.from({ length: 10 }, (_, i) => activity(String(i), "2026-11-17", "practice"));
      const ledger = long.slice(0, 8).map((a) => ({ ...a, status: "completed" }));
      const rendered = renderWithProviders(
        <StudyRoadmap
          activities={long}
          ledger={[...ledger, { ...long[8], status: "in_progress" }]}
          today="2026-11-17"
          renderDetails={(a) => <p>{a.title}</p>}
        />,
      );
      expect(scroll).toHaveBeenLastCalledWith({ left: 1360, top: 0, behavior: "auto" });
      rendered.rerender(
        <StudyRoadmap
          activities={long}
          ledger={[...ledger, { ...long[8], status: "completed" }]}
          today="2026-11-17"
          renderDetails={(a) => <p>{a.title}</p>}
        />,
      );
      expect(scroll).toHaveBeenLastCalledWith({ left: 1530, top: 0, behavior: "auto" });
    } finally {
      HTMLElement.prototype.scrollTo = original;
      vi.unstubAllGlobals();
    }
  });

  it("centres the mobile route without moving keyboard focus or the document", () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(360);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(300);
    const scroll = vi.fn();
    const original = HTMLElement.prototype.scrollTo;
    HTMLElement.prototype.scrollTo = scroll;
    try {
      const long = Array.from({ length: 6 }, (_, i) => activity(String(i), "2026-11-17", "practice"));
      renderWithProviders(
        <StudyRoadmap
          activities={long}
          ledger={[{ ...long[4], status: "in_progress" }]}
          today="2026-11-17"
          renderDetails={(a) => <p>{a.title}</p>}
        />,
      );
      expect(scroll).toHaveBeenLastCalledWith({ left: 0, top: 640, behavior: "auto" });
      expect(document.activeElement).toBe(document.body);
    } finally {
      HTMLElement.prototype.scrollTo = original;
    }
  });

  it("pans by mouse drag without accidentally opening a lesson, then allows a normal click", () => {
    view();
    const frame = screen.getByRole("region", { name: "Vùng cuộn lộ trình học" });
    const node = within(screen.getByRole("list")).getByRole("button", { name: /Bước practice/ });
    frame.scrollLeft = 400;
    fireEvent.pointerDown(node, { pointerType: "mouse", pointerId: 1, button: 0, clientX: 300, clientY: 150 });
    fireEvent.pointerMove(frame, { pointerType: "mouse", pointerId: 1, clientX: 200, clientY: 150 });
    fireEvent.pointerUp(frame, { pointerType: "mouse", pointerId: 1, clientX: 200, clientY: 150 });
    expect(frame.scrollLeft).toBe(500);
    fireEvent.click(node);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.pointerDown(node, { pointerType: "mouse", pointerId: 2, button: 0, clientX: 200, clientY: 150 });
    fireEvent.pointerUp(node, { pointerType: "mouse", pointerId: 2, clientX: 200, clientY: 150 });
    fireEvent.click(node);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("leaves touch gestures to native scrolling and identifies the subject of vocabulary work", () => {
    renderWithProviders(
      <StudyRoadmap
        activities={[{ ...activity("vocab", "2026-11-17", "vocabulary"), link: "/vocabulary" }]}
        today="2026-11-17"
        renderDetails={() => null}
      />,
    );
    const node = within(screen.getByRole("list")).getByRole("button", { name: /Từ vựng/ });
    const frame = screen.getByRole("region", { name: "Vùng cuộn lộ trình học" });
    frame.scrollTop = 100;
    expect(fireEvent.pointerDown(node, { pointerType: "touch", pointerId: 2, clientY: 300 })).toBe(true);
    expect(fireEvent.pointerMove(frame, { pointerType: "touch", pointerId: 2, clientY: 100 })).toBe(true);
    expect(frame.scrollTop).toBe(100);
    fireEvent.click(node);
    expect(within(screen.getByRole("dialog")).getByText("Từ vựng · Ôn tập từ vựng")).toBeTruthy();
  });

  it("marks a newly unlocked node and draws completed edges with pathLength", () => {
    const list = [activity("step-1", "2026-11-17", "review"), activity("step-2", "2026-11-18", "practice")];
    const { container, rerender } = render(
      <MotionProvider>
        <StudyRoadmap activities={list} ledger={[]} today="2026-11-17" renderDetails={(a) => <p>{a.title}</p>} />
      </MotionProvider>,
    );
    expect(container.querySelector('svg path[pathLength="1"]')).toBeTruthy();
    expect(container.querySelector('button[data-unlocked="true"]')).toBeNull();

    rerender(
      <MotionProvider>
        <StudyRoadmap
          activities={list}
          ledger={[{ ...list[0], status: "completed" }]}
          today="2026-11-17"
          renderDetails={(a) => <p>{a.title}</p>}
        />
      </MotionProvider>,
    );
    const secondNode = within(screen.getByRole("list")).getByRole("button", { name: /Bước step-2/ });
    expect(secondNode.getAttribute("data-unlocked")).toBe("true");
  });
});
