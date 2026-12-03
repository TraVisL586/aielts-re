import { act, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse } from "../../tests/fixtures/http";
import { MotionProvider } from "../design-system";
import { SessionProvider } from "../features/auth";
import { toSession } from "../test/render";
import { useFocusMode } from "./providers";
import { routes } from "./routes";

afterEach(() => vi.unstubAllGlobals());

function renderApp(path: string, session: "guest" | "learner" | "teacher" = "guest") {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <MotionProvider>
      <SessionProvider initial={toSession(session)}>
        <RouterProvider router={router} />
      </SessionProvider>
    </MotionProvider>,
  );
  return router;
}

const shellVariant = () => document.querySelector(".ds-spatial")?.getAttribute("data-variant");

describe("bảng route và shell", () => {
  it("Hub ở / dùng shell immersive", async () => {
    renderApp("/");
    expect(await screen.findByRole("heading", { level: 1, name: /luyện thi IELTS Academic cùng ACE/ })).toBeTruthy();
    expect(shellVariant()).toBe("immersive");
    expect(screen.getByRole("navigation", { name: "Điều hướng chính" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Đăng nhập" })).toBeTruthy();
  });

  it("sang trang khác thì cuộn về đầu; đổi query hoặc quay lại thì không", async () => {
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    const router = renderApp("/writing");
    await screen.findByRole("heading", { name: "Phòng luyện Writing" }, { timeout: 5000 });
    scrollTo.mockClear();
    await act(async () => {
      await router.navigate("/writing?task=task2");
    });
    expect(scrollTo).not.toHaveBeenCalled();
    await act(async () => {
      await router.navigate("/writing/custom?mode=mock");
    });
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: "auto" });
    scrollTo.mockClear();
    await act(async () => {
      await router.navigate(-1);
    });
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("khách vào /study bị chuyển /login kèm next và reason", async () => {
    const router = renderApp("/study?tab=week");
    await screen.findByRole("heading", { name: "Đăng nhập" });
    expect(router.state.location.pathname).toBe("/login");
    const params = new URLSearchParams(router.state.location.search);
    expect(params.get("next")).toBe("/study?tab=week");
    expect(params.get("reason")).toBe("required");
    expect(shellVariant()).toBe("focus");
  });

  it("học viên vào /study thấy module, shell workspace có footer tuân thủ", async () => {
    renderApp("/study", "learner");
    expect(await screen.findByRole("heading", { level: 1, name: "Lộ trình học" })).toBeTruthy();
    expect(shellVariant()).toBe("workspace");
    expect(screen.getByRole("contentinfo").textContent).toContain("không liên kết");
  });

  it("khách vào /study/proposals/:proposalId hoặc /vocabulary/review/:sessionId đều bị chuyển /login", async () => {
    const routerProposal = renderApp("/study/proposals/p1");
    await screen.findByRole("heading", { name: "Đăng nhập" });
    expect(routerProposal.state.location.pathname).toBe("/login");
    expect(new URLSearchParams(routerProposal.state.location.search).get("next")).toBe("/study/proposals/p1");
  });

  it("khách vào /vocabulary/review/:sessionId bị chuyển /login kèm next", async () => {
    const routerReview = renderApp("/vocabulary/review/s1");
    await screen.findByRole("heading", { name: "Đăng nhập" });
    expect(routerReview.state.location.pathname).toBe("/login");
    expect(new URLSearchParams(routerReview.state.location.search).get("next")).toBe("/vocabulary/review/s1");
  });

  it("học viên vào /study/proposals/:proposalId dùng shell workspace", async () => {
    renderApp("/study/proposals/p1", "learner");
    expect(await screen.findByRole("heading", { level: 1, name: "So sánh kế hoạch trước khi áp dụng" })).toBeTruthy();
    expect(shellVariant()).toBe("workspace");
  });

  it("học viên vào /vocabulary/review/:sessionId dùng shell focus có nút Thoát", async () => {
    renderApp("/vocabulary/review/s1", "learner");
    expect(await screen.findByText("Phiên ôn từ vựng")).toBeTruthy();
    expect(shellVariant()).toBe("focus");
    expect(screen.getByRole("button", { name: /Thoát/ })).toBeTruthy();
  });

  it("phòng Writing mặc định là focus và khách vào được (dùng thử)", async () => {
    renderApp("/writing/urban-transport");
    // Route nạp lười cả module Writing (phòng viết + chấm); khi cả bộ test chạy song song có thể quá 1s mặc định.
    expect(
      await screen.findByRole("heading", { level: 1, name: "Giao thông công cộng tại đô thị" }, { timeout: 5000 }),
    ).toBeTruthy();
    expect(shellVariant()).toBe("focus");
    expect(screen.getByRole("button", { name: /Thoát/ })).toBeTruthy();
  });

  it("học viên vào /writing/focus/:activityId nạp WritingFocusRoute thật trong shell focus", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse(
          JSON.stringify({
            activity: {
              id: "act1",
              title: "Giao thông công cộng tại đô thị",
              resource_id: "urban-transport",
              format: "essay",
              prompt:
                "Some people believe that governments should invest more in public transport than in building new roads. To what extent do you agree or disagree?",
              steps: [],
              minutes: 40,
              status: "in_progress",
              date: "2026-11-21",
              week: 1,
              link: "/writing",
            },
            planned: true,
            can_start: true,
            blocked_reason: "",
            format: "essay",
            status: "active",
            version: 0,
            revision: 1,
            draft: "",
            steps: [],
            title: "Giao thông công cộng tại đô thị",
            min_words: 250,
          }),
        ),
      ),
    );
    renderApp("/writing/focus/act1", "learner");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Giao thông công cộng tại đô thị" }, { timeout: 5000 }),
    ).toBeTruthy();
    expect(shellVariant()).toBe("focus");
    expect(screen.getByRole("button", { name: /Thoát/ })).toBeTruthy();
    expect(screen.queryByText(/Chưa hiện thực/i)).toBeNull();
  });

  it("học viên vào cổng giáo viên thấy trạng thái sai vai trò, không bị đăng xuất", async () => {
    renderApp("/teacher/approval", "learner");
    expect(await screen.findByRole("alert", undefined, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByText("Trang này dành cho vai trò khác")).toBeTruthy();
  });

  it("giáo viên: /teacher → /teacher/approval, nav giáo viên", async () => {
    const router = renderApp("/teacher", "teacher");
    expect(await screen.findByRole("heading", { name: "Hàng đợi phê duyệt điểm" })).toBeTruthy();
    expect(router.state.location.pathname).toBe("/teacher/approval");
    expect(screen.getByRole("navigation", { name: "Điều hướng cổng giáo viên" })).toBeTruthy();
  });

  it("/dashboard chuyển về / và đường dẫn lạ hiện NotFound", async () => {
    const router = renderApp("/dashboard");
    await screen.findByRole("button", { name: "ACE — nghe gợi ý tiếp theo" });
    expect(router.state.location.pathname).toBe("/");
    await act(() => router.navigate("/khong-co"));
    expect(await screen.findByRole("heading", { name: "Không tìm thấy trang" })).toBeTruthy();
  });
});

