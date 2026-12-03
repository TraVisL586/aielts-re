import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse } from "../../../../tests/fixtures/http";
import { useFocusMode } from "../../../app/providers";
import { fireEvent, renderWithProviders, screen, waitFor } from "../../../test/render";
import { WritingFocusRoute } from "./WritingFocusRoute";

const json = (value: unknown, status = 200) => jsonResponse(JSON.stringify(value), { status });

function FocusProbe() {
  const focus = useFocusMode();
  return (
    <div>
      <p data-testid="focus-title">{focus.active ? focus.title : "không tập trung"}</p>
      <button type="button" onClick={focus.requestExit}>
        Thoát (shell)
      </button>
    </div>
  );
}

function makeEssayLesson(overrides: Record<string, unknown> = {}) {
  return {
    activity: {
      id: "act-1",
      title: "Giao thông công cộng tại đô thị",
      resource_id: "urban-transport",
      format: "essay",
      prompt:
        "Some people believe that governments should invest more in public transport than in building new roads. To what extent do you agree or disagree?",
      steps: ["Viết bài Task 2 hoàn chỉnh theo đề bài."],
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
    steps: ["Viết bài Task 2 hoàn chỉnh theo đề bài."],
    title: "Giao thông công cộng tại đô thị",
    min_words: 250,
    ...overrides,
  };
}

function renderFocus(activityId = "act-1") {
  return renderWithProviders(
    <>
      <FocusProbe />
      <WritingFocusRoute />
    </>,
    {
      route: `/writing/focus/${activityId}`,
      path: "/writing/focus/:activityId",
      session: "learner",
      extraRoutes: [
        { path: "/study", element: <p>Lộ trình UC05</p> },
        { path: "/study/learn/:activityId", element: <p>Buổi học UC05</p> },
        { path: "/account", element: <p>Tài khoản</p> },
      ],
    },
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("WritingFocusRoute — bài viết Task 2 theo lộ trình UC05", () => {
  it("tải buổi essay đang mở, dùng đúng đề UC05 và thoát về buổi học", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(makeEssayLesson())),
    );
    const { router } = renderFocus("act-1");

    expect(await screen.findByRole("heading", { level: 1, name: "Giao thông công cộng tại đô thị" })).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByTestId("focus-title").textContent).toBe("Task 2 · Giao thông công cộng tại đô thị"),
    );
    expect(screen.getByText(/Some people believe that governments/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Thoát (shell)" }));
    expect(router.state.location.pathname).toBe("/study/learn/act-1");
  });

  it("tổng hợp phòng Task 2 khi resource_id không nằm trong writingRooms và giữ đúng prompt từ UC05", async () => {
    const customPrompt = "Custom UC05 essay prompt for validation check.";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json(
          makeEssayLesson({
            title: "Đề tự tạo từ lộ trình",
            activity: {
              id: "act-custom",
              title: "Đề tự tạo từ lộ trình",
              resource_id: "uc05-custom-topic",
              format: "essay",
              prompt: customPrompt,
              minutes: 40,
              status: "in_progress",
              date: "2026-11-21",
              week: 1,
              link: "/writing",
            },
          }),
        ),
      ),
    );
    renderFocus("act-custom");

    expect(await screen.findByRole("heading", { level: 1, name: "Đề tự tạo từ lộ trình" })).toBeTruthy();
    expect(screen.getByText(customPrompt)).toBeTruthy();
  });

  it("buổi chưa mở (planned) cho phép bấm Bắt đầu viết để gọi /launch trước khi vào phòng", async () => {
    const planned = makeEssayLesson({ status: "planned" });
    const active = makeEssayLesson({ status: "active" });
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === "POST" && url.endsWith("/api/v1/study/learning/act-1/launch")) {
        return json(active);
      }
      return json(planned);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderFocus("act-1");
    const startBtn = await screen.findByRole("button", { name: "Bắt đầu viết" });
    fireEvent.click(startBtn);

    expect(await screen.findByRole("textbox", { name: "Bài làm của bạn" })).toBeTruthy();
    await waitFor(() =>
      expect(fetchMock.mock.calls.some((call) => String(call[0]).endsWith("/learning/act-1/launch"))).toBe(true),
    );
  });

  it("báo lỗi rõ ràng khi buổi học không phải định dạng essay", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(makeEssayLesson({ format: "practice" }))),
    );
    renderFocus("act-1");

    expect(await screen.findByRole("heading", { name: "Buổi học không phải bài viết Task 2" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Về buổi học" }).getAttribute("href")).toBe("/study/learn/act-1");
  });

  it("hiện hướng dẫn kiểm tra tài khoản khi đang chờ xóa dữ liệu", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json({ detail: { code: "LEARNING_ERASURE_PENDING", message: "Đang xử lý yêu cầu xóa." } }, 409),
      ),
    );
    renderFocus("act-1");

    expect(await screen.findByRole("heading", { name: "Tài khoản đang chờ xóa dữ liệu" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Kiểm tra tài khoản" }).getAttribute("href")).toBe("/account");
  });
});
