import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { studyApi, StudyApiError, type Plan, type StudySnapshot } from "../../services/studyService";
import { renderWithProviders } from "../../test/render";
import { StudyProposalRoute } from "./StudyProposalRoute";

vi.mock("../../services/studyService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/studyService")>()),
  studyApi: vi.fn(),
}));

const api = vi.mocked(studyApi);

const proposedPlan: Plan = {
  id: "prop_1",
  status: "proposed",
  needs_review: false,
  reason: "Cập nhật theo bài Writing mới.",
  priorities: ["mem_1"],
  activities: [
    {
      id: "act_1",
      date: "2026-11-18",
      week: "2026-11-16",
      minutes: 25,
      title: "Sửa lỗi mạo từ",
      link: "/writing",
      status: "planned",
      memory_id: "mem_1",
    },
  ],
};

const baseSnapshot: StudySnapshot = {
  revision: 4,
  context: 1,
  goal: { target_band: 6.5, exam_date: "2026-12-20", weekly_minutes: 180 },
  memories: [],
  plans: [proposedPlan],
  ledger: [],
  pending_sources: 0,
  today: "2026-11-16",
  disclaimer: "Chỉ tham khảo luyện tập",
};

beforeEach(() => {
  api.mockReset();
});
afterEach(cleanup);

describe("StudyProposalRoute", () => {
  it("approves proposal and navigates back to /study", async () => {
    api.mockImplementation(async (path = "") => {
      if (path === "/plans/prop_1/decision") {
        return {
          ...baseSnapshot,
          revision: 5,
          plans: [{ ...proposedPlan, status: "applied" }],
        } as never;
      }
      return baseSnapshot as never;
    });

    renderWithProviders(<StudyProposalRoute />, {
      route: "/study/proposals/prop_1",
      path: "/study/proposals/:proposalId",
      session: "learner",
      extraRoutes: [{ path: "/study", element: <div data-testid="study-landing">Study Home</div> }],
    });

    fireEvent.click(await screen.findByRole("button", { name: "Áp dụng kế hoạch này" }));
    expect(await screen.findByTestId("study-landing")).toBeTruthy();
    expect(
      api.mock.calls.some(([p, b]) => p === "/plans/prop_1/decision" && (b as { action: string }).action === "approve"),
    ).toBe(true);
  });

  it("allows reject with empty reason without fabricating dummy text and shows 422 error directly on Field", async () => {
    api.mockImplementation(async (path = "") => {
      if (path === "/plans/prop_1/decision") {
        throw new StudyApiError("Cần nhập lý do từ chối trên bản backend cũ.", "VALIDATION_ERROR", 422, false);
      }
      return baseSnapshot as never;
    });

    renderWithProviders(<StudyProposalRoute />, {
      route: "/study/proposals/prop_1",
      path: "/study/proposals/:proposalId",
      session: "learner",
    });

    fireEvent.click(await screen.findByRole("button", { name: "Từ chối đề xuất" }));

    await waitFor(() => {
      const rejectCall = api.mock.calls.find(([p]) => p === "/plans/prop_1/decision");
      expect(rejectCall).toBeTruthy();
      expect((rejectCall?.[1] as { reason?: string }).reason).toBeUndefined();
    });
    expect(await screen.findByText("Cần nhập lý do từ chối trên bản backend cũ.")).toBeTruthy();
  });

  it("shows read-only view for an already decided proposal and refreshes stale proposals", async () => {
    api.mockResolvedValue({
      ...baseSnapshot,
      plans: [
        { ...proposedPlan, status: "rejected", reason_rejected: "Bận tuần này", decided_at: "2026-11-16T08:00:00Z" },
      ],
    } as never);

    renderWithProviders(<StudyProposalRoute />, {
      route: "/study/proposals/prop_1",
      path: "/study/proposals/:proposalId",
      session: "learner",
    });

    expect(await screen.findByText(/ĐỀ XUẤT ĐÃ QUYẾT ĐỊNH · CHỈ XEM/)).toBeTruthy();
    expect(screen.getByText(/Bận tuần này/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Áp dụng kế hoạch này" })).toBeNull();
  });

  it("renders EmptyState for missing proposalId and ErrorState for 409 PENDING_ERASURE", async () => {
    api.mockResolvedValueOnce(baseSnapshot as never);
    renderWithProviders(<StudyProposalRoute />, {
      route: "/study/proposals/nonexistent",
      path: "/study/proposals/:proposalId",
      session: "learner",
    });
    expect(await screen.findByRole("heading", { name: "Không tìm thấy đề xuất" })).toBeTruthy();
    cleanup();

    api.mockRejectedValueOnce(new StudyApiError("Đang chờ xóa.", "PENDING_ERASURE", 409, false));
    renderWithProviders(<StudyProposalRoute />, {
      route: "/study/proposals/prop_1",
      path: "/study/proposals/:proposalId",
      session: "learner",
    });
    expect(await screen.findByRole("heading", { name: "Tài khoản đang chờ xóa dữ liệu" })).toBeTruthy();
  });
});
