import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { studyApi, StudyApiError, type LearningLesson } from "../../services/studyService";
import { renderWithProviders } from "../../test/render";
import { StudyLearningRoute } from "./StudyLearningRoute";

vi.mock("../../services/studyService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/studyService")>()),
  studyApi: vi.fn(),
}));

const api = vi.mocked(studyApi);

const baseLesson: LearningLesson = {
  activity: {
    id: "act_1",
    title: "Sửa mạo từ trong câu",
    link: "/writing",
    stage: "review",
    status: "planned",
    date: "2026-11-12",
    week: "2026-11-09",
    minutes: 20,
  },
  title: "Sửa mạo từ trong câu",
  planned: true,
  can_start: true,
  blocked_reason: "",
  format: "practice",
  status: "planned",
  version: 0,
  revision: 1,
  draft: "",
  steps: ["Viết lại câu và giải thích cách sửa."],
  min_words: 4,
};

beforeEach(() => {
  api.mockReset();
});
afterEach(cleanup);

describe("StudyLearningRoute", () => {
  it("loads GET /learning/:id read-only on mount without auto-calling /launch", async () => {
    api.mockResolvedValue(baseLesson as never);
    renderWithProviders(<StudyLearningRoute />, {
      route: "/study/learn/act_1",
      path: "/study/learn/:activityId",
      session: "learner",
    });

    expect(await screen.findByRole("heading", { name: "Sửa mạo từ trong câu" })).toBeTruthy();
    expect(api.mock.calls.every(([p, b]) => p === "/learning/act_1" && b === undefined)).toBe(true);
    expect(screen.getByRole("button", { name: "Bắt đầu buổi học" })).toBeTruthy();
  });

  it("routes SRS launch strictly on explicit click to /vocabulary/review/:sessionId?study_activity=:id", async () => {
    api.mockImplementation(async (path = "") => {
      if (path === "/learning/act_srs") {
        return { ...baseLesson, format: "vocabulary", title: "Ôn SRS nhóm 1" } as never;
      }
      if (path === "/learning/act_srs/launch") {
        return {
          ...baseLesson,
          format: "vocabulary",
          status: "active",
          vocabulary_session: "sess_99",
        } as never;
      }
      throw new Error(`Unexpected ${path}`);
    });

    renderWithProviders(<StudyLearningRoute />, {
      route: "/study/learn/act_srs",
      path: "/study/learn/:activityId",
      session: "learner",
      extraRoutes: [
        { path: "/vocabulary/review/:sessionId", element: <div data-testid="vocab-review-target">Vocab Focus</div> },
      ],
    });

    const startBtn = await screen.findByRole("button", { name: "Bắt đầu buổi học" });
    expect(api.mock.calls.some(([p]) => p?.endsWith("/launch"))).toBe(false);
    fireEvent.click(startBtn);
    expect(await screen.findByTestId("vocab-review-target")).toBeTruthy();
  });

  it("shows completed vocabulary lesson with /vocabulary/review/:sid link without launching", async () => {
    api.mockResolvedValue({
      ...baseLesson,
      format: "vocabulary",
      status: "completed",
      can_start: false,
      completion_source: "uc06_verified",
      vocabulary_session: "sess_done",
    } as never);

    renderWithProviders(<StudyLearningRoute />, {
      route: "/study/learn/act_done",
      path: "/study/learn/:activityId",
      session: "learner",
    });

    expect(await screen.findByRole("heading", { name: "Đã ghi nhận hoàn thành" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Xem lại chi tiết lượt ôn từ vựng" }).getAttribute("href")).toBe(
      "/vocabulary/review/sess_done?study_activity=act_done",
    );
    expect(api.mock.calls.some(([p]) => p?.endsWith("/launch"))).toBe(false);
  });

  it("keeps blocked future lessons in preview with reschedule link and never launches", async () => {
    api.mockResolvedValue({
      ...baseLesson,
      can_start: false,
      can_reschedule: true,
      blocked_reason: "Buổi này được xếp ngày 2026-11-14; hôm nay là 2026-11-13.",
    } as never);

    renderWithProviders(<StudyLearningRoute />, {
      route: "/study/learn/act_future",
      path: "/study/learn/:activityId",
      session: "learner",
    });

    expect(await screen.findByText(/Buổi này được xếp ngày 2026-11-14/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Đề xuất đổi lịch buổi này" }).getAttribute("href")).toBe(
      "/study?reschedule_activity=act_future",
    );
    expect(screen.queryByRole("button", { name: "Bắt đầu buổi học" })).toBeNull();
  });

  it("supports active practice draft + submission without losing state", async () => {
    let lessonState: LearningLesson = { ...baseLesson, status: "active" };
    api.mockImplementation(async (path = "", body) => {
      if (path === "/learning/act_1") return lessonState as never;
      if (path === "/learning/act_1/draft") {
        lessonState = { ...lessonState, draft: (body as { answer: string }).answer, version: 1 };
        return lessonState as never;
      }
      if (path === "/learning/act_1/submit") {
        lessonState = {
          ...lessonState,
          status: "completed",
          version: 2,
          completion_source: "writing_practice_verified",
          feedback: { summary: "Đã xem bài của bạn", next_step: "Vận dụng câu mới" },
        };
        return lessonState as never;
      }
      throw new Error(`Unexpected ${path}`);
    });

    renderWithProviders(<StudyLearningRoute />, {
      route: "/study/learn/act_1",
      path: "/study/learn/:activityId",
      session: "learner",
    });

    const box = await screen.findByLabelText("Bài luyện của bạn");
    fireEvent.change(box, { target: { value: "The city reduced pollution by half." } });
    fireEvent.click(screen.getByRole("button", { name: "Nộp bài luyện" }));

    await waitFor(() => expect(api.mock.calls.some(([p]) => p === "/learning/act_1/submit")).toBe(true));
    expect(await screen.findByRole("heading", { name: "Đã ghi nhận hoàn thành" })).toBeTruthy();
    expect(screen.getByText("Đã xem bài của bạn")).toBeTruthy();
    expect(screen.getByText("Vận dụng câu mới", { exact: false })).toBeTruthy();
  });

  it("restores saved feedback and opens the next lesson as a preview on a future date", async () => {
    api.mockResolvedValue({
      ...baseLesson,
      status: "completed",
      today: "2026-11-12",
      draft: "The city reduced pollution by half.",
      feedback: {
        summary: "Ý chính rõ ràng.",
        evidence: "The city reduced pollution by half.",
        corrections: [{ original: "by half", suggestion: "by 50 percent", reason: "Thử cách diễn đạt khác." }],
      },
      next_activity: { id: "act_2", title: "Vận dụng mới", date: "2026-11-13", due_today: false },
    } as never);

    renderWithProviders(<StudyLearningRoute />, {
      route: "/study/learn/act_1",
      path: "/study/learn/:activityId",
      session: "learner",
    });
    expect(await screen.findByText("Ý chính rõ ràng.")).toBeTruthy();
    expect(screen.getByText("by 50 percent")).toBeTruthy();
    expect(screen.getByText("Xem lại bài đã nộp")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Xem trước buổi tiếp theo" }).getAttribute("href")).toBe(
      "/study/learn/act_2",
    );
    expect(screen.getByRole("link", { name: "Chọn bài Writing để luyện ngay" }).getAttribute("href")).toBe(
      "/study?section=suggestions",
    );
  });

  it("renders explicit pending erasure state on 409 PENDING_ERASURE", async () => {
    api.mockRejectedValue(new StudyApiError("Đang chờ xóa.", "PENDING_ERASURE", 409, false));
    renderWithProviders(<StudyLearningRoute />, {
      route: "/study/learn/act_1",
      path: "/study/learn/:activityId",
      session: "learner",
    });
    expect(await screen.findByRole("heading", { name: "Tài khoản đang chờ xóa dữ liệu" })).toBeTruthy();
  });

  it("offers assessed assistance on a report drill and keeps its source revision", async () => {
    const active: LearningLesson = {
      ...baseLesson,
      status: "active",
      draft: "A draft already reviewed twice.",
      practice_attempts: 2,
      feedback: { summary: "Cần sửa thêm.", focus_outcome: "needs_work" },
      activity: {
        ...baseLesson.activity,
        report_practice: {
          skill: "writing",
          criterion: "CC",
          submission_id: "writing_1",
          publication_revision: 2,
          exercise: "practice",
        },
      },
    };
    api.mockImplementation(async (path, body) => {
      if (path === "/learning/act_1") return active as never;
      expect(path).toBe("/learning/act_1/submit");
      expect(body).toMatchObject({ allow_incomplete_focus: true, answer: active.draft });
      return { ...active, status: "completed", completion_source: "writing_practice_assisted" } as never;
    });
    renderWithProviders(<StudyLearningRoute />, {
      route: "/study/learn/act_1",
      path: "/study/learn/:activityId",
      session: "learner",
    });

    const assisted = await screen.findByRole("button", { name: "Ghi nhận bài luyện có hỗ trợ" });
    expect(screen.getByRole("link", { name: "Xem lần chấm nguồn" }).getAttribute("href")).toBe(
      "/reports?submission=writing_1&revision=2",
    );
    fireEvent.click(assisted);
    expect(await screen.findByRole("heading", { name: "Đã ghi nhận hoàn thành" })).toBeTruthy();
  });

  it("supports report_practice activities with manual completion without hitting inline submit", async () => {
    let completed = false;
    api.mockImplementation(async (path, body) => {
      if (path === "/learning/rep_1") {
        return {
          ...baseLesson,
          format: "report_practice",
          status: completed ? "completed" : "planned",
          completion_source: "learner_confirmed",
          activity: {
            ...baseLesson.activity,
            id: "rep_1",
            format: "report_practice",
            link: "/writing",
            report_practice: {
              skill: "writing",
              criterion: "TR",
              submission_id: "writing_1",
              publication_revision: 2,
            },
            instructions: "Viết lại 2 luận điểm chính cho tiêu chí TR.",
            done_when: "Bạn tự xác nhận đã thực hiện bài luyện.",
          },
        } as never;
      }
      if (path === "/activities/rep_1") {
        expect((body as { status: string }).status).toBe("completed");
        completed = true;
        return {} as never;
      }
      throw new Error(`Unexpected ${path}`);
    });

    renderWithProviders(<StudyLearningRoute />, {
      route: "/study/learn/rep_1",
      path: "/study/learn/:activityId",
      session: "learner",
    });

    expect(await screen.findByRole("heading", { name: "Bài luyện từ báo cáo tiến độ" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Mở phòng Writing" }).getAttribute("href")).toBe("/writing");
    expect(screen.getByRole("link", { name: "Xem lần chấm nguồn" }).getAttribute("href")).toBe(
      "/reports?submission=writing_1&revision=2",
    );
    fireEvent.click(screen.getByRole("button", { name: "Đánh dấu đã hoàn thành" }));
    expect(await screen.findByRole("heading", { name: "Đã tự xác nhận hoàn thành" })).toBeTruthy();
  });

  it("launches Speaking report_practice into UC03 practice-by-question mode without self-confirming", async () => {
    api.mockImplementation(async (path = "") => {
      if (path === "/learning/rep_spk") {
        return {
          ...baseLesson,
          format: "report_practice",
          status: "planned",
          destination: "/speaking?mode=review&section=parts&study_activity=rep_spk",
          activity: {
            ...baseLesson.activity,
            id: "rep_spk",
            title: "Luyện từ Báo cáo · Fluency and Coherence",
            format: "report_practice",
            link: "/speaking",
            instructions: "Tập trả lời theo trình tự ý chính, lý do và ví dụ.",
            report_practice: {
              skill: "speaking",
              criterion: "FC",
              submission_id: "sub_spk_1",
              publication_revision: 1,
            },
          },
        } as never;
      }
      if (path === "/learning/rep_spk/launch") {
        return {
          ...baseLesson,
          format: "report_practice",
          status: "active",
          destination: "/speaking?mode=review&section=parts&study_activity=rep_spk",
          activity: {
            ...baseLesson.activity,
            id: "rep_spk",
            format: "report_practice",
            link: "/speaking",
          },
        } as never;
      }
      throw new Error(`Unexpected ${path}`);
    });

    renderWithProviders(<StudyLearningRoute />, {
      route: "/study/learn/rep_spk",
      path: "/study/learn/:activityId",
      session: "learner",
      extraRoutes: [{ path: "/speaking", element: <div data-testid="uc03-speaking-target">UC03 Speaking</div> }],
    });

    const launchBtn = await screen.findByRole("button", { name: "Bắt đầu luyện Speaking" });
    expect(screen.queryByRole("button", { name: "Đánh dấu đã hoàn thành" })).toBeNull();
    expect(api.mock.calls.some(([p]) => p?.endsWith("/launch"))).toBe(false);

    fireEvent.click(launchBtn);
    expect(await screen.findByTestId("uc03-speaking-target")).toBeTruthy();
    expect(api.mock.calls.some(([p]) => p === "/learning/rep_spk/launch")).toBe(true);
  });

  it("displays uc03_verified completion message cleanly for completed Speaking lessons", async () => {
    api.mockResolvedValue({
      ...baseLesson,
      format: "report_practice",
      status: "completed",
      can_start: false,
      completion_source: "uc03_verified",
      speaking_run_id: "run_spk_99",
      activity: {
        ...baseLesson.activity,
        id: "rep_spk_done",
        format: "report_practice",
        link: "/speaking",
      },
    } as never);

    renderWithProviders(<StudyLearningRoute />, {
      route: "/study/learn/rep_spk_done",
      path: "/study/learn/:activityId",
      session: "learner",
    });

    expect(await screen.findByRole("heading", { name: "Đã ghi nhận hoàn thành" })).toBeTruthy();
    expect(screen.getByText(/Đã đối chiếu và ghi nhận tự động từ lượt luyện Speaking\./)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Luyện thêm Speaking" }).getAttribute("href")).toBe(
      "/speaking?mode=review&section=parts",
    );
  });

  it("keeps Speaking self_review transcript activity in manual self-review flow", async () => {
    api.mockResolvedValue({
      ...baseLesson,
      format: "report_practice",
      status: "planned",
      activity: {
        ...baseLesson.activity,
        id: "rep_spk_review",
        title: "Luyện từ Báo cáo · Speaking FC",
        format: "report_practice",
        link: "/speaking",
        instructions: "Đọc lại transcript đã chấm và gạch chân chỗ ngắt nhịp.",
        report_practice: {
          skill: "speaking",
          criterion: "FC",
          submission_id: "sub_spk_2",
          publication_revision: 1,
          exercise: "self_review",
        },
      },
    } as never);

    renderWithProviders(<StudyLearningRoute />, {
      route: "/study/learn/rep_spk_review",
      path: "/study/learn/:activityId",
      session: "learner",
    });

    expect(await screen.findByRole("heading", { name: "Bài luyện từ báo cáo tiến độ" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Đánh dấu đã hoàn thành" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Xem lần chấm nguồn" }).getAttribute("href")).toBe(
      "/reports?submission=sub_spk_2&revision=1",
    );
    expect(screen.queryByRole("button", { name: "Bắt đầu luyện Speaking" })).toBeNull();
  });
});
