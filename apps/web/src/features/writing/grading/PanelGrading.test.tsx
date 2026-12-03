import { webcrypto } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import reuse from "../../../test/fixtures/uc07-samples/reuse_mean_task2.json";
import { jsonResponse } from "../../../../tests/fixtures/http";
import { act, fireEvent, renderWithProviders, screen, waitFor, within } from "../../../test/render";
import { WritingRoomRoute } from "../room/WritingRoomRoute";

const essay = reuse.single_request.json.essay;
const SINGLE = reuse.single_accepted.body.run_id;
const PANEL = reuse.accepted.body.run_id;
const json = (value: unknown, status = 200, headers: Record<string, string> = {}) =>
  jsonResponse(JSON.stringify(value), { status, headers });

type Call = { url: string; method: string; headers: Headers; body: unknown };

/** Backend UC07 giả phát lại fixture uc07-samples/reuse_mean_task2.json (scripted, không gọi model). */
function stubPanelBackend() {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const body = typeof init?.body === "string" ? JSON.parse(init.body) : init?.body;
      calls.push({ url, method, headers: new Headers(init?.headers), body });
      if (url.endsWith("/panel/capabilities")) return json({ configured: true, auth_mode: "account-cookie" });
      if (url.includes("/reports/panel-submission?")) return json({ submission_id: "submission-fixture" });
      if (url.includes("/reviews/requests?"))
        return json(
          calls.some((call) => call.method === "POST" && call.url.endsWith("/reviews/requests"))
            ? { status: "pending_review", review_id: "review-fixture" }
            : { status: "not_requested", review_id: null },
        );
      if (method === "POST" && url.endsWith("/reviews/requests"))
        return json({ status: "pending_review", review_id: "review-fixture" }, 202);
      if (url.endsWith("/api/v1/writing/panel/access"))
        return json({ connected: true, role: "learner", scope: "local-single-user", context_access: true });
      if (method === "POST" && url.endsWith("/api/v1/writing/panel/single/runs"))
        return json(reuse.single_accepted.body, 202);
      if (url.includes(`/panel/single/runs/${SINGLE}?`)) return json(reuse.single_poll.body);
      if (url.endsWith(`/panel/single/runs/${SINGLE}/result`))
        return json(reuse.single_result.body, 200, { "X-IELTS-Lexical-Feedback": "complete" });
      if (method === "POST" && url.endsWith("/api/v1/writing/panel/runs/from-single"))
        return json(reuse.accepted.body, 202);
      if (url.includes(`/panel/runs/${PANEL}?`)) return json(reuse.poll[0].body);
      if (url.endsWith(`/panel/runs/${PANEL}/result`)) return json(reuse.result.body);
      return json({ detail: "not stubbed" }, 404);
    }),
  );
  return calls;
}

function renderRoom(account = false) {
  return renderWithProviders(<WritingRoomRoute />, {
    route: "/writing/urban-transport?mode=mock",
    path: "/writing/:roomId",
    session: account
      ? { status: "learner", identity: { displayName: "Học viên thử", actorId: "learner-fixture" } }
      : "learner",
    extraRoutes: [{ path: "/writing", element: <p>Danh sách đề</p> }],
  });
}

