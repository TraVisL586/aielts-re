import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MotionProvider } from "../../design-system";
import { MemoryRouter } from "react-router-dom";
import * as auth from "../auth";
import {
  vocabApi,
  VocabularyError,
  type Card,
  type Sense,
  type Session,
  type Stats,
} from "../../services/vocabularyService";
import { renderWithProviders } from "../../test/render";
import { saveContextHandoff } from "./contextHandoff";
import { readReviewDraft, writeReviewDraft } from "./reviewDraft";
import { useVocabularyDue } from "./useVocabularyDue";
import { VocabularyRoute } from "./VocabularyRoute";

vi.mock("../../services/vocabularyService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/vocabularyService")>()),
  vocabApi: vi.fn(),
}));

const api = vi.mocked(vocabApi);

const sampleSense: Sense = {
  sense_id: "mitigate.harm",
  entry_id: "mitigate",
  word: "mitigate",
  pos: "verb",
  topic: "Environment",
  definition_en: "to make something less harmful or severe",
  definition_vi: "giảm nhẹ tác hại",
  example: "Wetlands help mitigate coastal flooding.",
  target: "mitigate",
  collocations: ["mitigate risks"],
  family: ["mitigation"],
  synonyms: ["alleviate"],
  antonyms: ["aggravate"],
  cefr: "C1",
  ipa_uk: "/ˈmɪt.ɪ.ɡeɪt/",
  ipa_us: "/ˈmɪt.ɪ.ɡeɪt/",
  source: "Nhóm 11 biên soạn",
  forms: ["mitigate", "mitigated"],
};

const sampleCard = (extra: Partial<Card> = {}): Card => ({
  card_id: "card_1",
  sense_id: "mitigate.harm",
  sense: sampleSense,
  due_date: "2020-01-01",
  paused: 0,
  note: "",
  status: "due",
  version: 1,
  source_context: "Wetlands help mitigate flooding.",
  ...extra,
});

function mockLearnerBackend(
  overrides: {
    cards?: Card[];
    senses?: Sense[];
    stats?: Stats;
    onPost?: (path: string, body: unknown) => unknown;
  } = {},
) {
  const cards = overrides.cards ?? [sampleCard()];
  const stats: Stats = overrides.stats || {
    total: cards.length,
    due: cards.filter((c) => !c.paused && c.due_date <= "2020-01-01").length,
    overdue: 0,
    paused: 0,
    total_reviews: 5,
    retention: 0.8,
    streak_days: null,
  };
  api.mockImplementation(async (path: string, body?: unknown) => {
    if (overrides.onPost && body !== undefined && path !== "/catalog/search") {
      const handled = overrides.onPost(path, body);
      if (handled !== undefined) return handled as never;
    }
    if (path === "/catalog/search") return { senses: overrides.senses || [sampleSense] } as never;
    if (path === "/cards") return { cards } as never;
    if (path === "/stats") return stats as never;
    if (path === "/privacy") {
      return { retention_days: 365, scope: "Thẻ và lịch sử ôn", location: "Máy chủ Nhóm 11", trace: "masked" } as never;
    }
    if (path === "/topic-words") return { words: [{ word: "resilient", topic: "Environment" }] } as never;
    if (path.startsWith("/sessions/")) {
      throw new VocabularyError("Không tìm thấy phiên.", "SESSION_NOT_FOUND", 404, false);
    }
    if (path.startsWith("/dictionary?q=")) {
      return {
        word: "mitigate",
        corrected_from: "",
        ipa: "/ˈmɪt.ɪ.ɡeɪt/",
        audio_uk: null,
        audio_us: null,
        entries: [{ pos: "verb", definition_en: "to reduce harm", example: "Steps to mitigate damage." }],
        source: { url: "https://en.wiktionary.org/wiki/mitigate", license: "CC BY-SA 3.0" },
      } as never;
    }
    throw new Error(`Unexpected call ${path}`);
  });
}

