import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse } from "../../../tests/fixtures/http";
import { compliance } from "../../design-system";
import { http } from "../../services/http";
import { fireEvent, renderWithProviders, screen, waitFor } from "../../test/render";
import { clearHubViewModelCache } from "./adapters/hubViewModel";
import { DashboardPage } from "./DashboardPage";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  clearHubViewModelCache();
});

function stubLearnerApis(overrides: Record<string, unknown> = {}) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith("/api/v1/study")) {
      return jsonResponse(
        JSON.stringify(
          overrides.study ?? {
            revision: 2,
            context: 1,
            goal: { target_band: 7.0, exam_date: "2027-02-01", weekly_minutes: 240 },
            memories: [],
            plans: [
              {
                id: "plan-1",
                status: "applied",
                needs_review: false,
                reason: "",
                priorities: [],
                activities: [
                  {
                    id: "act-1",
                    date: "2026-12-01",
                    week: "2026-11-30",
                    minutes: 25,
                    title: "Writing Task 2 · Giáo dục",
                    link: "/writing",
                    format: "essay",
                    status: "in_progress",
                  },
                  {
                    id: "act-2",
                    date: "2026-11-30",
                    week: "2026-11-30",
                    minutes: 15,
                    title: "Ôn cụm từ",
                    link: "/vocabulary",
                    format: "vocabulary",
                    status: "completed",
                  },
                ],
              },
            ],
            ledger: [],
            pending_sources: 0,
            today: "2026-12-01",
            disclaimer: "",
          },
        ),
      );
    }
    if (url.endsWith("/api/v1/vocabulary/stats")) {
      return jsonResponse(
        JSON.stringify(
          overrides.vocabStats ?? {
            active_session_id: "vs-1",
            total: 40,
            due: 5,
            overdue: 1,
            paused: 0,
            total_reviews: 20,
            retention: 0.9,
            streak_days: 4,
          },
        ),
      );
    }
    if (url.includes("/api/v1/vocabulary/sessions/vs-1")) {
      return jsonResponse(
        JSON.stringify({
          session_id: "vs-1",
          status: "active",
          cursor: 1,
          total: 5,
          mode: "recall",
          results: [{}],
          challenge: null,
        }),
      );
    }
    if (url.endsWith("/api/v1/speaking/mock/current")) {
      return jsonResponse(
        JSON.stringify(
          overrides.speakingMock ?? {
            id: "mock-1",
            part: 2,
            revision: 1,
            status: "active",
            question: null,
            question_since: 1796000000,
            turns: [{ id: 1, part: 1, question: "Q", transcript: "A", audio: null }],
            hint: null,
            result: null,
          },
        ),
      );
    }
    if (url.includes("/api/v1/speaking/history")) {
      return jsonResponse(
        JSON.stringify({
          entries: [
            {
              run_id: "spk-1",
              topic_id: "t1",
              topic_title: "Work & Study",
              mode: "practice",
              part: 1,
              started_at: 1795900000,
              finished_at: 1795900100,
              overall: 6.5,
              graded_at: 1795900120,
              grading_mode: "single",
            },
          ],
          total: 1,
          summaries: [],
        }),
      );
    }
    if (url.includes("/api/v1/reports/weekly")) {
      return jsonResponse(
        JSON.stringify(
          overrides.weeklyReport ?? {
            learner_id: "learner-1",
            timezone: "Asia/Ho_Chi_Minh",
            start_at: "2026-11-30T00:00:00Z",
            end_at: "2026-12-07T00:00:00Z",
            as_of: "2026-12-01T00:00:00Z",
            disclaimer: "",
            empty: false,
            submission_count: 2,
            activity_count: 1,
            processing_status_counts: { awaiting_teacher: 1, completed: 1 },
            scored_count: { writing: 1, speaking: 1, reading: 0, listening: 0 },
            mean_band: { writing: 6.5, speaking: 6.0, reading: null, listening: null },
            delta: { writing: null, speaking: null, reading: null, listening: null },
            trend: { writing: [], speaking: [], reading: [], listening: [] },
            plan_completion: { due: 2, completed: 1, completion_ratio: 0.5 },
            weaknesses: [
              {
                observation: "Cần nối ý mượt hơn giữa hai đoạn thân bài.",
                evidence: {
                  ref: "ev-1",
                  submission_id: "sub-0",
                  assessment_id: "as-0",
                  score_source: "ai_estimate",
                  skill: "writing",
                  criterion: "CC",
                  band: 6.0,
                },
              },
            ],
            next_week_recommendations: [],
            insights: { status: "verified" },
          },
        ),
      );
    }
    if (url.includes("/api/v1/reports/submissions")) {
      return jsonResponse(
        JSON.stringify(
          overrides.writingSubmissions ?? {
            items: [
              {
                submission_id: "sub-pending",
                skill: "writing",
                task_type: "task2",
                task_label: "Task 2",
                title: "Public Transport Essay",
                submitted_at: "2026-12-01T01:00:00Z",
                processing_status: "awaiting_teacher",
                overall_band: 6.5,
                score_source: "ai_estimate",
              },
            ],
            next_cursor: null,
          },
        ),
      );
    }
    if (url.endsWith("/api/v1/session-probe")) {
      return new Response(JSON.stringify({ detail: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response("Not Found", { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("DashboardPage", () => {
  it("khách: không gọi API học viên, có CTA đăng ký coral và bấm trạm mở sheet xem trước dùng thử", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    renderWithProviders(<DashboardPage />, { route: "/", session: "guest" });

    expect(fetchMock).not.toHaveBeenCalled();
    const registerLink = screen.getByRole("link", { name: "Bắt đầu lộ trình miễn phí" });
    expect(registerLink.getAttribute("href")).toBe("/login?mode=register&next=%2Fstudy");
    expect(document.querySelectorAll('[data-tone="primary"], [data-tone="coral"]')).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: /^Writing —/ }));
    const dialog = screen.getByRole("dialog", { name: "Writing" });
    expect(dialog).toBeTruthy();
    expect(screen.getByRole("link", { name: "Chọn đề Writing dùng thử" }).getAttribute("href")).toBe("/writing");

    fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("học viên: tải dữ liệu thật vào dock, Tiếp tục, tooltip, sheet xem trước (ẩn band chờ duyệt) và ACE HUD", async () => {
    stubLearnerApis();

    renderWithProviders(<DashboardPage />, {
      route: "/",
      session: { status: "learner", identity: { displayName: "Minh Anh", actorId: "learner-1" } },
    });

    const primaryCta = await screen.findByRole("link", {
      name: "Tiếp tục: Writing Task 2 · Giáo dục · 25 phút",
    });
    expect(primaryCta.getAttribute("href")).toBe("/writing/focus/act-1");
    expect(document.querySelectorAll('[data-tone="primary"], [data-tone="coral"]')).toHaveLength(1);

    // Tooltip / nút trạm Writing có trạng thái thật (không lộ band đang chờ duyệt)
    const writingStation = screen.getByRole("button", {
      name: /Writing — Bài viết gần nhất đang chờ giáo viên duyệt điểm/,
    });
    expect(writingStation.getAttribute("data-priority")).toBe("true");

    // Mở sheet Tiếp tục từ dock
    const continueBtn = screen.getByRole("button", { name: /Tiếp tục \(4\)/ });
    fireEvent.click(continueBtn);
    expect(screen.getByRole("dialog", { name: "Tiếp tục phần đang làm" })).toBeTruthy();
    expect(screen.getByText("Thi thử Speaking · Part 2")).toBeTruthy();
    expect(screen.getByText("Phiên ôn từ vựng đang mở")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Đóng" }));

    // Mở sheet xem trước trạm Writing: phải hiện PendingReviewNotice, KHÔNG lộ 6.5 của bài chờ duyệt và vẫn có EstimateNotice cho band tiêu chí yếu
    fireEvent.click(writingStation);
    const writingSheet = screen.getByRole("dialog", { name: "Writing" });
    expect(writingSheet.textContent).toContain("đang chờ giáo viên duyệt");
    expect(writingSheet.textContent).not.toContain("6.5");
    expect(writingSheet.textContent).toContain(compliance.AI_SCORE_DISCLAIMER);
    fireEvent.click(screen.getByRole("button", { name: "Đóng" }));

    // Mở sheet Lộ trình học và chuyển sang Báo cáo
    fireEvent.click(screen.getByRole("button", { name: /^Lộ trình học —/ }));
    expect(screen.getByRole("dialog", { name: "Lộ trình học" })).toBeTruthy();
    expect(screen.getByText("Mục tiêu bạn đặt: 7.0")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Báo cáo" }));
    expect(screen.getByRole("dialog", { name: "Báo cáo tiến độ" })).toBeTruthy();
    expect(screen.getByText("1 bài đang chờ giáo viên duyệt.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Đóng" }));

    // Bấm ACE: lần đầu giới thiệu, các lần sau mở câu nhắc sinh từ dữ kiện thật (có "ước lượng")
    const aceBtn = screen.getByRole("button", { name: "ACE — nghe gợi ý tiếp theo" });
    fireEvent.click(aceBtn);
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("mình là ACE");
    });
    fireEvent.click(aceBtn);
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("5 thẻ đến hạn ôn SM-2");
    });
    fireEvent.click(aceBtn);
    fireEvent.click(aceBtn);
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("ước lượng");
    });
  });

  it("học viên khi toàn bộ API lỗi 503 vẫn hiển thị an toàn với CTA Lập kế hoạch tuần, không bịa số", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ detail: "Service unavailable" }), { status: 503 })),
    );

    renderWithProviders(<DashboardPage />, {
      route: "/",
      session: { status: "learner", identity: { displayName: "An", actorId: "learner-503" } },
    });

    const fallbackCta = await screen.findByRole("link", { name: "Lập kế hoạch tuần" });
    expect(fallbackCta.getAttribute("href")).toBe("/study");
    expect(screen.queryByRole("button", { name: /Tiếp tục \(/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /^Từ vựng —/ }));
    const vocabSheet = screen.getByRole("dialog", { name: "Từ vựng" });
    expect(vocabSheet.textContent).toContain("Chưa kết nối được kho từ vựng");
  });

  it("hết phiên khi sheet Tiếp tục đang mở sẽ đóng sheet và mở khóa lại tooltip trạm", async () => {
    stubLearnerApis();
    renderWithProviders(<DashboardPage />, {
      route: "/",
      session: { status: "learner", identity: { displayName: "Minh Anh", actorId: "learner-1" } },
    });

    const continueBtn = await screen.findByRole("button", { name: /Tiếp tục \(4\)/ });
    fireEvent.click(continueBtn);
    expect(screen.getByRole("dialog", { name: "Tiếp tục phần đang làm" })).toBeTruthy();

    await http.get("/api/v1/session-probe").catch(() => undefined);

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.getByRole("link", { name: "Bắt đầu lộ trình miễn phí" })).toBeTruthy();
    });

    // Xác nhận overlayOpen đã trở về false: hover trạm Writing hiện lại tooltip
    const writingBtn = screen.getByRole("button", { name: /^Writing —/ });
    const tooltipEl = writingBtn.parentElement?.querySelector("[data-visible]");
    fireEvent.mouseEnter(writingBtn, { clientX: 340, clientY: 280 });
    expect(tooltipEl?.getAttribute("data-visible")).toBe("true");
  });
});
