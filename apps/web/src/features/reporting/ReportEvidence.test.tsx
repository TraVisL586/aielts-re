import { cleanup, fireEvent, screen } from "@testing-library/react";
import { useSearchParams } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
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

const scoreHistory: LearnerSubmissionDetail["score_history"] = [
  { revision: 2, overall_band: 6.5, score_source: "teacher_approved", published_at: "2026-11-20T08:00:00Z" },
  { revision: 1, overall_band: 6, score_source: "ai_estimate", published_at: "2026-11-19T08:00:00Z" },
  { revision: 3, overall_band: 7, score_source: "teacher_approved", published_at: "2026-11-21T08:00:00Z" },
];

const detail = {
  skill: "writing",
  task_type: "task2",
  submitted_at: "2026-11-19T07:00:00Z",
  status: "published",
  content: null,
  criteria: null,
  comments: null,
  selected_revision: 1,
  score_history: scoreHistory,
} as const;

function ReportDetail() {
  const [params] = useSearchParams();
  return <LearnerSubmissionSummary id="writing_1" revision={params.get("revision") ?? undefined} refreshVersion={0} />;
}

it("keeps the linked source revision selected until the learner opens the latest publication", async () => {
  const request = vi.mocked(requestUc10);
  request
    .mockResolvedValueOnce({ ...detail, content: { answer: "Nội dung lần chấm nguồn." } })
    .mockResolvedValueOnce({ ...detail, selected_revision: 3, content: { answer: "Nội dung lần chấm mới nhất." } });
  renderWithProviders(<ReportDetail />, {
    route: "/reports?week=2026-11-16&submission=writing_1&revision=1",
    session: "learner",
  });

  const latest = await screen.findByRole("link", { name: "Xem lần chấm mới nhất" });
  expect(screen.getByText("Bạn đang xem lần chấm 1. Đã có lần chấm mới hơn.")).toBeTruthy();
  expect(screen.getByText("Nội dung lần chấm nguồn.")).toBeTruthy();
  expect(screen.getByRole("link", { name: /^Lần chấm 1/ }).getAttribute("aria-current")).toBe("true");
  expect(request.mock.calls.map(([path]) => path)).toEqual(["/submissions/writing_1/detail?revision=1"]);
  expect(latest.getAttribute("href")).toBe("/reports?week=2026-11-16&submission=writing_1&revision=3");

  fireEvent.click(latest);
  expect(await screen.findByText("Nội dung lần chấm mới nhất.")).toBeTruthy();
  expect(screen.getByRole("link", { name: /^Lần chấm 3/ }).getAttribute("aria-current")).toBe("true");
  expect(screen.queryByRole("link", { name: "Xem lần chấm mới nhất" })).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Kết quả bài writing_1" }));
});

it("does not offer a revision while no score has been published", async () => {
  vi.mocked(requestUc10).mockResolvedValueOnce({
    ...detail,
    selected_revision: null,
    score_history: [],
    status: "pending_review",
  });
  renderWithProviders(<ReportDetail />, { route: "/reports?submission=writing_1", session: "learner" });

  expect(await screen.findByText("Chưa có lần công bố điểm.")).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Xem lần chấm mới nhất" })).toBeNull();
});
