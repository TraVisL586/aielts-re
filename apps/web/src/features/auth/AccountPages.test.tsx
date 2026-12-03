import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "../../test/render";
import { AccountRoute, LoginRoute } from "./AccountPages";

const MOTION_STORAGE_KEY = "aielts_motion_pref_v1";

vi.mock("../../services/reportingService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/reportingService")>()),
  requestUc10: vi.fn(async () => ({ status: "none" })),
}));

describe("LoginRoute & AccountRoute", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute("data-motion");
  });

  afterEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute("data-motion");
  });

  it("Login: hiển thị 2 cột với ACE + 3 lợi ích, nhìn theo ô focus và che mắt khi gõ mật khẩu", () => {
    const { container } = renderWithProviders(<LoginRoute />, { route: "/login", session: "guest" });

    expect(screen.getByRole("heading", { level: 2, name: "Học IELTS cùng ACE" })).toBeTruthy();
    const listItems = container.querySelectorAll("aside ul li");
    expect(listItems).toHaveLength(3);

    const mascot = container.querySelector("aside span[data-variant='ace']") as HTMLElement;
    expect(mascot).toBeTruthy();
    expect(mascot.getAttribute("data-gaze")).toBeNull();

    const usernameInput = screen.getByLabelText(/Tên đăng nhập/);
    const passwordInput = screen.getByLabelText(/Mật khẩu/);

    fireEvent.focus(usernameInput);
    expect(mascot.getAttribute("data-gaze")).toBe("look-mid");

    fireEvent.focus(passwordInput);
    expect(mascot.getAttribute("data-gaze")).toBe("cover");

    fireEvent.blur(passwordInput);
    expect(mascot.getAttribute("data-gaze")).toBeNull();

    // Chế độ đăng ký có thêm ô Tên hiển thị -> look-top
    fireEvent.click(screen.getByRole("button", { name: "Đăng ký học viên" }));
    fireEvent.focus(screen.getByLabelText(/Tên hiển thị/));
    expect(mascot.getAttribute("data-gaze")).toBe("look-top");
  });

  it("Login: mở thẳng chế độ đăng ký với ?mode=register và xóa mode khi chuyển về đăng nhập", () => {
    const { router } = renderWithProviders(<LoginRoute />, {
      route: "/login?mode=register&next=%2Fstudy%3Fsection%3Dgoal",
      session: "guest",
    });

    expect(screen.getByLabelText(/Tên hiển thị/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Quay lại đăng nhập" }));
    expect(screen.queryByLabelText(/Tên hiển thị/)).toBeNull();
    expect(router.state.location.search).not.toContain("mode=register");
  });

  it("Account: công tắc Hiệu ứng chuyển động cập nhật useMotion() và <html data-motion>", () => {
    renderWithProviders(<AccountRoute />, { route: "/account", session: "learner" });

    const reduceRadio = screen.getByRole("radio", { name: "Giảm" });
    const fullRadio = screen.getByRole("radio", { name: "Đầy đủ" });
    const systemRadio = screen.getByRole("radio", { name: "Theo hệ thống" });

    fireEvent.click(reduceRadio);
    expect(document.documentElement.getAttribute("data-motion")).toBe("reduce");
    expect(window.localStorage.getItem(MOTION_STORAGE_KEY)).toBe("reduce");
    expect(screen.getByText(/Hub dùng bản nhẹ 2D/)).toBeTruthy();

    fireEvent.click(fullRadio);
    expect(document.documentElement.getAttribute("data-motion")).toBe("full");
    expect(window.localStorage.getItem(MOTION_STORAGE_KEY)).toBe("full");

    fireEvent.click(systemRadio);
    expect(document.documentElement.getAttribute("data-motion")).toBeNull();
    expect(window.localStorage.getItem(MOTION_STORAGE_KEY)).toBeNull();
  });
});
