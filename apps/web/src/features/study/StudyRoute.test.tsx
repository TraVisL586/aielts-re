import { cleanup, fireEvent, renderHook, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MotionProvider } from "../../design-system";
import { studyApi, StudyApiError, type StudySnapshot } from "../../services/studyService";
import { renderWithProviders } from "../../test/render";
import { SessionProvider } from "../auth";
import { clearReturnContext } from "./studyPresentation";
import { StudyRoute } from "./StudyRoute";
import { useStudySnapshot } from "./useStudySnapshot";

vi.mock("../../services/studyService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/studyService")>()),
  studyApi: vi.fn(),
}));
vi.mock("./StudySuggestions", () => ({
  StudySuggestions: ({ initiallyOpen }: { initiallyOpen?: boolean }) => (
    <div data-testid="study-suggestions" data-open={String(Boolean(initiallyOpen))} />
  ),
}));
vi.mock("./StudySrsStatus", () => ({ StudySrsStatus: () => null }));

const api = vi.mocked(studyApi);

const snapshot: StudySnapshot = {
  revision: 0,
  context: 0,
  goal: null,
  memories: [],
  plans: [],
  ledger: [],
  pending_sources: 0,
  today: "2026-11-16",
  disclaimer: "Điểm ước lượng chỉ để luyện tập",
};

