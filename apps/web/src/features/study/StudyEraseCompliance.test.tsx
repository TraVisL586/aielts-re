import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { studyApi, type StudySnapshot } from "../../services/studyService";
import { renderWithProviders } from "../../test/render";
import { StudyRoute } from "./StudyRoute";

vi.mock("../../services/studyService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/studyService")>()),
  studyApi: vi.fn(),
}));
vi.mock("./StudySuggestions", () => ({ StudySuggestions: () => null }));
vi.mock("./StudySrsStatus", () => ({ StudySrsStatus: () => null }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("UC05 whole-profile data erasure", () => {
  it("requires typing XOA and explicit confirmation before erasing whole study profile", async () => {
    const snapshot: StudySnapshot = {
      revision: 3,
      context: 1,
      goal: { target_band: 6.5, exam_date: "2027-01-01", weekly_minutes: 180 },
      memories: [],
      plans: [],
      ledger: [],
      pending_sources: 0,
      today: "2026-11-16",
      disclaimer: "Điểm ước lượng chỉ để luyện tập",
    };
    vi.mocked(studyApi).mockResolvedValue(snapshot as never);
    renderWithProviders(<StudyRoute />, { route: "/study", path: "/study", session: "learner" });

    fireEvent.click(await screen.findByText("Dữ liệu & quyền riêng tư"));
    fireEvent.click(screen.getByRole("button", { name: "Xoá toàn bộ dữ liệu học tập" }));

    const confirmBtn = (await screen.findByRole("button", { name: "Xác nhận xoá vĩnh viễn" })) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);

    const checkbox = screen.getByLabelText(/Xoá kèm toàn bộ sổ tay từ vựng/);
    fireEvent.click(checkbox);
    fireEvent.change(screen.getByLabelText(/Gõ "XOA" để xác nhận/), { target: { value: "XOA" } });
    expect(confirmBtn.disabled).toBe(false);
    fireEvent.click(confirmBtn);

    await waitFor(() =>
      expect(
        vi
          .mocked(studyApi)
          .mock.calls.some(
            ([path, body]) =>
              path === "/learner-data/erase" &&
              (body as { confirm?: string; include_vocabulary?: boolean }).confirm === "ERASE_MY_STUDY_DATA" &&
              (body as { include_vocabulary?: boolean }).include_vocabulary === true,
          ),
      ).toBe(true),
    );
  });
});
