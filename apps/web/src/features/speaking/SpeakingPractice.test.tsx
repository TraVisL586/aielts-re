import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FocusModeProvider } from "../../app/providers/FocusModeProvider";
import { compliance } from "../../design-system";
import { ApiError, GuestTrialExhaustedError } from "../../services/http";
import { PracticeTools } from "./PracticeTools";
import { MockView, PracticeView } from "./SpeakingPractice";
import { SpeakingRoom } from "./SpeakingRoom";
import { SpeakingRoute } from "./SpeakingRoute";

const mockApi = vi.hoisted(() => ({
  currentMock: vi.fn(),
  voices: vi.fn(),
  startMock: vi.fn(),
  resume: vi.fn(),
  discard: vi.fn(),
  configuration: vi.fn(),
  checkConnection: vi.fn(),
  topics: vi.fn(),
  topicDetail: vi.fn(),
  history: vi.fn(),
  trial: vi.fn(),
  practiceQuestion: vi.fn(),
  assessPractice: vi.fn(),
  assessPracticePart: vi.fn(),
}));

const mockSession = vi.hoisted(() => ({
  current: {
    status: "learner" as "learner" | "guest",
    identity: { actorId: "learner-1", role: "learner" as const, displayName: "Học viên thử" } as {
      actorId: string;
      role: "learner";
      displayName: string;
    } | null,
  },
}));

const mockStudyApi = vi.hoisted(() => vi.fn());

const mockCheckMicrophone = vi.hoisted(() => vi.fn());

vi.mock("../auth", () => ({
  loginHref: (next: string) => `/login?next=${encodeURIComponent(next)}`,
  useSession: () => mockSession.current,
}));

vi.mock("../study", () => ({
  useStudySnapshot: () => ({ targetBand: 7.0 }),
}));

vi.mock("../../services/speakingService", () => ({
  speakingApi: mockApi,
}));

vi.mock("../../services/studyService", () => ({
  studyApi: mockStudyApi,
}));

vi.mock("./speakingDevices", () => ({
  checkSpeakingMicrophone: mockCheckMicrophone,
}));

vi.mock("./AudioInput", async (importOriginal) => {
  const { AudioInput } = await importOriginal<typeof import("./AudioInput")>();
  return {
    AudioInput: (props: Parameters<typeof AudioInput>[0]) => (
      <>
        <AudioInput {...props} />
        {!props.disabled && (
          <button type="button" onClick={() => props.onChange(new Blob(["fixture"], { type: "audio/wav" }))}>
            Giả lập ghi âm xong
          </button>
        )}
        {props.onTimeLimit && (
          <button
            type="button"
            onClick={() => {
              const audio = new Blob(["fixture"], { type: "audio/wav" });
              props.onChange(audio);
              props.onTimeLimit?.(audio);
            }}
          >
            Giả lập hết giờ
          </button>
        )}
      </>
    ),
  };
});

function renderMockView() {
  return render(
    <MemoryRouter>
      <FocusModeProvider>
        <MockView targetBand={7.0} onHistoryChange={vi.fn()} />
      </FocusModeProvider>
    </MemoryRouter>,
  );
}

