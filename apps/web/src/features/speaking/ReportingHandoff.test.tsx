import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ReportingHandoff } from "./ReportingHandoff";

const mockApi = vi.hoisted(() => ({
  reportClasses: vi.fn(),
  publishReport: vi.fn(),
}));

vi.mock("../../services/speakingService", () => ({
  speakingApi: mockApi,
}));

describe("ReportingHandoff — gửi bài Speaking vào UC10", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("cho phép học viên chưa xếp lớp lưu báo cáo và gửi giáo viên duyệt trên chế độ không lớp", async () => {
    mockApi.reportClasses.mockResolvedValue({
      classes: [],
      review_available: true,
      class_required: false,
    });
    mockApi.publishReport.mockResolvedValue({ submission_id: "spk_run_01" });

    render(
      <MemoryRouter>
        <ReportingHandoff runId="run_01" />
      </MemoryRouter>,
    );

    const reviewToggle = await screen.findByRole("checkbox", { name: "Yêu cầu giáo viên duyệt" });
    expect(screen.queryByText("Bạn chưa được xếp lớp.")).toBeNull();
    fireEvent.click(reviewToggle);
    fireEvent.click(screen.getByRole("button", { name: "Lưu vào báo cáo tiến độ" }));

    await waitFor(() => expect(mockApi.publishReport).toHaveBeenCalledWith("run_01", null, true));
    expect((await screen.findByRole("status")).textContent).toContain("Đã gửi giáo viên duyệt.");
  });

  it("vẫn yêu cầu xếp lớp khi backend trả về chế độ bắt buộc lớp", async () => {
    mockApi.reportClasses.mockResolvedValue({
      classes: [],
      review_available: false,
    });

    render(
      <MemoryRouter>
        <ReportingHandoff runId="run_02" />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Bạn chưa được xếp lớp.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Lưu vào báo cáo tiến độ" })).toBeNull();
  });
});
