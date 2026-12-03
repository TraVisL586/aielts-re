import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { studyApi } from "../../services/studyService";
import { vocabApi, VocabularyError, type Session } from "../../services/vocabularyService";
import { renderWithProviders } from "../../test/render";
import { writeReviewDraft } from "./reviewDraft";
import { VocabularyReviewRoute } from "./VocabularyReviewRoute";

vi.mock("../../services/vocabularyService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/vocabularyService")>()),
  vocabApi: vi.fn(),
}));

vi.mock("../../services/studyService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/studyService")>()),
  studyApi: vi.fn(),
}));

const api = vi.mocked(vocabApi);
const studyMock = vi.mocked(studyApi);

const activeSession = (extra: Partial<Session> = {}): Session => ({
  session_id: "sess_1",
  status: "active",
  mode: "cloze",
  total: 2,
  cursor: 0,
  skipped: 0,
  challenge: {
    challenge_id: "ch_1",
    mode: "cloze",
    prompt: "New policies can ___ flood risks.",
    topic: "Environment",
    hinted: false,
    revealed: false,
  },
  results: [],
  ...extra,
});

const completedSession: Session = {
  ...activeSession(),
  status: "completed",
  cursor: 2,
  challenge: null,
  results: [
    {
      sense_id: "mitigate.harm",
      word: "mitigate",
      definition_vi: "giảm nhẹ",
      mode: "cloze",
      label: "correct",
      grade: 5,
      message: "Chính xác.",
      expected: "mitigate",
      example: "New policies can mitigate flood risks.",
      target: "mitigate",
      event_id: "ev_1",
      due_date: "2026-11-12",
      automatic: true,
    },
  ],
};

beforeEach(() => {
  api.mockReset();
  studyMock.mockReset();
  sessionStorage.clear();
});

afterEach(cleanup);

