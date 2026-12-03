import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ApiError } from "../../services/http";
import { requestUc10 } from "../../services/reportingService";
import { renderWithProviders } from "../../test/render";
import { ReportQuestion } from "./ReportQuestion";

vi.mock("../../services/reportingService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/reportingService")>()),
  requestUc10: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const suggestion = {
  submission_id: "writing_1",
  assessment_id: "assessment_1",
  decision_id: null,
  criterion: "CC",
  report_week: "2026-11-16",
};

it("opens a linked Study activity and prepares a draft from an owned report answer", async () => {
  const request = vi.mocked(requestUc10);
  request
    .mockResolvedValueOnce({
      status: "answered",
      week_start: suggestion.report_week,
      timezone: "Asia/Ho_Chi_Minh",
      lines: ["Luyện viết lại câu chủ đề."],
      evidence: [],
      scheduled_practice: [{ activity_id: "scheduled_1", title: "Ôn SRS", day: "2026-11-23" }],
      recommendations: [
        { evidence_ref: "e1", exercise: "Viết lại câu chủ đề", plan_suggestion: suggestion },
        { evidence_ref: "e2", exercise: "Ôn từ đã lên lịch", activity_id: "existing" },
      ],
    })
    .mockResolvedValueOnce({ proposal_id: "draft_1", activity_id: "activity_1" });
  renderWithProviders(<ReportQuestion week={suggestion.report_week} />, { session: "learner" });
  fireEvent.change(screen.getByLabelText("Câu hỏi"), { target: { value: "Writing nên luyện gì tuần tới?" } });
  fireEvent.click(screen.getByRole("button", { name: "Gửi câu hỏi" }));

  expect((await screen.findByRole("link", { name: "Xem buổi học" })).getAttribute("href")).toBe(
    "/study/learn/existing",
  );
  expect(screen.getByRole("link", { name: "Ôn SRS" }).getAttribute("href")).toBe("/study/learn/scheduled_1");
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Đề xuất vào lộ trình" }));
  expect(request).toHaveBeenLastCalledWith("/reports/plan-suggestions", { method: "POST", body: suggestion });
  expect((await screen.findByRole("link", { name: "Xem đề xuất" })).getAttribute("href")).toBe(
    "/study/proposals/draft_1",
  );
});

