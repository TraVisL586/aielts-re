import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { studyApi } from "../../services/studyService";
import { renderWithProviders } from "../../test/render";
import { StudySrsStatus, type SrsStatus } from "./StudySrsStatus";

vi.mock("../../services/studyService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/studyService")>()),
  studyApi: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const empty: SrsStatus = {
  total_cards: 0,
  active_cards: 0,
  paused_cards: 0,
  due_cards: 0,
  next_due_date: null,
  due_not_in_plan: 0,
  sessions: [],
  plan_needs_review: false,
};

function view(data: SrsStatus) {
  vi.mocked(studyApi).mockResolvedValue(data as never);
  const onWeek = vi.fn();
  const onPropose = vi.fn();
  renderWithProviders(
    <StudySrsStatus revision={1} week="2026-11-09" busy={false} onWeek={onWeek} onPropose={onPropose} />,
  );
  return { onWeek, onPropose };
}

describe("SRS presence on the roadmap", () => {
  it("explains an empty notebook and gives the correct next step without making up a node", async () => {
    view(empty);
    expect(await screen.findByText("Chưa có thẻ trong sổ tay")).toBeTruthy();
    fireEvent.click(screen.getByText("Từ vựng · SRS"));
    expect(screen.getByRole("link", { name: "Thêm từ vào sổ tay" }).getAttribute("href")).toBe("/vocabulary");
    expect(screen.queryByRole("link", { name: "Mở buổi ôn" })).toBeNull();
  });

  it("exposes the exact linked SRS lesson and its week without auto-applying a proposal", async () => {
    const actions = view({
      ...empty,
      total_cards: 3,
      active_cards: 3,
      due_cards: 2,
      sessions: [
        {
          id: "srs-node",
          date: "2026-11-17",
          week: "2026-11-16",
          title: "Ôn cách quãng",
          status: "planned",
          card_count: 3,
        },
      ],
    });
    fireEvent.click(await screen.findByText("Từ vựng · SRS"));
    expect(screen.getByRole("link", { name: "Mở buổi ôn" }).getAttribute("href")).toBe("/study/learn/srs-node");
    fireEvent.click(screen.getByRole("button", { name: "Xem tuần này" }));
    expect(actions.onWeek).toHaveBeenCalledWith("2026-11-16");
    expect(actions.onPropose).not.toHaveBeenCalled();
  });

  it("requires a deliberate proposal action when due cards are outside the accepted plan", async () => {
    const { onPropose } = view({ ...empty, total_cards: 2, active_cards: 2, due_cards: 2, due_not_in_plan: 2 });
    fireEvent.click(await screen.findByText("Từ vựng · SRS"));
    expect(onPropose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Chuẩn bị đề xuất có lịch SRS" }));
    expect(onPropose).toHaveBeenCalledOnce();
  });

  it("shows an SRS read failure separately and allows retry without hiding Writing", async () => {
    vi.mocked(studyApi)
      .mockRejectedValueOnce(new Error("Lỗi đọc SRS"))
      .mockResolvedValueOnce({ ...empty, total_cards: 1, active_cards: 1 } as never);
    renderWithProviders(
      <StudySrsStatus revision={1} week="2026-11-09" busy={false} onWeek={vi.fn()} onPropose={vi.fn()} />,
    );
    expect(await screen.findByText(/Chưa đọc được lịch SRS/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại lịch SRS" }));
    await waitFor(() => expect(screen.getByText("Từ vựng · SRS")).toBeTruthy());
  });
});
