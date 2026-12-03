import { afterEach, describe, expect, it, vi } from "vitest";
import { assessment, essay } from "../../../../tests/fixtures/writing";
import { jsonResponse } from "../../../../tests/fixtures/http";
import { compliance } from "../../../design-system";
import { fireEvent, renderWithProviders, screen, waitFor, within } from "../../../test/render";
import type { WritingAssessment } from "../../../types/writing";
import type { RunEvent } from "../../../types/writingRun";
import { WritingRoomRoute } from "../room/WritingRoomRoute";
import { WritingResult } from "./WritingResult";
import { GradingPanel } from "./GradingPanel";
import { writingRooms } from "../writingRooms";
import { gradingErrorMessage, stepsFromEvents, WRITING_FLAG_LABELS, wordDiff, wordsWorthSaving } from "./gradingFacts";
import { WritingApiError } from "../../../services/writingService";
import { useLocation } from "react-router-dom";
import { readGuestDraft, saveGuestDraft } from "../room/guestDraft";

const task2 = writingRooms.find((room) => room.id === "urban-transport")!;
const task1 = writingRooms.find((room) => room.dataTables)!;
const groupTask1 = writingRooms.find((room) => room.source === "Đề do nhóm soạn")!;
const json = (value: unknown, status = 200) => jsonResponse(JSON.stringify(value), { status });
const RUN = "fixture-run";

function event(seq: number, stage: RunEvent["stage"], status: RunEvent["status"], attempt = 1): RunEvent {
  return {
    run_id: RUN,
    seq,
    stage,
    node: stage,
    status,
    operation: null,
    attempt,
    step_budget: { used: seq, limit: 12 },
  };
}

function graded(text: string, task: "task1" | "task2" = "task2"): WritingAssessment {
  const value = assessment(text, task);
  value.corrections = [
    {
      original: "Students learn practical skills",
      suggestion: "Students gain practical skills",
      reason: "Collocation tự nhiên hơn.",
      category: "lexis",
      diff: null,
    },
  ];
  return value;
}

type Call = { url: string; method: string; body: unknown };

/** Backend giả cho /writing/runs: nhận bài → snapshot đã xong → kết quả. */
function stubBackend({
  result,
  failRun,
  preset,
  panelConfigured = false,
}: { result?: WritingAssessment; failRun?: boolean; preset?: unknown; panelConfigured?: boolean } = {}) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      calls.push({ url, method, body: typeof init?.body === "string" ? JSON.parse(init.body) : init?.body });
      if (url.endsWith("/panel/capabilities"))
        return json({ configured: panelConfigured, auth_mode: "account-cookie" });
      if (panelConfigured && url.endsWith("/api/v1/writing/panel/access"))
        return json({ connected: true, role: "learner", scope: "local-single-user", context_access: true });
      if (url.includes("/task1-presets/")) return json(preset);
      if (url.endsWith("/study/learning/act-1") || url.endsWith("/study/learning/act-1/draft")) {
        const draft = typeof init?.body === "string" ? JSON.parse(init.body).answer : "Bản nháp đã lưu trước đó";
        return json({
          activity: { id: "act-1", prompt: task2.promptText },
          format: "essay",
          status: "active",
          version: method === "POST" ? 1 : 0,
          draft,
        });
      }
      if (method === "POST" && url.endsWith("/api/v1/writing/runs")) {
        return json(
          { run_id: RUN, status: "queued", poll_url: `/runs/${RUN}`, result_url: `/runs/${RUN}/result` },
          202,
        );
      }
      if (url.includes(`/runs/${RUN}?`)) {
        const events = failRun
          ? [event(1, "metrics", "completed"), event(2, "generation", "failed")]
          : [event(1, "metrics", "completed"), event(2, "finalization", "completed")];
        return json({
          run_id: RUN,
          status: failRun ? "failed" : "succeeded",
          step_budget: { used: 2, limit: 12 },
          events,
          next_seq: 2,
          has_more: false,
          result_url: failRun ? null : `/runs/${RUN}/result`,
          error: failRun ? { code: "MODEL_TIMEOUT", detail: "Model không phản hồi kịp." } : null,
        });
      }
      if (url.endsWith(`/runs/${RUN}/result`)) return json(result);
      return json({ detail: "not stubbed" }, 404);
    }),
  );
  return calls;
}

