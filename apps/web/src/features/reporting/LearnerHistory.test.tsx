import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { requestUc10 } from "../../services/reportingService";
import { renderWithProviders } from "../../test/render";
import { LearnerHistory } from "./LearnerHistory";

vi.mock("../../services/reportingService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/reportingService")>()),
  requestUc10: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it("uses the URL skill in the first request and resets pagination when the filter changes", async () => {
  const request = vi.mocked(requestUc10).mockResolvedValue({ items: [], next_cursor: 20 });
  const { router } = renderWithProviders(<LearnerHistory refreshVersion={0} anchorReady />, {
    route: "/reports?week=2026-11-16&history=writing",
    session: "learner",
  });

  await screen.findByText("Chưa có bài phù hợp với bộ lọc.");
  expect(screen.getByRole("button", { name: "Writing", pressed: true })).toBeTruthy();
  expect(request.mock.calls.map(([path]) => path)).toEqual(["/reports/submissions?skill=writing&cursor=0"]);

  fireEvent.click(screen.getByRole("button", { name: "Trang tiếp" }));
  await waitFor(() => expect(request.mock.lastCall?.[0]).toBe("/reports/submissions?skill=writing&cursor=20"));
  fireEvent.click(screen.getByRole("button", { name: "Speaking" }));
  await waitFor(() => expect(request.mock.lastCall?.[0]).toBe("/reports/submissions?skill=speaking&cursor=0"));
  expect(router.state.location.search).toBe("?week=2026-11-16&history=speaking");
  expect(screen.queryByRole("button", { name: "Trang đầu" })).toBeNull();
});

it("uses All for an unsupported history filter", async () => {
  const request = vi.mocked(requestUc10).mockResolvedValue({ items: [], next_cursor: null });
  renderWithProviders(<LearnerHistory refreshVersion={0} anchorReady />, {
    route: "/reports?history=invalid",
    session: "learner",
  });

  await screen.findByText("Chưa có bài phù hợp với bộ lọc.");
  expect(screen.getByRole("button", { name: "Tất cả", pressed: true })).toBeTruthy();
  expect(request.mock.calls.map(([path]) => path)).toEqual(["/reports/submissions?cursor=0"]);
});