describe("useFocusMode", () => {
  it("enter() chuyển shell sang focus và hết khi đổi trang", async () => {
    function Probe() {
      const focus = useFocusMode();
      useEffect(() => {
        focus.enter({ title: "Phòng thử" });
      }, [focus.enter]); // eslint-disable-line react-hooks/exhaustive-deps
      return <p>probe</p>;
    }
    const router = createMemoryRouter(
      [
        {
          element: routes[0].element,
          children: [
            {
              element: (routes[0].children![0] as { element: JSX.Element }).element,
              children: [
                {
                  path: "/probe",
                  handle: { shell: "workspace" },
                  element: <Probe />,
                },
                {
                  path: "/other",
                  handle: { shell: "workspace" },
                  element: <p>other</p>,
                },
              ],
            },
          ],
        },
      ],
      { initialEntries: ["/probe"] },
    );
    render(
      <MotionProvider>
        <SessionProvider initial={toSession("learner")}>
          <RouterProvider router={router} />
        </SessionProvider>
      </MotionProvider>,
    );
    await screen.findByText("probe");
    expect(shellVariant()).toBe("focus");
    expect(screen.getByText("Phòng thử")).toBeTruthy();
    await act(() => router.navigate("/other"));
    expect(shellVariant()).toBe("workspace");
  });
});