function renderRoom(roomId: string, search = "?mode=mock") {
  return renderWithProviders(<WritingRoomRoute />, {
    route: `/writing/${roomId}${search}`,
    path: "/writing/:roomId",
    session: "learner",
    extraRoutes: [
      { path: "/writing", element: <p>Danh sách đề</p> },
      { path: "/study/learn/:activityId", element: <p>Buổi học UC05</p> },
    ],
  });
}

function writeAndSubmit(text: string) {
  fireEvent.change(screen.getByRole("textbox", { name: "Bài làm của bạn" }), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Nộp bài để chấm" }));
  const dialog = screen.getByRole("dialog", { name: "Nộp bài để chấm?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Nộp bài" }));
}

afterEach(() => {
  delete window.ieltsPanelHost;
  vi.unstubAllGlobals();
});

describe("gradingFacts", () => {
  it("bước tiến độ lấy từ event thật; verify bị từ chối thì generation chạy lại", () => {
    const steps = stepsFromEvents([
      event(1, "metrics", "completed"),
      event(2, "retrieval", "completed"),
      event(3, "generation", "completed"),
      event(4, "verification", "rejected"),
      event(5, "generation", "started", 2),
    ]);
    expect(steps.map((step) => [step.id, step.status, step.detail])).toEqual([
      ["metrics", "done", undefined],
      ["retrieval", "done", undefined],
      ["generation", "running", "Lần 2"],
      ["verification", "pending", undefined],
      ["finalization", "pending", undefined],
    ]);
    expect(stepsFromEvents([event(1, "extraction", "started")])[0]).toMatchObject({
      id: "extraction",
      status: "running",
    });
    expect(stepsFromEvents([event(1, "generation", "failed")]).find((s) => s.id === "generation")?.status).toBe(
      "error",
    );
    expect(stepsFromEvents([], true).every((s) => s.status === "done")).toBe(true);
  });

  it("kết quả B2 partial: vẫn hiện điểm và báo chưa đủ gợi ý sửa câu", () => {
    const result = { ...graded(essay), corrections: [], feedback_status: "partial" as const };
    renderWithProviders(<WritingResult title="Kết quả" result={result} essay={essay} onRewrite={() => {}} />);
    expect(screen.getByRole("note").textContent).toContain("chưa có đủ gợi ý sửa câu");
    expect(screen.queryByText("Lượt chấm này không có gợi ý sửa câu.")).toBeNull();
  });

  it("kết quả do model dự phòng chấm có ghi chú trong phần thông tin", () => {
    const result = { ...graded(essay), model_fallback: true };
    renderWithProviders(<WritingResult title="Kết quả" result={result} essay={essay} onRewrite={() => {}} />);
    expect(screen.getByText("Chấm bằng model dự phòng")).toBeTruthy();
  });

  it("kết quả: khách được báo không lưu, học viên có liên kết Lịch sử chấm", () => {
    const result = graded(essay);
    const { unmount } = renderWithProviders(
      <WritingResult title="Kết quả" result={result} essay={essay} onRewrite={() => {}} />,
    );
    expect(screen.getByText("Kết quả của khách dùng thử không được lưu")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Lịch sử chấm" })).toBeNull();
    unmount();
    renderWithProviders(<WritingResult title="Kết quả" result={result} essay={essay} onRewrite={() => {}} />, {
      session: "learner",
    });
    expect(screen.getByRole("link", { name: "Lịch sử chấm" }).getAttribute("href")).toBe(
      "/reports?history=writing#uc10-learner-history",
    );
    expect(screen.queryByText("Kết quả của khách dùng thử không được lưu")).toBeNull();
  });

  it("từ mới đáng lưu: lấy phần được thêm, bỏ từ chức năng, từ ngắn và từ đã có trong câu gốc", () => {
    expect(
      wordsWorthSaving(
        "The two pie charts shows the percentage of electricity production.",
        "The two pie charts show the proportions of electricity generated.",
      ),
    ).toEqual(["show", "proportions", "generated"]);
    expect(wordsWorthSaving("a car", "the big car")).toEqual(["big"]);
    expect(wordsWorthSaving("good car", "good car")).toEqual([]);
    expect(wordsWorthSaving("x", "alpha beta gamma delta epsilon", 2)).toEqual(["alpha", "beta"]);
  });

  it("gợi ý sửa: học viên có nút lưu từ mới bấm được mà không cần bôi đen; khách thì không", () => {
    const result = {
      ...graded(essay),
      corrections: [
        {
          original: "Students learn practical skills",
          suggestion: "Students acquire practical skills",
          reason: "Collocation tự nhiên hơn.",
          category: "lexis" as const,
          diff: null,
        },
      ],
    };
    const { unmount } = renderWithProviders(
      <WritingResult title="Kết quả" result={result} essay={essay} onRewrite={() => {}} />,
    );
    expect(screen.queryByRole("button", { name: /lưu vào sổ tay từ vựng/ })).toBeNull();
    unmount();
    renderWithProviders(<WritingResult title="Kết quả" result={result} essay={essay} onRewrite={() => {}} />, {
      session: "learner",
    });
    expect(screen.getByText("Lưu từ mới")).toBeTruthy();
    expect(screen.getByRole("button", { name: /acquire.*lưu vào sổ tay từ vựng/ })).toBeTruthy();
  });

  it("hàng chờ đầy: báo đang xếp hàng và tự gửi lại, không báo mất kết nối", () => {
    renderWithProviders(
      <GradingPanel
        state={{ phase: "grading", submission: null, result: null, error: null }}
        progress={{ phase: "submitting", reconnecting: true, queueFull: true, snapshot: null, events: [] }}
        onStop={() => {}}
        onResubmit={() => {}}
        onEdit={() => {}}
      />,
    );
    const status = screen.getByText(/Hàng chờ chấm đang đông/);
    expect(status.textContent).toContain("không cần bấm lại");
    expect(screen.queryByText(/Mất kết nối/)).toBeNull();
  });

  it("word diff và câu báo lỗi", () => {
    expect(wordDiff("good car", "great car")).toEqual([
      { kind: "removed", text: "good" },
      { kind: "added", text: "great" },
      { kind: "same", text: " " },
      { kind: "same", text: "car" },
    ]);
    expect(gradingErrorMessage(new WritingApiError("Hết giờ", 504, "RUN_TIMEOUT", "r"))).toBe(
      "Hết giờ (Mã hỗ trợ: RUN_TIMEOUT)",
    );
    expect(gradingErrorMessage(new WritingApiError("x", 0, "NETWORK_ERROR", "unknown"))).toMatch(/Không kết nối/);
  });
});

describe("Phòng viết — nộp bài và kết quả", () => {
  it("nút nộp chỉ bật khi đã viết; hủy xác nhận thì vẫn ở lại viết", () => {
    stubBackend();
    renderRoom(task2.id);
    expect(screen.getByRole("button", { name: "Nộp bài để chấm" })).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByRole("textbox", { name: "Bài làm của bạn" }), { target: { value: essay } });
    fireEvent.click(screen.getByRole("button", { name: "Nộp bài để chấm" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Viết tiếp" }));
    expect(screen.getByRole("textbox", { name: "Bài làm của bạn" })).toHaveProperty("value", essay);
  });

  it("nộp Task 2: gửi đúng bài, hiện band, tiêu chí, dẫn chứng tô sáng và gợi ý sửa", async () => {
    const calls = stubBackend({ result: graded(essay) });
    renderRoom(task2.id);
    writeAndSubmit(essay);

    expect(await screen.findByLabelText("Band tổng: band 6.5, ước lượng · ai")).toBeTruthy();
    const post = calls.find((call) => call.method === "POST")!;
    expect(post.body).toMatchObject({ task_type: "task2", prompt: task2.promptText, essay });
    expect(post.body).not.toHaveProperty("context_id");
    expect(screen.getByText(compliance.AI_SCORE_DISCLAIMER)).toBeTruthy();
    expect(screen.getByText(WRITING_FLAG_LABELS.plagiarism_not_checked)).toBeTruthy();
    expect(screen.getByText("15 từ · do hệ thống đếm khi chấm")).toBeTruthy();

    const highlight = screen.getByRole("region", { name: "Bài đã nộp với dẫn chứng được tô sáng" });
    expect(highlight.textContent?.replace("TR 1", "")).toBe(essay);
    fireEvent.click(within(highlight).getByRole("button", { name: "TR 1: Students learn practical skills" }));
    expect(document.getElementById("quote-0-0")?.getAttribute("data-active")).toBe("true");

    fireEvent.click(screen.getByRole("tab", { name: "Lexical Resource" }));
    expect(screen.getByRole("heading", { name: "Bài đã nộp · dẫn chứng LR" })).toBeTruthy();
    expect(within(highlight).getByRole("button", { name: /^LR 1:/ })).toBeTruthy();

    expect(screen.getByText("Collocation tự nhiên hơn.")).toBeTruthy();
    expect(screen.getByText("learn", { selector: "del" })).toBeTruthy();
    expect(screen.getByText("gain", { selector: "ins" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Luyện đề khác" }).getAttribute("href")).toBe("/writing");
  });

  it.each([
    { room: task1, confirmationKind: "server_validated" },
    { room: groupTask1, confirmationKind: "group_reviewed" },
  ] as const)("Task 1 có sẵn gửi đúng mã dữ kiện khi $confirmationKind", async ({ room, confirmationKind }) => {
    const preset = {
      context_id: "ctx-preset",
      revision: 3,
      source: "preset",
      preset_id: room.presetId,
      status: "confirmed",
      confirmation_kind: confirmationKind,
      validation_issues: [],
      prompt: room.promptText,
      schema_version: "task1-context-v1",
      context_sha256: "hash",
      data: { panels: [{ kind: "chart", chart_type: "line", series: [] }], uncertainties: [] },
    };
    const calls = stubBackend({ result: graded(essay, "task1"), preset });
    renderRoom(room.id);
    writeAndSubmit(essay);
    expect(await screen.findByLabelText("Band tổng: band 6.5, ước lượng · ai")).toBeTruthy();
    expect(calls.find((call) => call.method === "POST")!.body).toMatchObject({
      task_type: "task1",
      prompt: room.promptText,
      context_id: "ctx-preset",
      context_revision: 3,
    });
  });

  it("dữ kiện duyệt lệch đề: không chấm text-only, giữ bài để sửa", async () => {
    const calls = stubBackend({
      preset: {
        source: "preset",
        preset_id: "khac",
        status: "confirmed",
        confirmation_kind: "server_validated",
        validation_issues: [],
        prompt: "x",
        context_id: "c",
        revision: 1,
        schema_version: "task1-context-v1",
        context_sha256: "h",
        data: { panels: [{ kind: "chart", series: [] }], uncertainties: [] },
      },
    });
    renderRoom(task1.id);
    writeAndSubmit(essay);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Chưa dùng được dữ kiện từ ngân hàng đề");
    expect(calls.some((call) => call.method === "POST")).toBe(false);
    fireEvent.click(within(alert).getByRole("button", { name: "Sửa bài" }));
    expect(screen.getByRole("textbox", { name: "Bài làm của bạn" })).toHaveProperty("value", essay);
  });

  it("lượt chấm thất bại: báo mã lỗi, gửi lại là thao tác chủ động", async () => {
    const calls = stubBackend({ failRun: true });
    renderRoom(task2.id);
    writeAndSubmit(essay);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Model không phản hồi kịp.");
    expect(alert.textContent).toContain("MODEL_TIMEOUT");
    expect(calls.filter((call) => call.method === "POST")).toHaveLength(1);
    fireEvent.click(within(alert).getByRole("button", { name: "Gửi chấm lại" }));
    await waitFor(() => expect(calls.filter((call) => call.method === "POST")).toHaveLength(2));
  });

  it("khách hết lượt chấm: giữ tạm bài, chuyển tới đăng ký và hiện lại bài khi quay về phòng", async () => {
    const posts: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith("/panel/capabilities")) return json({ configured: false, auth_mode: "account-cookie" });
        if ((init?.method ?? "GET") === "POST" && url.endsWith("/api/v1/writing/runs")) {
          posts.push(url);
          return json({ status: "error", code: "guest_trial_exhausted", message: "Hết lượt." }, 429);
        }
        return json({ detail: "not stubbed" }, 404);
      }),
    );
    const room = `/writing/${task2.id}?mode=mock`;
    const LoginProbe = () => {
      const location = useLocation();
      return <p>Trang đăng nhập {location.search}</p>;
    };
    const view = renderWithProviders(<WritingRoomRoute />, {
      route: room,
      path: "/writing/:roomId",
      session: "guest",
      extraRoutes: [{ path: "/login", element: <LoginProbe /> }],
    });
    writeAndSubmit(essay);
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByRole("heading", { name: "Đã hết lượt chấm dùng thử" })).toBeTruthy();
    expect(alert.textContent).toContain(compliance.GUEST_TRIAL_EXHAUSTED);
    expect(within(alert).queryByRole("button", { name: "Gửi chấm lại" })).toBeNull();
    expect(posts).toHaveLength(1);

    fireEvent.click(within(alert).getByRole("button", { name: "Đăng ký miễn phí" }));
    const login = await screen.findByText(/Trang đăng nhập/);
    expect(login.textContent).toContain(`next=${encodeURIComponent(room)}`);
    expect(login.textContent).toContain("auth=register");
    view.unmount();

    renderWithProviders(<WritingRoomRoute />, { route: room, path: "/writing/:roomId", session: "learner" });
    expect((screen.getByRole("textbox", { name: "Bài làm của bạn" }) as HTMLTextAreaElement).value).toBe(essay);
    expect(window.sessionStorage.getItem(`aielts.writing.guest-draft:${task2.id}`)).toBeNull();
  });

  it("bản giữ tạm của khách không hiện ở đề khác hoặc khi đã quá hạn", () => {
    window.sessionStorage.setItem(
      `aielts.writing.guest-draft:${task2.id}`,
      JSON.stringify({ prompt: "Đề khác", essay, savedAt: Date.now() }),
    );
    expect(readGuestDraft(task2.id, task2.promptText)).toBeNull();
    saveGuestDraft(task2.id, task2.promptText, essay);
    expect(readGuestDraft(task2.id, task2.promptText)).toBe(essay);
    window.sessionStorage.setItem(
      `aielts.writing.guest-draft:${task2.id}`,
      JSON.stringify({ prompt: task2.promptText, essay, savedAt: Date.now() - 3 * 60 * 60 * 1000 }),
    );
    expect(readGuestDraft(task2.id, task2.promptText)).toBeNull();
    window.sessionStorage.clear();
  });

  it("gắn study_activity: gửi study_activity_id qua UC02, hiện góp ý từ vựng UC06 và link về buổi học", async () => {
    window.ieltsPanelHost = { getCredential: () => "panel-cred" };
    const result = graded(essay, "task2");
    result.lexical_issues = [
      {
        type: "collocation",
        original: "learn skills",
        target: "acquire skills",
        sentence: "Students acquire practical skills at school.",
        severity: "minor",
        note: "Kết hợp từ tự nhiên hơn trong văn phong học thuật.",
        level: "academic",
        source: "code",
        start_char: 0,
        end_char: 12,
      },
    ];
    const calls = stubBackend({ result, panelConfigured: true });
    renderRoom(task2.id, "?study_activity=act-1");
    expect(await screen.findByRole("textbox", { name: "Bài làm của bạn" })).toHaveProperty(
      "value",
      "Bản nháp đã lưu trước đó",
    );
    writeAndSubmit(essay);
    expect(await screen.findByLabelText("Band tổng: band 6.5, ước lượng · ai")).toBeTruthy();

    const submitCall = calls.find((call) => call.method === "POST" && call.url.endsWith("/api/v1/writing/runs"));
    expect(submitCall).toBeTruthy();
    expect(submitCall!.body).toMatchObject({ task_type: "task2", study_activity_id: "act-1" });
    expect(calls).toContainEqual(
      expect.objectContaining({
        url: expect.stringMatching(/\/study\/learning\/act-1\/draft$/),
        method: "POST",
        body: { version: 0, answer: essay },
      }),
    );
    expect(calls.some((call) => call.url.includes("/panel/single/runs"))).toBe(false);

    expect(screen.getByRole("link", { name: "Quay lại buổi học" }).getAttribute("href")).toBe("/study/learn/act-1");
    expect(screen.getByRole("region", { name: "Từ vựng cần cải thiện" })).toBeTruthy();
    expect(screen.getByText("acquire skills")).toBeTruthy();
    expect(screen.queryByText(/sẽ được port cùng UC06/)).toBeNull();
  });
});