it("displays the learner target band and UC05 link from structured answer", async () => {
  const request = vi.mocked(requestUc10);
  request.mockResolvedValueOnce({
    status: "answered",
    week_start: null,
    timezone: "Asia/Ho_Chi_Minh",
    lines: ["Mục tiêu điểm hiện hành của bạn là band 7.0."],
    evidence: [],
    links: [{ label: "Mở mục tiêu trong Kế hoạch (UC05)", href: "/study" }],
    trace_id: "trace-123",
  });
  renderWithProviders(<ReportQuestion week="2026-11-16" />, { session: "learner" });
  fireEvent.click(screen.getByRole("button", { name: "Mục tiêu điểm của tôi là bao nhiêu?" }));

  expect(await screen.findByText("Mục tiêu điểm hiện hành của bạn là band 7.0.")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Mở mục tiêu trong Kế hoạch (UC05)" }).getAttribute("href")).toBe("/study");
});

it("shows a clear message when the report chat model is not configured", async () => {
  const request = vi.mocked(requestUc10);
  const question = "Mục tiêu điểm của tôi là bao nhiêu?";
  request
    .mockRejectedValueOnce(new ApiError(503, "REPORT_CHAT_MODEL_NOT_CONFIGURED", "Not configured", false))
    .mockResolvedValueOnce({ status: "answered", lines: ["Mục tiêu hiện hành là band 7."], evidence: [] });
  renderWithProviders(<ReportQuestion week="2026-11-16" />, { session: "learner" });
  fireEvent.click(screen.getByRole("button", { name: question }));

  expect((await screen.findByRole("alert")).textContent).toBe("Trợ lý hỏi đáp báo cáo chưa được cấu hình model.");
  expect(screen.getByRole("group", { name: "Câu hỏi đã gửi" }).textContent).toBe(question);
  fireEvent.change(screen.getByLabelText("Câu hỏi"), { target: { value: "Câu hỏi mới chưa gửi" } });
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(request).toHaveBeenLastCalledWith(
    "/reports/ask",
    expect.objectContaining({
      body: JSON.stringify({ question, week_start: "2026-11-16" }),
    }),
  );
  expect(await screen.findByText("Mục tiêu hiện hành là band 7.")).toBeTruthy();
});

it("renders verified Markdown and GFM tables without model-controlled links, images, or HTML", async () => {
  vi.mocked(requestUc10).mockResolvedValueOnce({
    status: "answered",
    lines: ["Bản văn bản cũ"],
    markdown: [
      "🎯 **Band mục tiêu Overall (UC05):** **6.5**",
      "📝 **Điểm Writing đã công bố gần nhất:** **Chưa có**",
      "",
      "| Kỹ năng | Band |",
      "| --- | --- |",
      "| Writing | Chưa có |",
      "| Speaking | 6.0 |",
      "",
      "Sau bảng [Kế hoạch khác](https://example.test) ![Ảnh](https://example.test/pixel).",
      "",
      "<iframe src='https://example.test'></iframe>",
    ].join("\n"),
    evidence: [],
    links: [{ label: "Mở Kế hoạch", href: "/study" }],
  });
  renderWithProviders(<ReportQuestion week="2026-11-16" />, { session: "learner" });
  fireEvent.click(screen.getByRole("button", { name: "Mục tiêu điểm của tôi là bao nhiêu?" }));

  expect((await screen.findByText("Band mục tiêu Overall (UC05):")).tagName).toBe("STRONG");
  expect(screen.getByText("6.5").tagName).toBe("STRONG");
  expect(screen.getByText("Điểm Writing đã công bố gần nhất:").tagName).toBe("STRONG");
  expect(screen.getByRole("region", { name: "Bảng trong câu trả lời" }).tabIndex).toBe(0);
  expect(screen.getByRole("columnheader", { name: "Kỹ năng" })).toBeTruthy();
  expect(screen.getByRole("cell", { name: "6.0" })).toBeTruthy();
  expect(screen.getByText(/Sau bảng Kế hoạch khác/)).toBeTruthy();
  expect(screen.queryByText(/\*\*|Bản văn bản cũ|iframe/)).toBeNull();
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/study"]);
});

it("preserves extra data in malformed table rows", async () => {
  vi.mocked(requestUc10).mockResolvedValueOnce({
    status: "answered",
    lines: [],
    markdown: "| Kỹ năng | Band |\n| --- | --- |\n| Writing | 6.0 | AI ước lượng |",
    evidence: [],
  });
  renderWithProviders(<ReportQuestion week="2026-11-16" />, { session: "learner" });
  fireEvent.click(screen.getByRole("button", { name: "Mục tiêu điểm của tôi là bao nhiêu?" }));
  expect(await screen.findByText("Writing · 6.0 · AI ước lượng")).toBeTruthy();
  expect(screen.queryByRole("table")).toBeNull();
  expect(screen.queryByText(/\| ---/)).toBeNull();
});

it("keeps the original teacher question and uses the server offset for the next page", async () => {
  const question = "Cho tôi xem các bài Writing đã duyệt trong tuần đã chọn.";
  const request = vi.mocked(requestUc10);
  const page = { status: "answered", lines: ["Có 26 bài Writing đã duyệt."], evidence: [] };
  request.mockResolvedValueOnce({ ...page, next_offset: 25 }).mockResolvedValueOnce({
    ...page,
    next_offset: null,
    review_links: [{ submission_id: "bai-26", review_id: "duyet-26", reasons: [] }],
  });
  renderWithProviders(<ReportQuestion week="2026-11-16" teacher />, { session: "teacher" });
  fireEvent.click(screen.getByRole("button", { name: question }));
  const next = await screen.findByRole("button", { name: "Trang tiếp" });
  const sentQuestion = screen.getByRole("group", { name: "Câu hỏi đã gửi" });
  expect(sentQuestion.textContent).toBe(question);
  fireEvent.change(screen.getByLabelText("Câu hỏi"), { target: { value: "Câu hỏi mới" } });
  fireEvent.click(next);
  expect(request).toHaveBeenLastCalledWith(
    "/reports/ask",
    expect.objectContaining({
      body: JSON.stringify({ question, week_start: "2026-11-16", offset: 25 }),
    }),
  );
  expect((await screen.findByRole("link", { name: "Mở bài bai-26" })).getAttribute("href")).toBe(
    "/teacher/review/duyet-26",
  );
  expect(screen.getByRole("group", { name: "Câu hỏi đã gửi" })).toBe(sentQuestion);
  expect(sentQuestion.textContent).toBe(question);
  expect(screen.queryByRole("button", { name: "Trang tiếp" })).toBeNull();
});
