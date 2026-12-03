import { afterEach, describe, expect, it, vi } from "vitest";
import moderated from "../../test/fixtures/uc07-samples/moderator_resolve.json";
import reuse from "../../test/fixtures/uc07-samples/reuse_mean_task2.json";
import { compliance } from "../../design-system";
import { fireEvent, renderWithProviders, screen, within } from "../../test/render";
import type { PanelEvent, PublishedPanel } from "../../types/panel";
import { PanelConnectionNotice } from "./PanelConnectionNotice";
import {
  EXAMINER_STEPS,
  exceedsThreshold,
  isReusedSource,
  MODERATOR_RULE,
  MODERATOR_STEPS,
  panelSourceLabel,
  roleSteps,
} from "./panelProgress";
import { PanelResultView } from "./PanelResultView";

const event = (
  seq: number,
  role: PanelEvent["role"],
  stage: string,
  status: string,
  attempt = 1,
  operation: string | null = null,
): PanelEvent => ({
  run_id: "r",
  seq,
  role,
  stage,
  node: stage,
  status,
  operation,
  attempt,
  step_budget: { used: seq, limit: 20 },
});

afterEach(() => {
  delete window.ieltsPanelHost;
  vi.unstubAllGlobals();
});

describe("panelProgress", () => {
  it("bước theo vai từ event thật; verify bị từ chối thì generation chạy lại", () => {
    const steps = roleSteps(
      [
        event(1, "A", "metrics", "completed"),
        event(2, "A", "generation", "completed"),
        event(3, "A", "verification", "rejected"),
        event(4, "A", "generation", "started", 2),
      ],
      EXAMINER_STEPS,
    );
    expect(steps.map((s) => [s.id, s.status, s.detail])).toEqual([
      ["metrics", "done", undefined],
      ["retrieval", "done", undefined],
      ["generation", "running", "Lần 2"],
      ["verification", "pending", undefined],
    ]);
    expect(roleSteps([], MODERATOR_STEPS).every((s) => s.status === "pending")).toBe(true);
    expect(roleSteps([], EXAMINER_STEPS, { reused: true })[0]).toMatchObject({
      status: "done",
      detail: "Dùng lại bản chấm đơn",
    });
    expect(isReusedSource([event(1, "A", "prepare", "completed", 1, "source_reuse")])).toBe(true);
  });

  it("model dự phòng: bước chấm và kiểm chứng ghi rõ đang chấm lại bằng model dự phòng", () => {
    const steps = roleSteps(
      [
        event(1, "A", "metrics", "completed"),
        event(2, "A", "generation", "failed"),
        event(3, "A", "generation", "retrying", 1, "fallback_model"),
        event(4, "A", "generation", "started"),
      ],
      EXAMINER_STEPS,
    );
    expect(steps.map((s) => [s.id, s.status, s.detail])).toEqual([
      ["metrics", "done", undefined],
      ["retrieval", "done", undefined],
      ["generation", "running", "Đang chấm lại bằng model dự phòng"],
      ["verification", "pending", "Đang chấm lại bằng model dự phòng"],
    ]);
  });

  it("nhãn nguồn điểm cuối luôn có chữ", () => {
    expect(panelSourceLabel({ source: "moderator", policy_version: "x" })).toBe("Quyết định của moderator");
    expect(panelSourceLabel({ source: "mean", policy_version: "uc07-merge-whole-criteria-v2" })).toBe(
      "Đồng thuận giám khảo A/B",
    );
    expect(panelSourceLabel({ source: "teacher", policy_version: "x" })).toBe("Giáo viên công bố");
  });
});