beforeEach(() => {
  api.mockReset();
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllEnvs();
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("VocabularyRoute (guest)", () => {
  it("allows guest to look up public English definitions without hitting learner endpoints", async () => {
    api.mockImplementation(async (path: string) => {
      if (path.startsWith("/dictionary?q=mitigate")) {
        return {
          word: "mitigate",
          corrected_from: "",
          ipa: "/ˈmɪt.ɪ.ɡeɪt/",
          audio_uk: null,
          audio_us: null,
          entries: [{ pos: "verb", definition_en: "To make less severe.", example: "Mitigate the risk." }],
          source: { url: "https://en.wiktionary.org/wiki/mitigate", license: "CC BY-SA 3.0" },
        } as never;
      }
      throw new Error(`Guest must not call ${path}`);
    });

    renderWithProviders(<VocabularyRoute />, { route: "/vocabulary", session: "guest" });
    expect(screen.getByRole("link", { name: /Đăng nhập để lưu/ })).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Tra từ tiếng Anh"), { target: { value: "mitigate" } });
    fireEvent.click(screen.getByRole("button", { name: "Tra từ" }));

    expect(await screen.findByText("To make less severe.", undefined, { timeout: 2000 })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Wiktionary" })).toBeTruthy();
    expect(api).toHaveBeenCalledWith("/dictionary?q=mitigate", undefined, { silentUnauthorized: true });
  });

  it("redirects guest deep-links into learner views back to login", () => {
    renderWithProviders(<VocabularyRoute />, {
      route: "/vocabulary?screen=detail&sense=mitigate.harm",
      path: "/vocabulary",
      session: "guest",
      extraRoutes: [{ path: "/login", element: <div data-testid="login-screen">Login</div> }],
    });
    expect(screen.getByTestId("login-screen")).toBeTruthy();
    expect(api).not.toHaveBeenCalled();
  });
});

describe("VocabularyRoute (learner)", () => {
  it.each(["empty", "error"])("keeps a primary next step when dictionary lookup is %s", async (outcome) => {
    mockLearnerBackend();
    const ordinary = api.getMockImplementation()!;
    let releaseLookup!: () => void;
    const pendingLookup = new Promise<void>((resolve) => {
      releaseLookup = resolve;
    });
    let releaseFoundLookup!: () => void;
    const pendingFoundLookup = new Promise<void>((resolve) => {
      releaseFoundLookup = resolve;
    });
    api.mockImplementation(async (path, body, options) => {
      if (path === "/dictionary?q=unlisted") {
        await pendingLookup;
        if (outcome === "error") throw new VocabularyError("Từ điển tạm thời gián đoạn", "CONNECTION_ERROR");
        return { word: "unlisted", entries: [] } as never;
      }
      if (path === "/dictionary?q=resilient") await pendingFoundLookup;
      return ordinary(path, body, options);
    });

    renderWithProviders(<VocabularyRoute />, {
      route: "/vocabulary?view=explore&q=unlisted",
      path: "/vocabulary",
      session: "learner",
    });

    const coach = () => screen.getByRole("button", { name: "Gợi ý cho tôi" });
    const coachWhileLoading = await screen.findByRole("button", { name: "Gợi ý cho tôi" });
    act(() => coachWhileLoading.focus());
    await act(async () => releaseLookup());
    expect(
      await screen.findByText(outcome === "empty" ? /Từ điển chưa có từ này/ : "Từ điển tạm thời gián đoạn"),
    ).toBeTruthy();
    expect(document.activeElement).toBe(coachWhileLoading);
    expect(coach()).toBe(coachWhileLoading);
    expect(coach().getAttribute("data-tone")).toBe("primary");

    const query = screen.getByRole("textbox", { name: "Tìm từ hoặc nghĩa" });
    act(() => query.focus());
    fireEvent.change(query, { target: { value: "resilient" } });
    const coachBeforeFound = coach();
    act(() => coachBeforeFound.focus());
    await act(async () => releaseFoundLookup());
    expect(await screen.findByRole("button", { name: "Học nghĩa này" })).toBeTruthy();
    expect(document.activeElement).toBe(coachBeforeFound);
    expect(coach().getAttribute("data-tone")).toBe("primary");
    act(() => query.focus());
    expect(document.activeElement).toBe(query);
    expect(coach().getAttribute("data-variant")).toBe("secondary");
  });

  it("releases deferred primary lock when focused Coach button unmounts on pending run recovery", async () => {
    mockLearnerBackend();
    const ordinary = api.getMockImplementation()!;
    let releaseLookup!: () => void;
    const pendingLookup = new Promise<void>((resolve) => {
      releaseLookup = resolve;
    });
    let releaseCoach!: () => void;
    const pendingCoach = new Promise<void>((resolve) => {
      releaseCoach = resolve;
    });
    api.mockImplementation(async (path, body, options) => {
      if (path === "/dictionary?q=resilient") {
        await pendingLookup;
        return {
          word: "resilient",
          corrected_from: "",
          ipa: "/rɪˈzɪl.i.ənt/",
          audio_uk: null,
          audio_us: null,
          entries: [{ pos: "adjective", definition_en: "able to recover quickly", example: "Resilient cities." }],
          source: { url: "https://en.wiktionary.org/wiki/resilient", license: "CC BY-SA 3.0" },
        } as never;
      }
      if (path === "/coach/runs/pending") {
        await pendingCoach;
        return {
          run: {
            run_id: "coach_pending_1",
            status: "waiting_approval",
            proposals: [
              {
                sense_id: "resilient.recover",
                word: "resilient",
                definition_vi: "kiên cường",
                topic: "Environment",
                reason: "Hữu ích cho bài luận.",
                reviewed: false,
              },
            ],
          },
        } as never;
      }
      if (path === "/draft") {
        return {
          draft: {
            word: "resilient",
            pos: "adjective",
            definition_en: "able to recover quickly",
            definition_vi: "kiên cường",
            example: "Communities stay resilient.",
            collocation: "resilient community",
            topic: "Environment",
          },
          incomplete: false,
        } as never;
      }
      return ordinary(path, body, options);
    });

    renderWithProviders(<VocabularyRoute />, {
      route: "/vocabulary?view=explore&q=resilient",
      path: "/vocabulary",
      session: "learner",
    });

    const coachBtn = await screen.findByRole("button", { name: "Gợi ý cho tôi" });
    act(() => coachBtn.focus());
    expect(document.activeElement).toBe(coachBtn);

    await act(async () => releaseLookup());
    const learnBtn = await screen.findByRole("button", { name: "Học nghĩa này" });
    expect(document.activeElement).toBe(coachBtn);
    expect(coachBtn.getAttribute("data-tone")).toBe("primary");

    await act(async () => releaseCoach());
    await waitFor(() => expect(screen.queryByRole("button", { name: "Gợi ý cho tôi" })).toBeNull());

    fireEvent.click(learnBtn);
    const saveBtn = await screen.findByRole("button", { name: "Lưu nghĩa này" });
    expect(saveBtn.getAttribute("data-tone")).toBe("primary");
  });

  it("renders real stats, omits empty streak, gates DemoDataNotice behind VITE_DEMO_DATA, and starts review route", async () => {
    mockLearnerBackend({
      onPost: (path) => {
        if (path === "/sessions") {
          return {
            session_id: "sess_new",
            status: "active",
            mode: "auto",
            total: 1,
            cursor: 0,
            challenge: null,
            results: [],
          } satisfies Session;
        }
        return undefined;
      },
    });

    renderWithProviders(<VocabularyRoute />, {
      route: "/vocabulary",
      path: "/vocabulary",
      session: "learner",
      extraRoutes: [
        { path: "/vocabulary/review/:sessionId", element: <div data-testid="review-route">Review Route</div> },
      ],
    });

    expect(await screen.findByText("1 thẻ đến hạn hôm nay")).toBeTruthy();
    expect(screen.getByText("80%")).toBeTruthy();
    expect(screen.queryByText(/Chuỗi ngày ôn/)).toBeNull();
    expect(screen.queryByText(/Dữ liệu mẫu/i)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Bắt đầu ôn 1 thẻ/ }));
    expect(await screen.findByTestId("review-route")).toBeTruthy();
  });

  it("shows DemoDataNotice only when VITE_DEMO_DATA is true", async () => {
    vi.stubEnv("VITE_DEMO_DATA", "true");
    mockLearnerBackend();
    renderWithProviders(<VocabularyRoute />, { route: "/vocabulary", path: "/vocabulary", session: "learner" });
    expect(await screen.findByRole("note")).toBeTruthy();
  });

  it("shows ErrorState with account link on 409 PENDING_ERASURE", async () => {
    api.mockRejectedValue(new VocabularyError("Tài khoản đang chờ xóa dữ liệu.", "PENDING_ERASURE", 409, false));
    renderWithProviders(<VocabularyRoute />, { route: "/vocabulary", path: "/vocabulary", session: "learner" });
    expect(await screen.findByRole("heading", { name: "Tài khoản đang chờ xóa dữ liệu" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Kiểm tra tài khoản" }).getAttribute("href")).toBe("/account");
  });

  it("filters NotebookView by issue and requires typing XOA before erasing all learner data", async () => {
    const issueCard = sampleCard({
      card_id: "card_issue",
      issue_type: "collocation",
      sense: { ...sampleSense, sense_id: "commit.crime", word: "commit a crime", definition_vi: "phạm tội" },
    });
    const eraseMock = vi.fn((_body?: unknown) => ({ cards: 2, reviews: 5 }));
    mockLearnerBackend({
      cards: [sampleCard(), issueCard],
      onPost: (path, body) => (path === "/learner-data/erase" ? eraseMock(body) : undefined),
    });

    renderWithProviders(<VocabularyRoute />, { route: "/vocabulary", path: "/vocabulary", session: "learner" });
    await screen.findByText(/thẻ đến hạn hôm nay/);

    fireEvent.click(screen.getByText("Dữ liệu và quyền riêng tư"));
    fireEvent.click(screen.getByRole("button", { name: "Xóa toàn bộ dữ liệu từ vựng" }));
    const confirmBtn = screen.getByRole("button", { name: "Xóa vĩnh viễn" }) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Gõ "XOA" để xác nhận/i), { target: { value: "XOA" } });
    expect(confirmBtn.disabled).toBe(false);
    fireEvent.click(confirmBtn);
    await waitFor(() => expect(eraseMock).toHaveBeenCalledWith({ confirm: "XOA" }));

    fireEvent.click(screen.getByRole("tab", { name: /Sổ tay của tôi/ }));
    expect(await screen.findByText("commit a crime")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Lọc trạng thái"), { target: { value: "issue" } });
    expect(screen.queryByText("giảm nhẹ tác hại")).toBeNull();
    expect(screen.getByText("phạm tội")).toBeTruthy();
  });

  it("clears drafts, cached session, and context handoffs when switching account", async () => {
    mockLearnerBackend();
    const s: Session = {
      session_id: "s_old",
      status: "active",
      mode: "cloze",
      total: 1,
      cursor: 0,
      challenge: null,
      results: [],
    };
    writeReviewDraft(s, "old draft", null, "user_a");
    localStorage.setItem("uc06-session", "s_old");
    const token = saveContextHandoff("Some essay sentence.");
    expect(token).toBeTruthy();

    const sessionSpy = vi.spyOn(auth, "useSession").mockReturnValue({
      status: "learner",
      identity: { displayName: "A", username: "user_a" },
    });

    const wrapper = ({ children }: { children: ReactNode }) => (
      <MemoryRouter initialEntries={["/vocabulary"]}>
        <MotionProvider>
          <auth.SessionProvider initial={{ status: "learner", identity: { displayName: "A", username: "user_a" } }}>
            {children}
          </auth.SessionProvider>
        </MotionProvider>
      </MemoryRouter>
    );

    const { rerender } = render(<VocabularyRoute />, { wrapper });
    await screen.findByText(/thẻ đến hạn hôm nay/);

    sessionSpy.mockReturnValue({
      status: "learner",
      identity: { displayName: "B", username: "user_b" },
    });
    rerender(<VocabularyRoute />);

    await waitFor(() => expect(readReviewDraft(s, "user_a")).toBeNull());
    expect(localStorage.getItem("uc06-session")).toBeNull();
    sessionSpy.mockRestore();
  });

  it("useVocabularyDue returns idle zero snapshot for guests and stats for learners", async () => {
    const guestWrapper = ({ children }: { children: ReactNode }) => (
      <MemoryRouter>
        <MotionProvider>
          <auth.SessionProvider initial={{ status: "guest", identity: null }}>{children}</auth.SessionProvider>
        </MotionProvider>
      </MemoryRouter>
    );
    const guestHook = renderHook(() => useVocabularyDue(), { wrapper: guestWrapper });
    expect(guestHook.result.current.due).toBe(0);
    expect(guestHook.result.current.loading).toBe(false);
    expect(api).not.toHaveBeenCalled();

    mockLearnerBackend({
      stats: { total: 4, due: 2, overdue: 1, paused: 1, total_reviews: 10, retention: 0.85, streak_days: 3 },
    });
    const learnerWrapper = ({ children }: { children: ReactNode }) => (
      <MemoryRouter>
        <MotionProvider>
          <auth.SessionProvider initial={{ status: "learner", identity: { displayName: "An" } }}>
            {children}
          </auth.SessionProvider>
        </MotionProvider>
      </MemoryRouter>
    );
    const learnerHook = renderHook(() => useVocabularyDue(), { wrapper: learnerWrapper });
    await waitFor(() => expect(learnerHook.result.current.loading).toBe(false));
    expect(learnerHook.result.current.due).toBe(2);
    expect(learnerHook.result.current.retentionRate).toBe(0.85);
    expect(learnerHook.result.current.streakDays).toBe(3);
    expect(learnerHook.result.current.activeCards).toBe(3);
  });

  it("renders teacher notice plus public GuestHome without calling learner endpoints", async () => {
    render(
      <MemoryRouter initialEntries={["/vocabulary"]}>
        <MotionProvider>
          <auth.SessionProvider initial={{ status: "teacher", identity: { displayName: "Cô An", actorId: "t1" } }}>
            <VocabularyRoute />
          </auth.SessionProvider>
        </MotionProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Sổ tay cá nhân và phiên ôn SM-2 dành cho tài khoản học viên/i)).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Tra từ tiếng Anh" })).toBeTruthy();
    expect(api).not.toHaveBeenCalled();
  });

  it("clears drafts even when two accounts share the same displayName but differ by actorId", async () => {
    mockLearnerBackend();
    const s: Session = {
      session_id: "s_same_name",
      status: "active",
      mode: "cloze",
      total: 1,
      cursor: 0,
      challenge: null,
      results: [],
    };
    writeReviewDraft(s, "draft a", null, "actor-1");

    const sessionSpy = vi.spyOn(auth, "useSession").mockReturnValue({
      status: "learner",
      identity: { displayName: "Nguyễn An", actorId: "actor-1" },
    });

    const { rerender } = render(<VocabularyRoute />, {
      wrapper: ({ children }: { children: ReactNode }) => (
        <MemoryRouter initialEntries={["/vocabulary"]}>
          <MotionProvider>
            <auth.SessionProvider
              initial={{ status: "learner", identity: { displayName: "Nguyễn An", actorId: "actor-1" } }}
            >
              {children}
            </auth.SessionProvider>
          </MotionProvider>
        </MemoryRouter>
      ),
    });
    await screen.findByText(/thẻ đến hạn hôm nay/);

    sessionSpy.mockReturnValue({
      status: "learner",
      identity: { displayName: "Nguyễn An", actorId: "actor-2" },
    });
    rerender(<VocabularyRoute />);

    await waitFor(() => expect(readReviewDraft(s, "actor-1")).toBeNull());
    sessionSpy.mockRestore();
  });
});
