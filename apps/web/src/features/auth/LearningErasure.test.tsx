import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearClientLearningStorage } from "./clearClientLearningStorage";
import { LearningErasure } from "./LearningErasure";

const mockRequestUc10 = vi.hoisted(() => vi.fn());
const mockDeleteRoomRecordingsByOwner = vi.hoisted(() => vi.fn());
const mockUpdate = vi.hoisted(() => vi.fn());

vi.mock("../../services/reportingService", () => ({
  requestUc10: mockRequestUc10,
  reportingMessage: (error: unknown) => (error instanceof Error ? error.message : "Lỗi"),
}));

vi.mock("../../services/speakingRoomStorage", () => ({
  deleteRoomRecordingsByOwner: mockDeleteRoomRecordingsByOwner,
}));

vi.mock("./session", () => ({
  useAccountSession: () => ({
    session: {
      status: "learner" as const,
      identity: { displayName: "Học viên thử", actorId: "learner-42" },
    },
    error: "",
    reload: vi.fn(),
    update: mockUpdate,
  }),
}));

describe("LearningErasure & clearClientLearningStorage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    mockDeleteRoomRecordingsByOwner.mockResolvedValue(undefined);
  });

  it("xóa bản thu IndexedDB theo actorId cùng localStorage/sessionStorage khi xác nhận Xóa lịch sử học tập", async () => {
    mockRequestUc10
      .mockResolvedValueOnce({ status: "none" })
      .mockResolvedValueOnce({ status: "pending", receipt: "ER-001" });

    window.localStorage.setItem("aielts.speaking.session.v1", "token");
    window.sessionStorage.setItem("aielts.study.draft", "draft");

    render(<LearningErasure />);

    const passwordInput = await screen.findByLabelText(/Mật khẩu để xác nhận xóa/);
    fireEvent.change(passwordInput, { target: { value: "secret123" } });
    fireEvent.click(screen.getByRole("button", { name: "Xóa lịch sử học tập" }));

    const confirmInput = screen.getByRole("textbox");
    fireEvent.change(confirmInput, { target: { value: "XÓA" } });
    fireEvent.click(screen.getByRole("button", { name: "Gửi yêu cầu xóa" }));

    await waitFor(() => expect(mockDeleteRoomRecordingsByOwner).toHaveBeenCalledWith("learner-42"));
    expect(window.localStorage.getItem("aielts.speaking.session.v1")).toBeNull();
    expect(window.sessionStorage.getItem("aielts.study.draft")).toBeNull();
    expect(mockUpdate).toHaveBeenCalledWith(null);
  });

  it("clearClientLearningStorage không xóa IndexedDB khi đăng xuất thường", async () => {
    window.localStorage.setItem("aielts.speaking.session.v1", "token");
    await clearClientLearningStorage();
    expect(window.localStorage.getItem("aielts.speaking.session.v1")).toBeNull();
    expect(mockDeleteRoomRecordingsByOwner).not.toHaveBeenCalled();
  });

  it("báo lỗi và giữ nút thử lại khi xóa bản thu IndexedDB thất bại trước khi đăng xuất", async () => {
    mockRequestUc10
      .mockResolvedValueOnce({ status: "none" })
      .mockResolvedValueOnce({ status: "pending", receipt: "ER-002" });
    mockDeleteRoomRecordingsByOwner
      .mockRejectedValueOnce(new Error("IndexedDB locked"))
      .mockResolvedValueOnce(undefined);

    render(<LearningErasure />);

    const passwordInput = await screen.findByLabelText(/Mật khẩu để xác nhận xóa/);
    fireEvent.change(passwordInput, { target: { value: "secret123" } });
    fireEvent.click(screen.getByRole("button", { name: "Xóa lịch sử học tập" }));

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "XÓA" } });
    fireEvent.click(screen.getByRole("button", { name: "Gửi yêu cầu xóa" }));

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(mockUpdate).not.toHaveBeenCalled();

    const retryButton = screen.getByRole("button", { name: "Thử xóa lại bản thu trên thiết bị" });
    fireEvent.click(retryButton);

    await waitFor(() => expect(mockDeleteRoomRecordingsByOwner).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith(null));
    expect(window.localStorage.getItem("aielts.speaking.pending_device_erasure.v1")).toBeNull();
  });

  it("giữ đánh dấu chưa xóa bản thu thiết bị qua tải lại trang hoặc đăng nhập lại", async () => {
    mockRequestUc10
      .mockResolvedValueOnce({ status: "none" })
      .mockResolvedValueOnce({ status: "pending", receipt: "ER-003" })
      .mockResolvedValueOnce({ status: "pending", receipt: "ER-003" });
    mockDeleteRoomRecordingsByOwner
      .mockRejectedValueOnce(new Error("IndexedDB locked"))
      .mockResolvedValueOnce(undefined);

    const first = render(<LearningErasure />);
    const passwordInput = await screen.findByLabelText(/Mật khẩu để xác nhận xóa/);
    fireEvent.change(passwordInput, { target: { value: "secret123" } });
    fireEvent.click(screen.getByRole("button", { name: "Xóa lịch sử học tập" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "XÓA" } });
    fireEvent.click(screen.getByRole("button", { name: "Gửi yêu cầu xóa" }));

    expect(await screen.findByRole("button", { name: "Thử xóa lại bản thu trên thiết bị" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Vẫn đăng xuất" }));
    expect(mockUpdate).toHaveBeenCalledWith(null);
    first.unmount();

    // Sau tải lại trang hoặc đăng nhập lại bằng cùng tài khoản -> nút thử lại vẫn hiện cho tới khi xóa sạch IndexedDB
    render(<LearningErasure />);
    const retryAfterReload = await screen.findByRole("button", { name: "Thử xóa lại bản thu trên thiết bị" });
    fireEvent.click(retryAfterReload);

    await waitFor(() => expect(mockDeleteRoomRecordingsByOwner).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Đã xóa bản thu lưu tạm trên thiết bị.")).toBeTruthy();
    expect(window.localStorage.getItem("aielts.speaking.pending_device_erasure.v1")).toBeNull();
  });
});
