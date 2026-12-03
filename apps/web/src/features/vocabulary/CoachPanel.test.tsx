import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { MotionProvider } from "../../design-system";
import { SessionProvider } from "../auth";
import { vocabApi } from "../../services/vocabularyService";
import { renderWithProviders } from "../../test/render";
import { CoachPanel } from "./CoachPanel";

vi.mock("../../services/vocabularyService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/vocabularyService")>()),
  vocabApi: vi.fn(),
}));
const api = vi.mocked(vocabApi);
const proposal = {
  sense_id: "address.deal",
  word: "address",
  definition_vi: "giải quyết",
  topic: "Society",
  reason: "Hữu ích.",
  reviewed: true,
};

describe("CoachPanel", () => {
  beforeEach(() => {
    api.mockReset();
  });
  afterEach(cleanup);

  it.each(["partial", "completed"])("does not combine an old %s result with a failed new run", async (status) => {
    api.mockImplementation(async (path) => {
      if (path === "/coach/runs/pending") return { run: null } as never;
      return {
        run_id: "old",
        status,
        message: "Kết quả của lượt cũ",
        saved: [],
      } as never;
    });
    renderWithProviders(<CoachPanel onFinished={async () => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Gợi ý cho tôi" }));
    await screen.findByText("Kết quả của lượt cũ");
    api.mockRejectedValue(new Error("Lượt mới chưa sẵn sàng"));
    fireEvent.click(screen.getByRole("button", { name: "Gợi ý cho tôi" }));
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Lượt mới chưa sẵn sàng");
    expect(screen.queryByText("Kết quả của lượt cũ")).toBeNull();
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("caps Writing input at the API limit and returns the approval token", async () => {
    api.mockResolvedValue({
      run_id: "r1",
      approval_id: "round1",
      status: "waiting_approval",
      proposals: [proposal],
    });
    renderWithProviders(
      <CoachPanel
        issues={Array.from({ length: 25 }, () => ({
          type: "spelling",
          original: "a",
          target: "b",
          sentence: "c",
        }))}
        onFinished={async () => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Gợi ý cho tôi" }));
    await screen.findByRole("checkbox");
    expect((api.mock.calls[0][1] as { issues: unknown[] }).issues).toHaveLength(20);
    fireEvent.click(screen.getByRole("button", { name: "Bỏ qua đề xuất" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith("/coach/runs/r1/resume", {
        decisions: { "address.deal": "reject" },
        approval_id: "round1",
      }),
    );
  });

  it("reopens a proposal still waiting after a reload", async () => {
    api.mockResolvedValue({
      run: { run_id: "r1", status: "waiting_approval", proposals: [proposal] },
    });
    renderWithProviders(<CoachPanel onFinished={async () => {}} />);
    expect(await screen.findByRole("checkbox")).toBeTruthy();
    expect(api).toHaveBeenCalledWith("/coach/runs/pending");
  });

  it("stays ready when nothing is waiting or the check fails", async () => {
    api.mockRejectedValue(new Error("offline"));
    renderWithProviders(<CoachPanel onFinished={async () => {}} />);
    await waitFor(() => expect(api).toHaveBeenCalled());
    expect(screen.getByRole("button", { name: "Gợi ý cho tôi" })).toBeTruthy();
  });

  it("does not show an old proposal on a panel opened from an essay", () => {
    renderWithProviders(
      <CoachPanel
        issues={[{ type: "spelling", original: "a", target: "b", sentence: "c" }]}
        onFinished={async () => {}}
      />,
    );
    expect(api).not.toHaveBeenCalled();
  });

  it("preserves a selection when Writing rerenders equivalent issue data", async () => {
    api.mockResolvedValue({
      run_id: "r1",
      status: "waiting_approval",
      proposals: [proposal],
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MemoryRouter>
        <MotionProvider>
          <SessionProvider initial={{ status: "learner", identity: { displayName: "An" } }}>{children}</SessionProvider>
        </MotionProvider>
      </MemoryRouter>
    );
    const issue = { type: "spelling", original: "a", target: "b", sentence: "c" };
    const { rerender } = render(<CoachPanel issues={[issue]} onFinished={async () => {}} />, { wrapper });
    fireEvent.click(screen.getByRole("button", { name: "Gợi ý cho tôi" }));
    fireEvent.click(await screen.findByRole("checkbox"));
    rerender(<CoachPanel issues={[{ ...issue }]} onFinished={async () => {}} />);
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole("button", { name: "Lưu 1 nghĩa đã chọn" })).toBeTruthy();
    expect(api.mock.calls.filter(([path]) => path === "/coach/runs")).toHaveLength(1);
  });
});