function writeAndSubmit(text: string) {
  fireEvent.change(screen.getByRole("textbox", { name: "Bài làm của bạn" }), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Nộp bài để chấm" }));
  fireEvent.click(
    within(screen.getByRole("dialog", { name: "Nộp bài để chấm?" })).getByRole("button", { name: "Nộp bài" }),
  );
}

afterEach(() => {
  delete window.ieltsPanelHost;
  vi.unstubAllGlobals();
});

describe("Phòng viết — chấm đơn UC07 và nâng lên hội đồng", () => {
  it("đã kết nối: chấm đơn A qua hội đồng, nâng lên hội đồng dùng lại A và hiện kết quả hội đồng", async () => {
    window.ieltsPanelHost = { getCredential: () => "test-only-credential" };
    const calls = stubPanelBackend();
    renderRoom();
    // Tự kết nối: không có form credential hay thông báo kết nối nào.
    expect(screen.queryByRole("region", { name: "Kết nối hội đồng" })).toBeNull();
    writeAndSubmit(essay);

    const upgrade = await screen.findByRole("button", { name: "Nâng lên hội đồng" });
    const single = calls.find((call) => call.method === "POST")!;
    expect(single.url).toContain("/api/v1/writing/panel/single/runs");
    expect(single.headers.get("Authorization")).toBe("Bearer test-only-credential");
    expect(single.body).toMatchObject({ task_type: "task2", essay });
    expect(calls.some((call) => call.url.endsWith("/api/v1/writing/runs"))).toBe(false);
    expect(screen.getByText(/Có thể mời giám khảo B/)).toBeTruthy();

    fireEvent.click(upgrade);
    expect(await screen.findByRole("heading", { name: "Kết quả hội đồng" })).toBeTruthy();
    const posts = calls.filter((call) => call.method === "POST");
    expect(posts).toHaveLength(2);
    expect(posts[1].url).toContain("/panel/runs/from-single");
    expect(posts[1].body).toEqual({ source_run_id: SINGLE });
    expect(screen.getByText("Giám khảo A dùng lại bản chấm đơn đã nộp")).toBeTruthy();
    expect(screen.getByRole("table", { name: /Điểm từng giám khảo/ })).toBeTruthy();
    expect(screen.getByText("Xem kết quả chấm đơn của giám khảo A")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Luyện đề khác" }).getAttribute("href")).toBe("/writing");
  });

  it("dùng cookie của học viên để chấm, rồi gửi yêu cầu duyệt lại với đúng mã lượt", async () => {
    const calls = stubPanelBackend();
    renderRoom(true);
    await waitFor(() => expect(calls.some((call) => call.url.endsWith("/panel/access"))).toBe(true));
    writeAndSubmit(essay);
    fireEvent.click(await screen.findByRole("button", { name: "Nâng lên hội đồng" }));
    const request = await screen.findByRole("button", { name: "Gửi giáo viên duyệt lại" });
    expect(screen.getByRole("link", { name: "Xem bài trong báo cáo" }).getAttribute("href")).toBe(
      "/reports?submission=submission-fixture",
    );
    fireEvent.click(request);
    const dialog = screen.getByRole("dialog", { name: "Gửi giáo viên duyệt lại" });
    fireEvent.change(within(dialog).getByRole("textbox", { name: /Lý do duyệt lại/ }), {
      target: { value: "Xem lại minh chứng." },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận gửi" }));
    expect(await screen.findByText("Đã gửi yêu cầu · Đang chờ duyệt lại")).toBeTruthy();
    const grading = calls.find((call) => call.method === "POST" && call.url.endsWith("/panel/single/runs"));
    expect(grading?.headers.has("Authorization")).toBe(false);
    const review = calls.find((call) => call.method === "POST" && call.url.endsWith("/reviews/requests"));
    expect(review?.body).toEqual({ assessment_id: PANEL, reason: "Xem lại minh chứng." });
    expect(review?.headers.get("Idempotency-Key")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Kết quả hội đồng" })).toBeTruthy();
  });

  it("gửi Task 2 thẳng cho giáo viên và mở đúng biên nhận mà không kích hoạt chấm AI", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const fetchFixture = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/capabilities")) return json({ configured: false });
      if (url.endsWith("/submissions/writing-review"))
        return json({ submission_id: "sent-writing", status: "pending_review" }, 202);
      throw new Error("Unexpected request: " + url + " " + init?.method);
    });
    vi.stubGlobal("fetch", fetchFixture);
    renderRoom(true);
    fireEvent.change(screen.getByRole("textbox", { name: "Bài làm của bạn" }), { target: { value: essay } });
    fireEvent.click(screen.getByRole("button", { name: "Gửi giáo viên duyệt" }));
    const dialog = screen.getByRole("dialog", { name: "Gửi bài trực tiếp cho giáo viên?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận gửi bài" }));
    expect((await screen.findByRole("link", { name: "Xem bài đã gửi" })).getAttribute("href")).toBe(
      "/reports?submission=sent-writing",
    );
    const posts = fetchFixture.mock.calls.filter(([, init]) => init?.method === "POST");
    expect(posts).toHaveLength(1);
    expect(JSON.parse(String(posts[0][1]?.body))).toMatchObject({ essay, task_type: "task2" });
    expect(new Headers(posts[0][1]?.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("không có hội đồng: không bắt người học nhập gì, chấm thường UC02", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        calls.push(String(input));
        return json({ detail: "Backend tắt" }, 503);
      }),
    );
    renderRoom();
    expect(screen.queryByRole("textbox", { name: /credential/i })).toBeNull();
    writeAndSubmit(essay);
    await waitFor(() => expect(calls.some((url) => url.endsWith("/api/v1/writing/runs"))).toBe(true));
    expect(calls.some((url) => url.includes("/panel/"))).toBe(false);
  });

  it("đang tự kết nối: khóa nút nộp để bài không rơi sang chấm thường", () => {
    // Host trả credential bất đồng bộ → trạng thái "checking" cho tới khi kiểm xong.
    window.ieltsPanelHost = { getCredential: () => new Promise<string>(() => undefined) };
    renderRoom();
    fireEvent.change(screen.getByRole("textbox", { name: "Bài làm của bạn" }), { target: { value: essay } });
    expect(screen.getByRole("button", { name: "Nộp bài để chấm" })).toHaveProperty("disabled", true);
    expect(screen.getByText("Đang kết nối hội đồng…")).toBeTruthy();
  });

  it("hội đồng lỗi: tự thử lại, không bao giờ chấm thường, nối lại được thì nộp qua hội đồng", async () => {
    vi.useFakeTimers();
    try {
      let credential: string | null = null;
      window.ieltsPanelHost = { getCredential: () => credential };
      const calls = stubPanelBackend();
      renderRoom();
      fireEvent.change(screen.getByRole("textbox", { name: "Bài làm của bạn" }), { target: { value: essay } });
      const submit = () => screen.getByRole("button", { name: "Nộp bài để chấm" });
      expect(submit()).toHaveProperty("disabled", true);
      // Ba lần thất bại liên tiếp (ngay lập tức, sau 1s, sau 2s) mới báo người học.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3100);
      });
      const notice = screen.getByRole("region", { name: "Kết nối hội đồng" });
      expect(within(notice).getByText("Đang nối lại hội đồng")).toBeTruthy();
      expect(submit()).toHaveProperty("disabled", true);
      expect(calls.some((call) => call.url.endsWith("/api/v1/writing/runs"))).toBe(false);

      credential = "test-only-credential";
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4100);
      });
      expect(screen.queryByRole("region", { name: "Kết nối hội đồng" })).toBeNull();
      expect(submit()).toHaveProperty("disabled", false);
    } finally {
      vi.useRealTimers();
    }
  });
});