describe("PanelResultView", () => {
  const result = moderated.result.body as unknown as PublishedPanel;
  const essay = moderated.request.json.essay;

  it("hiện band cuối, điểm từng giám khảo, độ lệch và quyết định moderator", () => {
    renderWithProviders(<PanelResultView result={result} essay={essay} />);
    expect(
      screen.getByLabelText(`Band tổng: band ${result.final_score.overall_band.toFixed(1)}, ước lượng · ai`),
    ).toBeTruthy();
    expect(screen.getByText(compliance.AI_SCORE_DISCLAIMER)).toBeTruthy();
    expect(screen.getByText("Quyết định của moderator")).toBeTruthy();
    expect(screen.getByText("Moderator: đã được gọi vì hai giám khảo lệch vượt ngưỡng")).toBeTruthy();
    const table = screen.getByRole("table", { name: /Điểm từng giám khảo/ });
    expect(
      within(table).getByLabelText(
        `Overall giám khảo A: band ${result.examiner_assessments.A.overall_band.toFixed(1)}, ước lượng · ai`,
      ),
    ).toBeTruthy();
    expect(
      within(table).getByLabelText(
        `Overall giám khảo B: band ${result.examiner_assessments.B.overall_band.toFixed(1)}, ước lượng · ai`,
      ),
    ).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Lý do chốt điểm" })).toBeTruthy();
    expect(screen.getByText(result.moderator_decision!.rationale)).toBeTruthy();
  });

  it("đổi bản nhận xét A/B/moderator và tiêu chí; dẫn chứng tô trên đúng bài đã nộp", () => {
    renderWithProviders(<PanelResultView result={result} essay={essay} />);
    expect(screen.getByText("Nguồn nhận xét · Moderator")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Giám khảo B" }));
    expect(screen.getByText("Nguồn nhận xét · Giám khảo B")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Lexical Resource" }));
    const region = screen.getByRole("region", { name: "Bài đã nộp với dẫn chứng của hội đồng" });
    expect(region.textContent?.replace(/LR \d/g, "")).toBe(essay);
  });

  it("dùng lại A từ chấm đơn thì ghi rõ", () => {
    renderWithProviders(
      <PanelResultView
        result={reuse.result.body as unknown as PublishedPanel}
        essay={reuse.single_request.json.essay}
      />,
    );
    expect(screen.getByText("Giám khảo A dùng lại bản chấm đơn đã nộp")).toBeTruthy();
    expect(screen.getByText("Moderator: không cần gọi vì hai giám khảo lệch trong ngưỡng")).toBeTruthy();
  });

  it("độ lệch vượt ngưỡng gọi moderator được ghi bằng chữ, không chỉ bằng số", () => {
    renderWithProviders(<PanelResultView result={result} essay={essay} />);
    const table = screen.getByRole("table", { name: /Điểm từng giám khảo/ });
    // Mẫu moderator_resolve lệch 1.0 ở cả bốn tiêu chí và điểm tổng.
    expect(within(table).getAllByText("Vượt ngưỡng")).toHaveLength(5);
    expect(screen.getByText(MODERATOR_RULE)).toBeTruthy();
    const calm = { ...result, delta: { overall: 0.5, criteria: { TR: 0.5, CC: 0, LR: 0.5, GRA: 0 } } };
    renderWithProviders(<PanelResultView result={calm} essay={essay} />);
    // Bảng thứ hai lệch trong ngưỡng nên không thêm nhãn nào.
    expect(screen.getAllByText("Vượt ngưỡng")).toHaveLength(5);
    expect(exceedsThreshold(0.5, "overall")).toBe(false);
    expect(exceedsThreshold(-1, "criterion")).toBe(true);
  });

  it("gợi ý sửa câu theo bản nhận xét đang chọn", () => {
    const withCorrections: PublishedPanel = {
      ...result,
      examiner_assessments: {
        ...result.examiner_assessments,
        B: {
          ...result.examiner_assessments.B,
          corrections: [{ original: "x", suggestion: "y", reason: "z", category: "grammar", diff: null }],
        },
      },
    };
    renderWithProviders(
      <PanelResultView
        result={withCorrections}
        essay={essay}
        renderCorrections={(assessment) => <p>{`${assessment.corrections.length} gợi ý`}</p>}
      />,
    );
    expect(screen.getByRole("heading", { name: "Gợi ý sửa câu · Moderator" })).toBeTruthy();
    expect(screen.getByText("0 gợi ý")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Giám khảo B" }));
    expect(screen.getByRole("heading", { name: "Gợi ý sửa câu · Giám khảo B" })).toBeTruthy();
    expect(screen.getByText("1 gợi ý")).toBeTruthy();
  });
});

describe("PanelConnectionNotice", () => {
  it("tự kết nối: không có form hay thông báo khi chưa có lỗi kéo dài", () => {
    renderWithProviders(<PanelConnectionNotice struggling={false} onRetry={() => undefined} />);
    expect(screen.queryByRole("region", { name: "Kết nối hội đồng" })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("lỗi kéo dài: báo đang nối lại, bài được giữ, cho thử lại ngay", () => {
    const onRetry = vi.fn();
    renderWithProviders(<PanelConnectionNotice struggling onRetry={onRetry} />);
    expect(screen.getByText("Đang nối lại hội đồng")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại ngay" }));
    expect(onRetry).toHaveBeenCalled();
  });
});