describe("VocabularyReviewRoute", () => {
  it("loads session, restores saved draft for the same owner, and submits answer to summary", async () => {
    const s = activeSession();
    writeReviewDraft(s, "mitigate", null, "learner");
    api.mockImplementation(async (path: string) => {
      if (path === "/sessions/sess_1") return s as never;
      if (path === "/stats")
        return { total: 1, due: 1, overdue: 0, paused: 0, total_reviews: 0, retention: null } as never;
      if (path === "/sessions/sess_1/answer") {
        return {
          session: completedSession,
          feedback: completedSession.results[0],
          clarification: "Hoàn thành phiên ôn.",
        } as never;
      }
      throw new Error(`Unexpected ${path}`);
    });

    studyMock.mockResolvedValue({
      id: "act_vocab_1",
      title: "Ôn từ",
      status: "completed",
      vocabulary_session: "sess_1",
    } as never);

    renderWithProviders(<VocabularyReviewRoute />, {
      route: "/vocabulary/review/sess_1?study_activity=act_vocab_1",
      path: "/vocabulary/review/:sessionId",
      session: { status: "learner", identity: { displayName: "An", username: "learner" } },
    });

    expect(await screen.findByText(/Buổi ôn từ lộ trình của bạn/)).toBeTruthy();
    const input = await screen.findByRole("textbox");
    expect((input as HTMLInputElement).value).toBe("mitigate");

    fireEvent.submit(input.closest("form")!);
    expect(await screen.findByRole("region", { name: "Phản hồi câu trả lời" })).toBeTruthy();
    expect(screen.queryByText(/Đã tự ghi nhận hoàn thành từ buổi ôn/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Xem tổng kết" }));
    expect(await screen.findByText(/Đã tự ghi nhận hoàn thành từ buổi ôn/)).toBeTruthy();
    expect(screen.queryByText("Buổi ôn từ lộ trình của bạn")).toBeNull();
    expect(screen.getByRole("link", { name: "Xem kết quả buổi học" }).getAttribute("href")).toBe(
      "/study/learn/act_vocab_1",
    );
    expect(screen.getByRole("button", { name: "Về ôn hôm nay" }).getAttribute("data-tone")).toBe("primary");
  });

  it("asks for confirmation when stopping early and transitions to summary", async () => {
    const s = activeSession();
    api.mockImplementation(async (path: string) => {
      if (path === "/sessions/sess_1") return s as never;
      if (path === "/stats")
        return { total: 1, due: 1, overdue: 0, paused: 0, total_reviews: 0, retention: null } as never;
      if (path === "/sessions/sess_1/end") return completedSession as never;
      throw new Error(`Unexpected ${path}`);
    });

    renderWithProviders(<VocabularyReviewRoute />, {
      route: "/vocabulary/review/sess_1",
      path: "/vocabulary/review/:sessionId",
      session: "learner",
    });

    fireEvent.click(await screen.findByRole("button", { name: "Kết thúc sớm" }));
    expect(await screen.findByRole("heading", { name: "Dừng ở đây cũng được" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Kết thúc và xem tổng kết" }));

    await waitFor(() => expect(api).toHaveBeenCalledWith("/sessions/sess_1/end", {}));
    expect(await screen.findByText(/Kết quả và lịch ôn tiếp theo đã được lưu/)).toBeTruthy();
  });

  it.each([null, 0, 2])("uses only updated due stats on the summary (%s due)", async (remaining) => {
    let answered = false;
    let finishStats!: () => void;
    const refreshedStats = new Promise<{ due: number }>((resolve, reject) => {
      finishStats = () => {
        if (remaining === null) reject(new VocabularyError("Mất kết nối", "CONNECTION_ERROR"));
        else resolve({ due: remaining });
      };
    });
    const finished = { ...completedSession, total: 1, cursor: 1 };
    api.mockImplementation(async (path) => {
      if (path === "/sessions/sess_1") return activeSession({ total: 1 }) as never;
      if (path === "/stats") return (answered ? await refreshedStats : { due: 1 }) as never;
      if (path === "/sessions/sess_1/answer") {
        answered = true;
        return { session: finished, feedback: finished.results[0] } as never;
      }
      throw new Error(`Unexpected ${path}`);
    });

    const { router } = renderWithProviders(<VocabularyReviewRoute />, {
      route: "/vocabulary/review/sess_1",
      path: "/vocabulary/review/:sessionId",
      session: "learner",
      extraRoutes: [{ path: "/vocabulary", element: <p>Ôn hôm nay</p> }],
    });

    const input = await screen.findByRole("textbox");
    fireEvent.change(input, { target: { value: "mitigate" } });
    fireEvent.submit(input.closest("form")!);
    fireEvent.click(await screen.findByRole("button", { name: "Xem tổng kết" }));

    const goHome = () => screen.getByRole("button", { name: "Về ôn hôm nay" });
    const reviewMore = () => screen.queryByRole("button", { name: "Ôn thêm thẻ đến hạn" });
    const homeWhileLoading = goHome();
    expect(homeWhileLoading.getAttribute("data-tone")).toBe("primary");
    expect(reviewMore()).toBeNull();
    act(() => homeWhileLoading.focus());

    await act(async () => finishStats());

    expect(document.activeElement).toBe(homeWhileLoading);
    expect(goHome()).toBe(homeWhileLoading);
    if (remaining === 2) {
      expect(reviewMore()?.getAttribute("data-variant")).toBe("secondary");
      const outsideActions = screen.getByRole("button", { name: "Xem chi tiết mitigate" });
      act(() => outsideActions.focus());
      expect(document.activeElement).toBe(outsideActions);
      expect(reviewMore()?.getAttribute("data-tone")).toBe("primary");
      expect(goHome().getAttribute("data-variant")).toBe("secondary");
    } else {
      expect(goHome().getAttribute("data-tone")).toBe("primary");
      expect(reviewMore()).toBeNull();
    }

    act(() => goHome().focus());
    fireEvent.click(document.activeElement!);
    expect(router.state.location.pathname).toBe("/vocabulary");
    expect(api.mock.calls.some(([path]) => path === "/sessions")).toBe(false);
  });

  it("reloads session gracefully when backend returns STALE_CHALLENGE", async () => {
    const s = activeSession();
    const updated = activeSession({ cursor: 1 });
    let fetchCount = 0;
    api.mockImplementation(async (path: string) => {
      if (path === "/sessions/sess_1") {
        fetchCount += 1;
        return (fetchCount === 1 ? s : updated) as never;
      }
      if (path === "/stats")
        return { total: 2, due: 2, overdue: 0, paused: 0, total_reviews: 0, retention: null } as never;
      if (path === "/sessions/sess_1/answer") throw new VocabularyError("Cũ", "STALE_CHALLENGE", 409);
      throw new Error(`Unexpected ${path}`);
    });

    renderWithProviders(<VocabularyReviewRoute />, {
      route: "/vocabulary/review/sess_1",
      path: "/vocabulary/review/:sessionId",
      session: "learner",
    });

    const input = await screen.findByRole("textbox");
    fireEvent.change(input, { target: { value: "mitigate" } });
    fireEvent.submit(input.closest("form")!);

    expect(await screen.findByText(/Buổi ôn vừa thay đổi ở một tab khác/)).toBeTruthy();
  });

  it("renders explicit pending erasure state on 409 PENDING_ERASURE", async () => {
    api.mockImplementation(async (path: string) => {
      if (path === "/sessions/sess_1") {
        throw new VocabularyError("Tài khoản đang trong thời gian chờ xóa dữ liệu.", "PENDING_ERASURE", 409, false);
      }
      throw new Error(`Unexpected ${path}`);
    });

    renderWithProviders(<VocabularyReviewRoute />, {
      route: "/vocabulary/review/sess_1",
      path: "/vocabulary/review/:sessionId",
      session: "learner",
    });

    expect(await screen.findByRole("heading", { name: "Tài khoản đang chờ xóa dữ liệu" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Kiểm tra tài khoản" }).getAttribute("href")).toBe("/account");
  });

  it("recognition card uses rotateY flip container and never leaks solution before reveal", async () => {
    const recognitionChallenge = {
      challenge_id: "ch_rec_1",
      mode: "recognition" as const,
      prompt: "mitigate",
      topic: "Environment",
      hinted: false,
      revealed: false,
      solution: "giảm nhẹ (bí mật trước khi lật)",
    };
    const hiddenSession = activeSession({ mode: "recognition", challenge: recognitionChallenge });
    const revealedSession = activeSession({
      mode: "recognition",
      challenge: { ...recognitionChallenge, revealed: true },
    });
    api.mockImplementation(async (path: string) => {
      if (path === "/sessions/sess_1") return hiddenSession as never;
      if (path === "/sessions/sess_1/answer") return { session: revealedSession, feedback: null } as never;
      throw new Error(`Unexpected ${path}`);
    });

    const { container } = renderWithProviders(<VocabularyReviewRoute />, {
      route: "/vocabulary/review/sess_1",
      path: "/vocabulary/review/:sessionId",
      session: "learner",
    });

    const revealBtn = await screen.findByRole("button", { name: "Lật thẻ xem nghĩa" });
    expect(screen.queryByText(recognitionChallenge.solution)).toBeNull();
    expect(container.querySelector('[data-flipped="false"]')).toBeTruthy();

    fireEvent.click(revealBtn);
    await waitFor(() => expect(container.querySelector('[data-flipped="true"]')).toBeTruthy());
    expect(screen.getByText(recognitionChallenge.solution)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tôi đã nhớ" })).toBeTruthy();
  });
});