beforeEach(() => {
  api.mockReset();
  vi.unstubAllEnvs();
  clearReturnContext();
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

function view(route = "/study") {
  return renderWithProviders(<StudyRoute />, { route, path: "/study", session: "learner" });
}

describe("StudyRoute", () => {
  it("shows honest cold start and learner-set band goal label", async () => {
    api.mockResolvedValue(snapshot as never);
    view();
    await screen.findByText("Bắt đầu từ điều bạn hướng tới");
    fireEvent.click(screen.getByRole("button", { name: "Thiết lập mục tiêu" }));
    expect(screen.getByLabelText("Ngày thi")).toBeTruthy();
    expect(screen.getByText(/Mục tiêu bạn đặt \(Band\)/)).toBeTruthy();
  });

  it("renders ErrorState on load failure and 409 PENDING_ERASURE explicitly", async () => {
    api.mockRejectedValueOnce(new Error("Kho tạm thời không sẵn sàng"));
    view();
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tải lại trạng thái" })).toBeTruthy();
    cleanup();

    api.mockRejectedValueOnce(new StudyApiError("Đang chờ xóa.", "PENDING_ERASURE", 409, false));
    view();
    expect(await screen.findByRole("heading", { name: "Tài khoản đang chờ xóa dữ liệu" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Kiểm tra tài khoản" }).getAttribute("href")).toBe("/account");
  });

  it("supports proposal approve and optional-reason reject showing 422 on Field", async () => {
    const proposed: StudySnapshot = {
      ...snapshot,
      goal: { target_band: 6.5, exam_date: "2026-11-30", weekly_minutes: 180 },
      plans: [
        { id: "p1", status: "proposed", needs_review: false, reason: "Giữ quỹ giờ", activities: [], priorities: [] },
      ],
    };
    api.mockImplementation(async (path = "") => {
      if (path === "/plans/p1/decision") {
        throw new StudyApiError("Lý do bắt buộc ở backend cũ.", "VALIDATION_ERROR", 422, false);
      }
      return proposed as never;
    });

    view();
    await screen.findByRole("button", { name: "Áp dụng kế hoạch này" });
    expect(api.mock.calls.every(([, body]) => body === undefined)).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Từ chối đề xuất" }));
    expect(await screen.findByText("Lý do bắt buộc ở backend cũ.")).toBeTruthy();
  });

  it("opens suggestions and privacy sections from query params", async () => {
    api.mockResolvedValue({
      ...snapshot,
      goal: { target_band: 6.5, exam_date: "2026-12-20", weekly_minutes: 180 },
    } as never);

    view("/study?section=suggestions");
    const suggestions = await screen.findByTestId("study-suggestions");
    expect(suggestions.getAttribute("data-open")).toBe("true");
    cleanup();

    view("/study?section=privacy");
    const privacySummary = await screen.findByText("Dữ liệu & quyền riêng tư");
    expect((privacySummary.closest("details") as HTMLDetailsElement).open).toBe(true);
  });

  it("opens activity dialog via ?open_activity and supports lazy source view on memory item", async () => {
    const target = {
      id: "act_open",
      title: "Bài mở qua link",
      date: "2026-11-18",
      week: "2026-11-16",
      minutes: 25,
      status: "planned",
      link: "/writing",
    };
    api.mockImplementation(async (path = "") => {
      if (path === "/sources/att_1") {
        return { id: "att_1", essay: "Original essay text.", assessment: { corrections: [] } } as never;
      }
      return {
        ...snapshot,
        goal: { target_band: 6.5, exam_date: "2026-12-20", weekly_minutes: 180 },
        plans: [
          {
            id: "p",
            status: "applied",
            needs_review: false,
            reason: "Luyện tập",
            activities: [target],
            priorities: [],
          },
        ],
        memories: [
          {
            id: "mem_1",
            kind: "grammar",
            weakness: "Mạo từ không xác định",
            status: "active",
            count: 2,
            first_seen: "2026-11-10",
            last_seen: "2026-11-15",
            disputed: false,
            note: "",
            evidence: [{ attempt_id: "att_1", quote: "An university student", date: "2026-11-15" }],
          },
        ],
      } as never;
    });

    view("/study?open_activity=act_open");
    await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());
    expect(within(screen.getByRole("dialog")).getByRole("heading", { name: "Bài mở qua link" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Đóng chi tiết hoạt động" }));
    fireEvent.click(screen.getByRole("tab", { name: /Điểm cần cải thiện/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Xem bài nguồn" }));
    expect(await screen.findByText("Original essay text.")).toBeTruthy();
  });

  it("offers 1-click smart reschedule and opens proposal preview", async () => {
    const overdue = {
      id: "past-1",
      title: "Bài trễ hạn",
      date: "2026-11-15",
      week: "2026-11-09",
      minutes: 20,
      status: "planned",
      link: "/writing",
    };
    const todayAct = {
      id: "now-1",
      title: "Bài hôm nay",
      date: "2026-11-16",
      week: "2026-11-16",
      minutes: 20,
      status: "planned",
      link: "/vocabulary",
      stage: "vocabulary",
    };
    const baseData: StudySnapshot = {
      ...snapshot,
      today: "2026-11-16",
      goal: {
        target_band: 6.5,
        exam_date: "2026-12-20",
        weekly_minutes: 180,
        study_days: [0, 1, 2, 3, 4, 5, 6],
        time_basis: "daily",
        daily_minutes: 40,
      },
      plans: [
        {
          id: "p",
          status: "applied",
          overdue_count: 1,
          needs_review: false,
          reason: "Luyện tập",
          activities: [overdue, todayAct],
          priorities: [],
        },
      ],
    };
    const proposedData: StudySnapshot = {
      ...baseData,
      revision: 1,
      plans: [
        ...baseData.plans,
        {
          id: "prop-1",
          status: "proposed",
          needs_review: false,
          reason: "Đổi lịch",
          activities: [{ ...overdue, date: "2026-11-17", week: "2026-11-16" }, todayAct],
          priorities: [],
        },
      ],
    };
    api.mockImplementation(async (path = "") => (path.endsWith("/reschedule") ? proposedData : baseData) as never);

    view();
    const startLink = await screen.findByRole("link", { name: /Bắt đầu ôn SRS \(20 phút\)/ });
    expect(startLink.getAttribute("href")).toBe("/study/learn/now-1");
    fireEvent.change(screen.getByLabelText("Chọn tuần"), { target: { value: "2026-11-09" } });
    fireEvent.click(
      within(screen.getByRole("list", { name: "Bản đồ các buổi học" })).getByRole("button", { name: /Bài trễ hạn/ }),
    );
    const dlg = screen.getByRole("dialog");
    fireEvent.click(within(dlg).getByRole("button", { name: "Đề xuất dời sang 17/11" }));

    await waitFor(() =>
      expect(
        api.mock.calls.some(
          ([p, b]) => p === "/activities/past-1/reschedule" && (b as { date: string }).date === "2026-11-17",
        ),
      ).toBe(true),
    );
    expect(await screen.findByRole("button", { name: "Áp dụng kế hoạch này" })).toBeTruthy();
  });

  it("useStudySnapshot returns idle for guest and Hub summary for learner", async () => {
    const guestWrapper = ({ children }: { children: ReactNode }) => (
      <MemoryRouter>
        <MotionProvider>
          <SessionProvider initial={{ status: "guest", identity: null }}>{children}</SessionProvider>
        </MotionProvider>
      </MemoryRouter>
    );
    const guestHook = renderHook(() => useStudySnapshot(), { wrapper: guestWrapper });
    expect(guestHook.result.current.loading).toBe(false);
    expect(guestHook.result.current.goalConfigured).toBe(false);
    expect(api).not.toHaveBeenCalled();

    api.mockResolvedValue({
      ...snapshot,
      goal: { target_band: 7.0, exam_date: "2026-12-20", weekly_minutes: 180 },
      plans: [
        {
          id: "p",
          status: "applied",
          needs_review: false,
          reason: "Lộ trình",
          priorities: [],
          activities: [
            {
              id: "a1",
              date: "2026-11-16",
              week: "2026-11-16",
              minutes: 20,
              title: "Bước 1",
              link: "/writing",
              status: "completed",
            },
            {
              id: "a2",
              date: "2026-11-17",
              week: "2026-11-16",
              minutes: 20,
              title: "Bước 2",
              link: "/vocabulary",
              status: "planned",
            },
          ],
        },
      ],
    } as never);
    const learnerWrapper = ({ children }: { children: ReactNode }) => (
      <MemoryRouter>
        <MotionProvider>
          <SessionProvider initial={{ status: "learner", identity: { displayName: "An" } }}>{children}</SessionProvider>
        </MotionProvider>
      </MemoryRouter>
    );
    const learnerHook = renderHook(() => useStudySnapshot(), { wrapper: learnerWrapper });
    await waitFor(() => expect(learnerHook.result.current.loading).toBe(false));
    expect(learnerHook.result.current.targetBand).toBe(7.0);
    expect(learnerHook.result.current.completedCount).toBe(1);
    expect(learnerHook.result.current.totalWeekCount).toBe(2);
    expect(learnerHook.result.current.nextActivity?.id).toBe("a2");
  });
});