describe("MockView — gộp Phòng thi thử và Kiểm tra thiết bị, chỉ thi bằng ghi âm WAV", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSession.current = {
      status: "learner",
      identity: { actorId: "learner-1", role: "learner", displayName: "Học viên thử" },
    };
    mockApi.voices.mockResolvedValue([{ id: "david", name: "Microsoft David Desktop", lang: "en-US" }]);
    mockApi.configuration.mockResolvedValue({
      provider: "9router",
      key_configured: true,
      reachable: true,
      missing: [],
      models: { assessment: "gemini-2.5-flash" },
    });
    mockCheckMicrophone.mockResolvedValue({ label: "USB Studio Mic" });
  });

  it("hiển thị 1 block thống nhất, bỏ chọn văn bản & tùy chọn giữ WAV riêng, yêu cầu tick đồng ý thu âm trước khi vào phiên", async () => {
    mockApi.currentMock.mockResolvedValue({
      id: "1".repeat(32),
      topic_id: "learning",
      topic_available: true,
      audio_required: true,
      retain_audio: true,
      part: 2,
      revision: 4,
      status: "active",
      question: { id: "learning:p2", part: 2, prompt: "Describe a skill.", cues: [], prepare_seconds: 60 },
      question_since: 0,
      turns: Array.from({ length: 4 }, (_, index) => ({
        id: index + 1,
        part: 1,
        question: `Q${index + 1}`,
        transcript: "Answer",
      })),
    });

    const { container } = renderMockView();

    await screen.findByText("Đã lưu 4/9 lượt trả lời");
    expect(screen.getByRole("heading", { name: "Phòng thi thử" })).toBeTruthy();
    expect(screen.getByText("Đang có phiên dở dang")).toBeTruthy();
    expect(screen.getByText("Chế độ: Ghi âm")).toBeTruthy();
    expect(screen.getByText("Tiến độ bài thi (Part 1 → Part 2)")).toBeTruthy();
    expect(screen.getByText("44%")).toBeTruthy();

    // Không có lựa chọn Văn bản hay checkbox giữ WAV riêng
    expect(screen.queryByLabelText("Hình thức trả lời")).toBeNull();
    expect(screen.queryByRole("checkbox", { name: /Giữ bản ghi WAV/ })).toBeNull();

    // Nút khôi phục và bắt đầu phiên mới bị khóa cho đến khi học viên tick đồng ý thu âm
    const resumeButton = screen.getByRole("button", { name: "Khôi phục phiên đã lưu" }) as HTMLButtonElement;
    const replaceButton = screen.getByRole("button", { name: "Bắt đầu phiên mới" }) as HTMLButtonElement;
    expect(resumeButton.disabled).toBe(true);
    expect(replaceButton.disabled).toBe(true);

    const consentBox = screen.getByRole("checkbox", { name: /Tôi đồng ý để AI thu và xử lý bản ghi âm/ });
    fireEvent.click(consentBox);
    expect(resumeButton.disabled).toBe(false);
    expect(replaceButton.disabled).toBe(false);

    // Phần kiểm tra thiết bị nằm chung trong cùng 1 block ngoài
    const outerSection = container.querySelector('section[aria-labelledby="mock-lobby-title"]');
    const deviceSection = outerSection?.querySelector('section[aria-labelledby="mock-device-title"]');
    const footer = outerSection?.querySelector("footer");
    expect(outerSection).not.toBeNull();
    expect(deviceSection).not.toBeNull();
    expect(footer).not.toBeNull();
    expect(screen.getByLabelText("Giọng giám khảo AI")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Thử loa / tai nghe" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByText("Chưa thử micro")).toBeTruthy();

    // Thử micro cập nhật trạng thái sang Thiết bị sẵn sàng và hiển thị tên micro đang dùng
    fireEvent.click(screen.getByRole("button", { name: "Thử micro" }));
    await waitFor(() => expect(screen.getByText("Thiết bị sẵn sàng")).toBeTruthy());
    expect(screen.getByText("Micro đang dùng: USB Studio Mic")).toBeTruthy();

    expect(screen.queryByText("Tùy chọn thi")).toBeNull();
    expect(screen.getByText("Quản lý phiên")).toBeTruthy();
    expect(screen.getByText("Kết nối AI · Cấu hình backend")).toBeTruthy();
    expect(screen.getByText("Tự động lưu tiến độ sau mỗi câu trả lời")).toBeTruthy();
  });

  it("bắt đầu thi thử luôn dùng chế độ ghi âm WAV (retain_audio=true, audio_required=true) sau khi tick đồng ý", async () => {
    mockApi.currentMock.mockResolvedValue(null);
    mockApi.startMock.mockResolvedValue({
      state: {
        id: "2".repeat(32),
        topic_id: "learning",
        audio_required: true,
        retain_audio: true,
        part: 1,
        revision: 0,
        status: "active",
        question: { id: "learning:p1-1", part: 1, prompt: "What skill do you enjoy?", cues: [], prepare_seconds: 0 },
        question_since: 0,
        turns: [],
      },
      token: null,
    });

    renderMockView();

    await screen.findByRole("heading", { name: "Đề thi thử ngẫu nhiên" });
    const startButton = screen.getByRole("button", { name: "Bắt đầu thi thử" }) as HTMLButtonElement;
    expect(startButton.disabled).toBe(true);
    expect(screen.queryByLabelText("Hình thức trả lời")).toBeNull();
    expect(screen.queryByRole("checkbox", { name: /Giữ bản ghi WAV/ })).toBeNull();

    fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đồng ý để AI thu và xử lý bản ghi âm/ }));
    expect(startButton.disabled).toBe(false);
    fireEvent.click(startButton);

    await waitFor(() => expect(mockApi.startMock).toHaveBeenCalledWith(true, undefined, true));
    expect(mockCheckMicrophone).toHaveBeenCalledTimes(1);
  });

  it("SpeakingRoom cũng yêu cầu tick đồng ý thu âm trước khi vào phòng hội thoại", () => {
    render(
      <MemoryRouter>
        <FocusModeProvider>
          <SpeakingRoom topics={[]} />
        </FocusModeProvider>
      </MemoryRouter>,
    );

    const enterButton = screen.getByRole("button", { name: "Vào phòng luyện nói" }) as HTMLButtonElement;
    expect(enterButton.disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đồng ý để AI thu và xử lý giọng nói/ }));
    expect(enterButton.disabled).toBe(false);
  });

  it("chỉ hiển thị Ghi chú chuẩn bị ở Part 2 (ẩn ở Part 1 và Part 3) và có ghi chú khi thi thử đến Part 2", async () => {
    const { rerender, unmount } = render(<PracticeTools part={1} />);
    expect(screen.getByText("Gợi ý triển khai")).toBeTruthy();
    expect(screen.queryByText(/Ghi chú chuẩn bị/)).toBeNull();

    rerender(<PracticeTools part={3} />);
    expect(screen.queryByText(/Ghi chú chuẩn bị/)).toBeNull();

    rerender(<PracticeTools part={2} />);
    expect(screen.getByText("Ghi chú chuẩn bị (Part 2)")).toBeTruthy();
    unmount();

    // Thi thử khôi phục đúng Part 2 sẽ hiện khung Ghi chú chuẩn bị (Part 2)
    const part2State = {
      id: "9".repeat(32),
      topic_id: "learning",
      topic_available: true,
      audio_required: true,
      retain_audio: true,
      part: 2,
      revision: 4,
      status: "active",
      question: {
        id: "learning:p2",
        part: 2,
        prompt: "Describe a skill you learned.",
        cues: ["How you learned it"],
        prepare_seconds: 60,
      },
      question_since: 0,
      turns: Array.from({ length: 4 }, (_, index) => ({
        id: index + 1,
        part: 1,
        question: `Q${index + 1}`,
        transcript: "Answer",
      })),
    };
    mockApi.currentMock.mockResolvedValue(part2State);
    mockApi.resume.mockResolvedValue(part2State);

    renderMockView();
    await screen.findByText("Đã lưu 4/9 lượt trả lời");
    fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đồng ý để AI thu và xử lý bản ghi âm/ }));
    fireEvent.click(screen.getByRole("button", { name: "Khôi phục phiên đã lưu" }));

    await screen.findByRole("heading", { name: "Describe a skill you learned." });
    expect(screen.getByText(/Ghi chú chuẩn bị \(Part 2\)/)).toBeTruthy();
    expect(screen.getByLabelText("Ghi chú chuẩn bị cho Part 2")).toBeTruthy();
    expect(screen.queryByText("Gợi ý triển khai")).toBeNull();
  });

  it("mở /speaking?study_activity=... tự vào Ôn luyện từng Part và hiển thị ngữ cảnh buổi học UC05 (không tự hoàn thành)", async () => {
    mockApi.topics.mockResolvedValue([
      {
        id: "learning",
        title: "Learning a skill",
        source: "Nhóm 11 tự soạn",
        license: "SE373 group-authored",
        question_count: 3,
        part_counts: { "1": 1, "2": 1, "3": 1 },
      },
    ]);
    mockApi.history.mockResolvedValue({ entries: [], total: 0, summaries: [] });
    mockStudyApi.mockResolvedValue({
      activity: {
        id: "act_spk_1",
        title: "Luyện từ Báo cáo · Fluency and Coherence",
        link: "/speaking",
        format: "report_practice",
        status: "active",
        date: "2026-11-23",
        week: "2026-11-23",
        minutes: 20,
        instructions: "Tập trả lời theo trình tự ý chính, lý do và ví dụ.",
        report_practice: {
          skill: "speaking",
          criterion: "FC",
          submission_id: "sub_1",
          publication_revision: 1,
        },
      },
      title: "Luyện từ Báo cáo · Fluency and Coherence",
      planned: true,
      can_start: true,
      blocked_reason: "",
      format: "report_practice",
      status: "active",
      version: 0,
      revision: 1,
      draft: "",
      steps: ["Tập trả lời theo trình tự ý chính, lý do và ví dụ."],
      min_words: 4,
    });

    render(
      <MemoryRouter initialEntries={["/speaking?study_activity=act_spk_1"]}>
        <FocusModeProvider>
          <SpeakingRoute />
        </FocusModeProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Buổi luyện theo lộ trình học")).toBeTruthy();
    expect(screen.getByText("Tiêu chí FC")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Luyện từ Báo cáo · Fluency and Coherence" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Về buổi học" }).getAttribute("href")).toBe("/study/learn/act_spk_1");
    expect(screen.getByText(/chỉ mở trang không tính hoàn thành/)).toBeTruthy();
    // Mở ở chế độ Ôn luyện từng Part (hiện thư viện chủ đề), không ép thi full mock 3 part
    expect(await screen.findByText("Learning a skill")).toBeTruthy();
    expect(mockStudyApi).toHaveBeenCalledTimes(1);
    expect(mockStudyApi.mock.calls[0]?.[0]).toBe("/learning/act_spk_1");
    expect(mockStudyApi.mock.calls[0]?.[1]).toBeUndefined();
  });

  it("PracticeView cảnh báo khi study_activity không phải hoạt động Speaking", async () => {
    mockStudyApi.mockResolvedValue({
      activity: {
        id: "act_wrt_1",
        title: "Luyện Writing TR",
        link: "/writing",
        format: "report_practice",
        status: "active",
        date: "2026-11-23",
        week: "2026-11-23",
        minutes: 20,
      },
      title: "Luyện Writing TR",
      planned: true,
      can_start: true,
      blocked_reason: "",
      format: "report_practice",
      status: "active",
      version: 0,
      revision: 1,
      draft: "",
      steps: ["Lập dàn ý Task 2."],
      min_words: 4,
    });

    render(
      <MemoryRouter>
        <FocusModeProvider>
          <PracticeView
            topics={[]}
            topicsLoading={false}
            topicsError=""
            retryTopics={vi.fn()}
            targetBand={7.0}
            studyActivityId="act_wrt_1"
            onHistoryChange={vi.fn()}
          />
        </FocusModeProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Buổi học này không phải hoạt động luyện Speaking.")).toBeTruthy();
  });

  it("mở /speaking?study_activity=...&question=... tự tải và mở đúng câu Speaking được giao", async () => {
    mockApi.topics.mockResolvedValue([
      {
        id: "learning",
        title: "Learning a skill",
        source: "self_written",
        source_label: "SE373",
        author: "Nhóm 11",
        license: "SE373 group-authored",
      },
    ]);
    mockApi.topicDetail.mockResolvedValue({
      id: "learning",
      title: "Learning a skill",
      source: "self_written",
      source_label: "SE373",
      author: "Nhóm 11",
      license: "SE373 group-authored",
      questions: [
        { id: "learning:p1-1", part: 1, prompt: "What skill do you enjoy?", cues: [], prepare_seconds: 0 },
        { id: "learning", part: 2, prompt: "Describe a skill you learned.", cues: ["How"], prepare_seconds: 60 },
      ],
    });
    mockApi.history.mockResolvedValue({ entries: [], total: 0, summaries: [] });
    mockStudyApi.mockResolvedValue({
      activity: {
        id: "act_spk_2",
        title: "Luyện từ Báo cáo · Pronunciation",
        link: "/speaking",
        format: "speaking",
        resource_id: "learning:p1-1",
        status: "active",
        date: "2026-11-23",
        week: "2026-11-23",
        minutes: 20,
        instructions: "Luyện phát âm rõ nguyên âm và trọng âm.",
        report_practice: {
          skill: "speaking",
          criterion: "PR",
          submission_id: "sub_2",
          publication_revision: 1,
          exercise: "practice",
        },
      },
      title: "Luyện từ Báo cáo · Pronunciation",
      planned: true,
      can_start: true,
      blocked_reason: "",
      format: "speaking",
      status: "active",
      version: 0,
      revision: 1,
      draft: "",
      steps: ["Luyện phát âm rõ nguyên âm và trọng âm."],
      min_words: 4,
    });

    render(
      <MemoryRouter
        initialEntries={["/speaking?mode=review&section=parts&study_activity=act_spk_2&question=learning:p1-1"]}
      >
        <FocusModeProvider>
          <SpeakingRoute />
        </FocusModeProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: "What skill do you enjoy?" })).toBeTruthy();
    expect(mockApi.topicDetail).toHaveBeenCalledWith("learning");
    expect(screen.getByText(/Đã mở đúng câu Speaking được giao trong buổi học/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Chọn lại chủ đề" }));
    expect(await screen.findByRole("heading", { name: "Chọn chủ đề để luyện tập" })).toBeTruthy();
    expect(screen.queryByText(/Đã mở đúng câu Speaking được giao trong buổi học/)).toBeNull();
    expect(screen.getByText(/Chọn một chủ đề và câu hỏi bên dưới/)).toBeTruthy();
  });

  it("giữ câu Part 2 được UC05 giao để chấm sau khi hết giờ", async () => {
    const topic = {
      id: "learning",
      title: "Learning a skill",
      source: "self_written",
      license: "SE373 group-authored",
    };
    const question = {
      id: "learning",
      part: 2,
      prompt: "Describe a skill you learned.",
      cues: ["How you learned it"],
      prepare_seconds: 60,
    };
    mockApi.topics.mockResolvedValue([topic]);
    mockApi.topicDetail.mockResolvedValue({ ...topic, questions: [question] });
    mockApi.history.mockResolvedValue({ entries: [], total: 0, summaries: [] });
    mockStudyApi.mockResolvedValue({
      activity: { id: "act_part_two", link: "/speaking", format: "speaking", resource_id: question.id },
      format: "speaking",
      status: "active",
      can_start: true,
      title: "Luyện câu Part 2",
      steps: [],
    });

    render(
      <StrictMode>
        <MemoryRouter
          initialEntries={["/speaking?mode=review&section=parts&study_activity=act_part_two&question=learning"]}
        >
          <FocusModeProvider>
            <SpeakingRoute />
          </FocusModeProvider>
        </MemoryRouter>
      </StrictMode>,
    );

    await screen.findByText(/Đã mở đúng câu Speaking được giao trong buổi học/);
    fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đồng ý/ }));
    fireEvent.click(screen.getByRole("button", { name: "Giả lập hết giờ" }));

    expect(screen.getByRole("heading", { name: question.prompt })).toBeTruthy();
    expect((screen.getByRole("button", { name: "Chấm câu trả lời" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByRole("button", { name: "Tiếp tục Part 3" })).toBeNull();
    expect(mockApi.practiceQuestion).not.toHaveBeenCalled();
  });

  it("vẫn mở đúng câu Speaking được UC05 giao khi danh sách topics trả về xen kẽ lúc topicDetail đang chờ", async () => {
    let resolveTopics!: (items: unknown[]) => void;
    let resolveDetail!: (detail: unknown) => void;
    mockApi.topics.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveTopics = resolve;
        }),
    );
    mockApi.topicDetail.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveDetail = resolve;
        }),
    );
    mockApi.history.mockResolvedValue({ entries: [], total: 0, summaries: [] });
    mockStudyApi.mockResolvedValue({
      activity: { id: "act_order", link: "/speaking", format: "speaking", resource_id: "learning:p1-1" },
      format: "speaking",
      status: "active",
      can_start: true,
      title: "Luyện Part 1",
      steps: [],
    });

    render(
      <MemoryRouter
        initialEntries={["/speaking?mode=review&section=parts&study_activity=act_order&question=learning:p1-1"]}
      >
        <FocusModeProvider>
          <SpeakingRoute />
        </FocusModeProvider>
      </MemoryRouter>,
    );

    await waitFor(() => expect(mockApi.topicDetail).toHaveBeenCalledWith("learning"));

    resolveTopics([
      { id: "learning", title: "Learning a skill", source: "self_written", license: "SE373 group-authored" },
    ]);
    await waitFor(() => expect(screen.getByText(/Đã mở đúng câu Speaking được giao/)).toBeTruthy());

    resolveDetail({
      id: "learning",
      title: "Learning a skill",
      source: "self_written",
      license: "SE373 group-authored",
      questions: [{ id: "learning:p1-1", part: 1, prompt: "What skill do you enjoy?", cues: [], prepare_seconds: 0 }],
    });

    expect(await screen.findByRole("heading", { name: "What skill do you enjoy?" })).toBeTruthy();
  });

  it("khôi phục danh sách câu và nút Chấm Part 2 khi bấm Xem bản ghi Part 2 từ màn hình Part 3 nhiều câu", async () => {
    const topic = {
      id: "learning",
      title: "Learning a skill",
      source: "self_written",
      license: "SE373 group-authored",
    };
    const part2 = {
      id: "learning",
      part: 2 as const,
      prompt: "Describe a skill you learned.",
      cues: ["How you learned it"],
      prepare_seconds: 60,
    };
    const part3Questions = [
      { id: "learning:p3-1", part: 3 as const, prompt: "Why learn practical skills?", cues: [], prepare_seconds: 0 },
      { id: "learning:p3-2", part: 3 as const, prompt: "Should schools teach repairs?", cues: [], prepare_seconds: 0 },
    ];
    mockApi.topics.mockResolvedValue([topic]);
    mockApi.topicDetail.mockResolvedValue({ ...topic, questions: [part2, ...part3Questions] });
    mockApi.history.mockResolvedValue({ entries: [], total: 0, summaries: [] });
    mockApi.assessPracticePart.mockResolvedValue({
      run_id: "part2_review_run",
      mode: "audio",
      overall: 6.5,
      criteria: [
        { criterion: "FC", status: "assessed", band: 6.5, feedback: "Rõ ý." },
        { criterion: "LR", status: "assessed", band: 6.5, feedback: "Ổn." },
        { criterion: "GRA", status: "assessed", band: 6.5, feedback: "Tốt." },
        { criterion: "PR", status: "assessed", band: 6.5, feedback: "Dễ nghe." },
      ],
      turns: [],
      next_step: "Luyện thêm ví dụ.",
      warnings: [],
      model: "fixture",
      rubric_version: "1",
      policy_version: "uc03-assessment-v12",
      descriptor_refs_retrieved: [],
    });

    render(
      <MemoryRouter initialEntries={["/speaking?mode=review&section=parts"]}>
        <FocusModeProvider>
          <SpeakingRoute />
        </FocusModeProvider>
      </MemoryRouter>,
    );

    await screen.findByText("Learning a skill");
    fireEvent.click(screen.getByRole("button", { name: "Luyện tập ngay" }));
    await screen.findByRole("heading", { name: part2.prompt });
    fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đồng ý/ }));
    fireEvent.click(screen.getByRole("button", { name: "Giả lập hết giờ" }));

    expect(await screen.findByRole("heading", { name: "Why learn practical skills?" })).toBeTruthy();
    expect(screen.getByText("Đã ghi âm 0/2 câu")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Xem bản ghi Part 2" }));

    expect(await screen.findByRole("heading", { name: part2.prompt })).toBeTruthy();
    expect(screen.queryByText("Đã ghi âm 0/2 câu")).toBeNull();
    expect(screen.queryByRole("button", { name: /Lưu & sang câu tiếp theo/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Chấm câu trả lời" }));
    fireEvent.click(screen.getByRole("button", { name: "Nộp bài" }));

    await waitFor(() =>
      expect(mockApi.assessPracticePart).toHaveBeenCalledWith(
        [{ questionId: part2.id, audio: expect.any(Blob) }],
        true,
        expect.any(Object),
      ),
    );
  });

  it("gộp chế độ Speaking vào một SegmentedControl duy nhất trong PageHeader và chuyển đổi mượt", async () => {
    mockApi.topics.mockResolvedValue([
      {
        id: "learning",
        title: "Learning a skill",
        source: "self_written",
        license: "SE373 group-authored",
      },
    ]);
    mockApi.history.mockResolvedValue({ entries: [], total: 0, summaries: [] });
    mockApi.currentMock.mockResolvedValue(null);

    render(
      <MemoryRouter initialEntries={["/speaking"]}>
        <FocusModeProvider>
          <SpeakingRoute />
        </FocusModeProvider>
      </MemoryRouter>,
    );

    expect(screen.queryByRole("tablist")).toBeNull();
    const header = screen.getByRole("banner");
    expect(screen.getByRole("radio", { name: "Phòng luyện nói" }).closest("header")).toBe(header);
    expect(screen.getByRole("radio", { name: "Ôn luyện từng Part" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Thi thử" })).toBeTruthy();

    fireEvent.click(screen.getByRole("radio", { name: "Ôn luyện từng Part" }));
    expect(await screen.findByText("Learning a skill")).toBeTruthy();

    fireEvent.click(screen.getByRole("radio", { name: "Thi thử" }));
    expect(await screen.findByRole("heading", { name: "Phòng thi thử" })).toBeTruthy();
  });

  it("khách: không hiện thẻ Chưa kiểm tra được lượt dùng thử ở màn đầu, chỉ báo khi bấm chấm", async () => {
    mockSession.current = { status: "guest", identity: null };
    const topic = {
      id: "hometown",
      title: "Hometown",
      source: "self_written",
      license: "SE373 group-authored",
    };
    const part1Question = {
      id: "hometown:p1-1",
      part: 1 as const,
      prompt: "Where is your hometown?",
      cues: [],
      prepare_seconds: 0,
    };
    mockApi.topics.mockResolvedValue([topic]);
    mockApi.topicDetail.mockResolvedValue({ ...topic, questions: [part1Question] });
    mockApi.trial.mockRejectedValue(new Error("Service unavailable"));

    render(
      <MemoryRouter initialEntries={["/speaking"]}>
        <FocusModeProvider>
          <SpeakingRoute />
        </FocusModeProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Hometown")).toBeTruthy();
    await waitFor(() => expect(mockApi.trial).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/Chưa kiểm tra được lượt dùng thử/)).toBeNull();

    // Chọn Part 1 và mở câu hỏi để ghi âm
    fireEvent.click(screen.getByRole("radio", { name: "Part 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Luyện tập ngay" }));
    await screen.findByRole("heading", { name: part1Question.prompt });
    expect(screen.queryByText(/Chưa kiểm tra được lượt dùng thử/)).toBeNull();

    fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đồng ý/ }));
    fireEvent.click(screen.getByRole("button", { name: "Giả lập ghi âm xong" }));
    fireEvent.click(screen.getByRole("button", { name: "Chấm câu trả lời" }));

    expect(await screen.findByText("Chưa kiểm tra được lượt dùng thử.")).toBeTruthy();
  });

  it("khách: hết lượt dùng thử hiện thông báo hết lượt kèm nút Đăng nhập trong phòng luyện", async () => {
    mockSession.current = { status: "guest", identity: null };
    const topic = {
      id: "hometown",
      title: "Hometown",
      source: "self_written",
      license: "SE373 group-authored",
    };
    const part1Question = {
      id: "hometown:p1-1",
      part: 1 as const,
      prompt: "Where is your hometown?",
      cues: [],
      prepare_seconds: 0,
    };
    mockApi.topics.mockResolvedValue([topic]);
    mockApi.topicDetail.mockResolvedValue({ ...topic, questions: [part1Question] });
    mockApi.trial.mockResolvedValue({ remaining: 0, limit: 1, resets_in_hours: 24 });

    render(
      <MemoryRouter initialEntries={["/speaking"]}>
        <FocusModeProvider>
          <SpeakingRoute />
        </FocusModeProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Hometown")).toBeTruthy();
    await waitFor(() => expect(mockApi.trial).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(compliance.GUEST_TRIAL_EXHAUSTED)).toBeNull();

    fireEvent.click(screen.getByRole("radio", { name: "Part 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Luyện tập ngay" }));

    expect(await screen.findByText(compliance.GUEST_TRIAL_EXHAUSTED)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Đăng nhập" })).toBeTruthy();
  });

  it("khách: gặp 429 hết lượt khi chấm cũng hiện thông báo hết lượt kèm nút Đăng nhập", async () => {
    mockSession.current = { status: "guest", identity: null };
    const topic = {
      id: "hometown",
      title: "Hometown",
      source: "self_written",
      license: "SE373 group-authored",
    };
    const part1Question = {
      id: "hometown:p1-1",
      part: 1 as const,
      prompt: "Where is your hometown?",
      cues: [],
      prepare_seconds: 0,
    };
    mockApi.topics.mockResolvedValue([topic]);
    mockApi.topicDetail.mockResolvedValue({ ...topic, questions: [part1Question] });
    mockApi.trial.mockResolvedValue({ remaining: 1, limit: 1, resets_in_hours: 24 });
    mockApi.assessPracticePart.mockRejectedValue(
      new GuestTrialExhaustedError(new ApiError(429, "guest_trial_exhausted", compliance.GUEST_TRIAL_EXHAUSTED, false)),
    );

    render(
      <MemoryRouter initialEntries={["/speaking"]}>
        <FocusModeProvider>
          <SpeakingRoute />
        </FocusModeProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Hometown")).toBeTruthy();
    await waitFor(() => expect(mockApi.trial).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("radio", { name: "Part 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Luyện tập ngay" }));
    await screen.findByRole("heading", { name: part1Question.prompt });

    fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đồng ý/ }));
    fireEvent.click(screen.getByRole("button", { name: "Giả lập ghi âm xong" }));
    fireEvent.click(screen.getByRole("button", { name: "Chấm câu trả lời" }));
    fireEvent.click(await screen.findByRole("button", { name: "Nộp bài" }));

    expect(await screen.findByText(compliance.GUEST_TRIAL_EXHAUSTED)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Đăng nhập" })).toBeTruthy();
  });
});
