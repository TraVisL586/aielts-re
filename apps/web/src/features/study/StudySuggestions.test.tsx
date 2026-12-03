import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { studyApi } from "../../services/studyService";
import { renderWithProviders } from "../../test/render";
import { StudySuggestions } from "./StudySuggestions";

vi.mock("../../services/studyService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/studyService")>()),
  studyApi: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("study suggestions", () => {
  it("saves an unattempted resource without applying or starting a future plan", async () => {
    const changed = vi.fn();
    vi.mocked(studyApi).mockImplementation(async (path = "") => {
      if (path === "/suggestions") {
        return {
          suggestions: [{ id: "urban-transport", title: "Bài chưa làm", kind: "resource", reason: "Có thể để dành" }],
        } as never;
      }
      if (path === "/resources/urban-transport") return { activity_id: "a", href: "/study/learn/a" } as never;
      return { revision: 4 } as never;
    });
    renderWithProviders(<StudySuggestions onChanged={changed} />);
    await screen.findByText("Bài chưa làm");
    fireEvent.click(screen.getByText("Tiếp tục & bài gợi ý"));
    fireEvent.click(screen.getByText("Để dành cho kế hoạch"));
    await waitFor(() => expect(changed).toHaveBeenCalled());
    expect(vi.mocked(studyApi).mock.calls.some((c) => c[0] === "/resources/urban-transport")).toBe(true);
    expect(vi.mocked(studyApi).mock.calls.some((c) => c[0]?.includes("/decision"))).toBe(false);
  });

  it("supports initiallyOpen from section=suggestions navigation", async () => {
    vi.mocked(studyApi).mockResolvedValue({
      suggestions: [
        { id: "s1", title: "Bài gợi ý mở sẵn", kind: "resume", href: "/study/learn/s1", reason: "Đang dở" },
      ],
    } as never);
    renderWithProviders(<StudySuggestions onChanged={vi.fn()} initiallyOpen />);
    const details = (await screen.findByText("Bài gợi ý mở sẵn")).closest("details");
    expect(details?.open).toBe(true);
    expect(screen.getByRole("link", { name: "Tiếp tục học" }).getAttribute("href")).toBe("/study/learn/s1");
  });

  it("does not hide the applied route if suggestions fail to load", async () => {
    vi.mocked(studyApi).mockRejectedValue(new Error("Offline"));
    renderWithProviders(<StudySuggestions onChanged={() => {}} />);
    await waitFor(() => expect(studyApi).toHaveBeenCalled());
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
