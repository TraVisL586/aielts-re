import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http } from "../../services/http";
import { renderWithProviders } from "../../test/render";
import { StudyDemoPanel } from "./StudyDemoPanel";

vi.mock("../../services/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../services/http")>();
  return {
    ...actual,
    http: {
      get: vi.fn(),
      post: vi.fn(),
    },
  };
});

const catalog = {
  selected: "mixed",
  notice: "Dữ liệu giả lập",
  scenarios: [
    {
      id: "mixed",
      label: "Tiến độ tổng hợp",
      group: "Lộ trình",
      description: "Đang làm và đã xong",
      try_this: "Mở một node",
    },
    {
      id: "error-load",
      label: "Lỗi tải mô phỏng",
      group: "Lỗi",
      description: "GET trả 503",
      try_this: "Đổi kịch bản để khôi phục",
    },
  ],
};

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

function openPanel() {
  fireEvent.click(screen.getByRole("button", { name: /Dữ liệu mẫu/ }));
}

describe("StudyDemoPanel", () => {
  it("renders nothing and skips demo requests when VITE_DEMO_DATA is disabled", () => {
    const { container } = renderWithProviders(<StudyDemoPanel />);
    expect(container.textContent).toBe("");
    expect(http.get).not.toHaveBeenCalled();
  });

  it("shows DemoDataNotice and previews scenario instructions without posting when VITE_DEMO_DATA=true", async () => {
    vi.stubEnv("VITE_DEMO_DATA", "true");
    vi.mocked(http.get).mockResolvedValue(catalog as never);
    renderWithProviders(<StudyDemoPanel />);
    expect(await screen.findByRole("note")).toBeTruthy();

    openPanel();
    const select = await screen.findByLabelText("Kịch bản kiểm thử");
    fireEvent.change(select, { target: { value: "error-load" } });
    expect(screen.getByText("GET trả 503")).toBeTruthy();
    expect(http.post).not.toHaveBeenCalled();
  });

  it("can recover the controls even when the initial catalog call fails", async () => {
    vi.stubEnv("VITE_DEMO_DATA", "true");
    vi.mocked(http.get)
      .mockRejectedValueOnce(new Error("Mất kết nối"))
      .mockResolvedValueOnce(catalog as never);
    renderWithProviders(<StudyDemoPanel />);
    openPanel();
    fireEvent.click(await screen.findByText("Thử kết nối lại"));
    expect(await screen.findByLabelText("Kịch bản kiểm thử")).toBeTruthy();
  });

  it("requires ConfirmDialog confirmation before resetting scenario data", async () => {
    vi.stubEnv("VITE_DEMO_DATA", "true");
    vi.mocked(http.get).mockResolvedValue(catalog as never);
    renderWithProviders(<StudyDemoPanel />);
    openPanel();
    fireEvent.click(await screen.findByRole("button", { name: "Khôi phục kịch bản đang dùng" }));
    const confirmDialog = await screen.findByRole("dialog", { name: "Khôi phục kịch bản đang dùng?" });
    fireEvent.click(within(confirmDialog).getByRole("button", { name: "Hủy" }));
    expect(http.post).not.toHaveBeenCalled();
  });

  it("closes the modal dialog cleanly", async () => {
    vi.stubEnv("VITE_DEMO_DATA", "true");
    vi.mocked(http.get).mockResolvedValue(catalog as never);
    renderWithProviders(<StudyDemoPanel />);
    expect(screen.queryByRole("dialog")).toBeNull();
    openPanel();
    expect(screen.getByRole("dialog", { name: "Bộ dữ liệu mẫu cho lộ trình học" })).toBeTruthy();
    await screen.findByLabelText("Kịch bản kiểm thử");
    fireEvent.click(screen.getByRole("button", { name: "Đóng bộ dữ liệu mẫu" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
