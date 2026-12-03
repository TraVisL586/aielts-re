import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { compliance, FLAG_LABELS } from "../content/compliance";
import { MotionProvider, useInitialStagger } from "../motion/MotionProvider";
import { AgentProgress } from "./AgentProgress/AgentProgress";
import { EvidenceHighlight, EvidenceQuote, normalizeSpans } from "./Evidence/Evidence";
import { CriterionScore, ResultFlags, ResultHeader } from "./Result/Result";

afterEach(() => {
  vi.useRealTimers();
});

describe("AgentProgress", () => {
  it("mỗi bước có chữ trạng thái và ngân sách bước có nhãn", () => {
    render(
      <AgentProgress
        title="Đang chấm bài"
        steps={[
          { id: "a", label: "Đếm từ", status: "done" },
          { id: "b", label: "AI chấm", status: "retrying", detail: "Lần 2" },
          { id: "c", label: "Kiểm chứng", status: "pending" },
        ]}
        budget={{ used: 3, limit: 12 }}
      />,
    );
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "Đếm từXong",
      "AI chấmĐang thử lại · Lần 2",
      "Kiểm chứngChờ",
    ]);
    expect(screen.getByRole("progressbar", { name: "Ngân sách bước đã dùng" }).getAttribute("aria-valuenow")).toBe("3");
  });

  it("hiện dòng ước lượng thời gian khi chờ quá 10 giây", () => {
    vi.useFakeTimers();
    render(
      <AgentProgress
        title="Đang chấm bài"
        steps={[{ id: "a", label: "Chấm", status: "running" }]}
        estimatedWait="Thường mất 20–45 giây."
      />,
    );
    expect(screen.queryByText(/Đã chờ/)).toBeNull();

    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.getByText("Đã chờ 10 giây · Thường mất 20–45 giây.")).toBeTruthy();
  });
});

describe("ResultHeader / ResultFlags / CriterionScore", () => {
  it("band qua EstimateLabel, câu ước lượng và cờ có chữ", () => {
    render(
      <ResultHeader
        title="Kết quả"
        band={6.5}
        kind="ai"
        flags={["under_length", "custom_flag"]}
        flagLabels={{ custom_flag: "Cờ riêng" }}
      />,
    );
    expect(screen.getByLabelText("Band tổng: band 6.5, ước lượng · ai")).toBeTruthy();
    expect(screen.getByText(compliance.AI_SCORE_DISCLAIMER)).toBeTruthy();
    expect(screen.getByText(FLAG_LABELS.under_length)).toBeTruthy();
    expect(screen.getByText("Cờ riêng")).toBeTruthy();
  });

  it("điểm chờ duyệt không hiện band", () => {
    render(<ResultHeader title="Kết quả" band={null} kind="ai" />);
    expect(screen.getByRole("status").textContent).toBe(compliance.PENDING_TEACHER_REVIEW);
    expect(screen.queryByLabelText(/band/)).toBeNull();
  });

  it("không có cờ thì không render danh sách", () => {
    render(<ResultFlags flags={[]} />);
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("tiêu chí: band hoặc Chưa đánh giá, kèm mã descriptor", () => {
    const { rerender } = render(
      <CriterionScore name="Lexical Resource" code="LR" band={7} kind="ai" comment="Tốt" descriptorRefs={["LR-7a"]} />,
    );
    expect(screen.getByLabelText("Lexical Resource: band 7.0, ước lượng · ai")).toBeTruthy();
    expect(screen.getByText("LR-7a")).toBeTruthy();
    rerender(<CriterionScore name="Pronunciation" band={null} kind="ai" />);
    expect(screen.getByText("Chưa đánh giá")).toBeTruthy();
  });
});

describe("EvidenceHighlight / EvidenceQuote", () => {
  const text = "  Đề 😀\nA cat sat.\r\nB dog ran.";

  it("chuẩn hóa vùng: bỏ vùng sai, cắt vùng chồng", () => {
    expect(
      normalizeSpans(text, [
        { id: "x", start: 5, end: 2, label: "x" },
        { id: "a", start: 9, end: 19, label: "a" },
        { id: "b", start: 12, end: 22, label: "b" },
        { id: "c", start: 0, end: 999, label: "c" },
      ]).map((s) => [s.id, s.start, s.end]),
    ).toEqual([
      ["a", 9, 19],
      ["b", 19, 22],
    ]);
  });

  it("giữ nguyên văn bản (kể cả emoji, CRLF) và tô đúng offset UTF-16", () => {
    const start = text.indexOf("A cat");
    const onSelect = vi.fn();
    render(
      <EvidenceHighlight
        text={text}
        spans={[{ id: "1", start, end: start + 10, label: "TR 1" }]}
        label="Bài làm"
        idPrefix="hl"
        onSelect={onSelect}
        activeId="1"
      />,
    );
    const region = screen.getByRole("region", { name: "Bài làm" });
    expect(region.textContent).toBe(text.slice(0, start + 10) + "TR 1" + text.slice(start + 10));
    const mark = screen.getByRole("button", { name: "TR 1: A cat sat." });
    fireEvent.click(mark);
    expect(onSelect).toHaveBeenCalledWith("1");
    expect(document.getElementById("hl-1")?.getAttribute("data-active")).toBe("true");
  });

  it("trích dẫn có nhãn, lý do và nút tới vị trí trong bài", () => {
    const onLocate = vi.fn();
    render(<EvidenceQuote id="q1" label="TR 1" quote="A cat sat." rationale="Câu rõ ý" onLocate={onLocate} />);
    expect(screen.getByText("A cat sat.").tagName).toBe("BLOCKQUOTE");
    fireEvent.click(screen.getByRole("button", { name: "Xem trong bài" }));
    expect(onLocate).toHaveBeenCalled();
  });
});

function StaggerProbe({ filterKey }: { filterKey: string }) {
  const active = useInitialStagger(filterKey);
  return <span data-testid="stagger-state">{String(active)}</span>;
}

describe("useInitialStagger", () => {
  it("chỉ bật ở lần mount đầu, khóa false khi đổi filter và tắt khi giảm chuyển động", () => {
    const { rerender } = render(
      <MotionProvider>
        <StaggerProbe filterKey="all" />
      </MotionProvider>,
    );
    expect(screen.getByTestId("stagger-state").textContent).toBe("true");

    rerender(
      <MotionProvider>
        <StaggerProbe filterKey="task1" />
      </MotionProvider>,
    );
    expect(screen.getByTestId("stagger-state").textContent).toBe("false");

    rerender(
      <MotionProvider>
        <StaggerProbe filterKey="all" />
      </MotionProvider>,
    );
    expect(screen.getByTestId("stagger-state").textContent).toBe("false");

    window.localStorage.setItem("aielts_motion_pref_v1", "reduce");
    render(
      <MotionProvider>
        <StaggerProbe filterKey="fresh" />
      </MotionProvider>,
    );
    expect(screen.getAllByTestId("stagger-state")[1].textContent).toBe("false");
    window.localStorage.removeItem("aielts_motion_pref_v1");
  });
});
