import { cleanup, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { FLAG_LABELS } from "../../design-system";
import { requestUc10 } from "../../services/reportingService";
import { renderWithProviders } from "../../test/render";
import type { LearnerSubmissionDetail } from "../../types/reporting";
import { LearnerSubmissionSummary } from "./ReportEvidence";

vi.mock("../../services/reportingService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/reportingService")>()),
  requestUc10: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const correction = {
  original: "The results shows an increase.",
  suggestion: "The results show an increase.",
  reason: "Chia động từ theo chủ ngữ số nhiều.",
  category: "grammar",
} as const;

const detail: LearnerSubmissionDetail = {
  skill: "writing",
  task_type: "task2",
  status: "published",
  score_source: "ai_estimate",
  overall_band: 6,
  submitted_at: "2026-11-19T07:00:00Z",
  content: { writing_input: { essay: correction.original } },
  criteria: { TR: 6, CC: 6, LR: 6, GRA: 6 },
  comments: { GRA: "Cần chú ý hòa hợp chủ ngữ và động từ." },
  selected_revision: 1,
  score_history: [{ revision: 1, overall_band: 6, score_source: "ai_estimate", published_at: "2026-11-19T08:00:00Z" }],
};

function renderDetail(response: LearnerSubmissionDetail) {
  vi.mocked(requestUc10).mockResolvedValueOnce(response);
  renderWithProviders(<LearnerSubmissionSummary id="writing_1" revision="1" refreshVersion={0} />, {
    route: "/reports?submission=writing_1&revision=1",
    session: "learner",
  });
}

it("renders the selected publication's verified Writing feedback and server word count", async () => {
  renderDetail({
    ...detail,
    word_count: 197,
    flags: Object.keys(FLAG_LABELS),
    corrections: [correction],
    feedback_status: "partial",
    model_fallback: true,
  });

  expect(await screen.findByText("197 từ · do hệ thống đếm khi chấm")).toBeTruthy();
  for (const label of Object.values(FLAG_LABELS)) expect(screen.getByText(label)).toBeTruthy();
  expect(screen.getByText("Cần chú ý hòa hợp chủ ngữ và động từ.")).toBeTruthy();
  expect(screen.getByText("Ngữ pháp · GRA")).toBeTruthy();
  expect(screen.getByText(correction.suggestion)).toBeTruthy();
  expect(screen.getByText(correction.reason)).toBeTruthy();
  expect(screen.getByText("Chấm bằng mô hình dự phòng.")).toBeTruthy();
  expect(screen.getByText("Điểm đã được kiểm định. Chỉ hiển thị các gợi ý sửa câu đã xác minh.")).toBeTruthy();
});

it("distinguishes missing legacy feedback from a stored empty corrections list", async () => {
  renderDetail({ ...detail, word_count: null, flags: null, corrections: null });

  expect(await screen.findByText("Lần chấm này chưa có số từ đã lưu.")).toBeTruthy();
  expect(screen.getByText("Lần chấm này chưa có dữ liệu gợi ý sửa câu đã lưu.")).toBeTruthy();
  expect(screen.queryByRole("list", { name: "Cờ cần lưu ý" })).toBeNull();
});

it("shows a stored word count and empty corrections without the optional notices", async () => {
  renderDetail({
    ...detail,
    word_count: 0,
    flags: [],
    corrections: [],
    feedback_status: "complete",
    model_fallback: false,
  });

  expect(await screen.findByText("0 từ · do hệ thống đếm khi chấm")).toBeTruthy();
  expect(screen.getByText("Chưa có gợi ý sửa câu đã xác minh.")).toBeTruthy();
  expect(screen.queryByText("Chấm bằng mô hình dự phòng.")).toBeNull();
  expect(screen.queryByText(/Chỉ hiển thị các gợi ý sửa câu/)).toBeNull();
});

it.each([
  { status: "pending_review", score_source: "ai_estimate", selected_revision: null },
  { status: "published", score_source: "teacher_approved", selected_revision: 1 },
] as const)("keeps the AI feedback off the $status / $score_source result", async (result) => {
  renderDetail({ ...detail, ...result, word_count: 197, flags: ["under_length"], corrections: [correction] });

  expect(await screen.findByRole("heading", { name: "Lịch sử điểm" })).toBeTruthy();
  expect(screen.queryByText(/do hệ thống đếm khi chấm/)).toBeNull();
  expect(screen.queryByRole("list", { name: "Cờ cần lưu ý" })).toBeNull();
  expect(screen.queryByRole("heading", { name: "Gợi ý sửa câu" })).toBeNull();
});
