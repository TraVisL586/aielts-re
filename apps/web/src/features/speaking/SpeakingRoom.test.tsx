import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FocusModeProvider } from "../../app/providers/FocusModeProvider";
import { SpeakingRoom } from "./SpeakingRoom";

type LiveCallbacks = {
  onReady: () => void;
  onSpeaking: (speaking: boolean) => void;
  onAnswerReady: (ready: boolean) => void;
  onAnswerStarted: () => void;
  onAnswerEnded: () => void;
  onRecorded?: (audio: Blob) => void;
  onTranscript: (role: "user" | "examiner", text: string, meta?: { replace?: boolean; turn?: number }) => void;
  onError: (message: string) => void;
};

let latestCallbacks: LiveCallbacks | null = null;
let latestConversation: { captureSessionAudio: ReturnType<typeof vi.fn> } | null = null;
const mockAssessRoom = vi.hoisted(() => vi.fn());
const mockHistoryResult = vi.hoisted(() => vi.fn());
const mockSaveRoomRecording = vi.hoisted(() => vi.fn());

vi.mock("../auth", () => ({
  useSession: () => ({
    status: "learner" as const,
    identity: { actorId: "learner-1", role: "learner" as const, displayName: "Học viên thử" },
  }),
}));

vi.mock("../../services/speakingService", () => ({
  speakingApi: {
    assessRoom: mockAssessRoom,
    historyResult: mockHistoryResult,
    reportClasses: vi.fn().mockResolvedValue({ classes: [], review_available: false }),
  },
}));

vi.mock("./RoomRecordings", () => ({
  saveRoomRecording: mockSaveRoomRecording,
  getRoomRecordingByRunId: vi.fn().mockResolvedValue(null),
  RoomRecordings: () => <div data-testid="room-recordings">Lịch sử phiên luyện nói</div>,
}));

vi.mock("./AudioPlayer", () => ({
  audioTime: (seconds: number) => `00:${String(Math.max(0, Math.floor(seconds))).padStart(2, "0")}`,
  AudioPlayer: () => <div data-testid="session-audio-player">Trình phát bản ghi toàn phiên</div>,
}));

vi.mock("./liveAudio", () => ({
  SpeakingConversation: class MockSpeakingConversation {
    constructor(callbacks: LiveCallbacks) {
      latestCallbacks = callbacks;
      latestConversation = this;
    }
    start = vi.fn();
    beginAnswer = vi.fn(() => true);
    endAnswer = vi.fn(() => true);
    setPaused = vi.fn();
    setHoldTurn = vi.fn();
    captureSessionAudio = vi.fn(() => ({
      fullSession: new Blob([new Uint8Array(64)], { type: "audio/wav" }),
      candidateOnly: new Blob([new Uint8Array(64)], { type: "audio/wav" }),
    }));
    close = vi.fn();
  },
}));

describe("SpeakingRoom — live caption theo lượt và Transcript sổ xuống ở dưới", () => {
  beforeEach(() => {
    latestCallbacks = null;
    latestConversation = null;
    vi.clearAllMocks();
    mockSaveRoomRecording.mockResolvedValue(1);
  });

  it("hiện chữ thí sinh theo thời gian thực cho từng lượt, xóa sạch khi sang câu mới và giấu Transcript trong mục sổ xuống", () => {
    const { container } = render(
      <MemoryRouter>
        <FocusModeProvider>
          <SpeakingRoom topics={[]} />
        </FocusModeProvider>
      </MemoryRouter>,
    );

    const enterButton = screen.getByRole("button", { name: "Vào phòng luyện nói" }) as HTMLButtonElement;
    expect(enterButton.disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đồng ý để AI thu và xử lý giọng nói/ }));
    fireEvent.click(enterButton);

    expect(latestCallbacks).not.toBeNull();

    // Giám khảo mở đầu câu 1
    act(() => {
      latestCallbacks!.onReady();
      latestCallbacks!.onSpeaking(true);
      latestCallbacks!.onTranscript("examiner", "Hello, I'm AIELTS. When do you listen to podcasts?");
      latestCallbacks!.onSpeaking(false);
    });

    // Chưa có lời thí sinh nên không hiện pill lời nói trực tiếp; Transcript nằm ở footer và đang đóng
    expect(screen.queryByRole("region", { name: "Lời nói trực tiếp của bạn" })).toBeNull();
    const drawer = container.querySelector("footer details") as HTMLDetailsElement | null;
    expect(drawer).not.toBeNull();
    expect(drawer!.open).toBe(false);

    // Lượt 1: thí sinh bắt đầu nói, chữ cập nhật từng phần theo thời gian thực
    act(() => {
      latestCallbacks!.onAnswerReady(true);
      latestCallbacks!.onAnswerStarted();
    });
    const caption1 = screen.getByRole("region", { name: "Lời nói trực tiếp của bạn" });
    expect(caption1.textContent).toBe("Đang nghe bạn nói…");

    act(() => {
      latestCallbacks!.onTranscript("user", "Hello,");
    });
    expect(caption1.textContent).toBe("Hello,");

    act(() => {
      latestCallbacks!.onTranscript("user", " my name is Khanh.");
    });
    expect(caption1.textContent).toBe("Hello, my name is Khanh.");

    // Kết thúc lượt 1, giám khảo hỏi câu 2 -> pill thí sinh ẩn đi, không lặp lại câu cũ
    act(() => {
      latestCallbacks!.onAnswerEnded();
      latestCallbacks!.onSpeaking(true);
      latestCallbacks!.onTranscript("examiner", "What kind of podcasts do you prefer?");
    });
    expect(screen.queryByRole("region", { name: "Lời nói trực tiếp của bạn" })).toBeNull();

    // Lượt 2: qua câu hỏi mới, khi thí sinh nói lại thì chỉ hiện câu nói của lượt 2
    act(() => {
      latestCallbacks!.onSpeaking(false);
      latestCallbacks!.onAnswerReady(true);
      latestCallbacks!.onAnswerStarted();
      latestCallbacks!.onTranscript("user", "I enjoy technology podcasts.");
    });
    const caption2 = screen.getByRole("region", { name: "Lời nói trực tiếp của bạn" });
    expect(caption2.textContent).toBe("I enjoy technology podcasts.");
    expect(caption2.textContent).not.toContain("Khanh");

    // Mở mục Transcript sổ xuống ở dưới cùng để xem đầy đủ cả 2 lượt
    fireEvent.click(screen.getByText(/Transcript hội thoại/));
    const list = screen.getByRole("list", { name: "Hội thoại trực tiếp" });
    expect(list.textContent).toContain("Hello, I'm AIELTS.");
    expect(list.textContent).toContain("Hello, my name is Khanh.");
    expect(list.textContent).toContain("I enjoy technology podcasts.");
  });

  it("hiện chữ ngay lập tức qua SpeechRecognition khi Gemini Live chưa trả input_transcription và reset sạch ở lượt sau", () => {
    let activeRecognition: {
      onresult:
        | ((event: { resultIndex: number; results: Array<{ isFinal: boolean; 0: { transcript: string } }> }) => void)
        | null;
      abort: ReturnType<typeof vi.fn>;
    } | null = null;

    class MockSpeechRecognition {
      lang = "";
      continuous = false;
      interimResults = false;
      onresult = null;
      onerror = null;
      onend = null;
      start = vi.fn(() => {
        activeRecognition = this as unknown as typeof activeRecognition;
      });
      stop = vi.fn();
      abort = vi.fn();
    }
    Object.defineProperty(window, "webkitSpeechRecognition", {
      configurable: true,
      value: MockSpeechRecognition,
    });

    try {
      render(
        <MemoryRouter>
          <FocusModeProvider>
            <SpeakingRoom topics={[]} />
          </FocusModeProvider>
        </MemoryRouter>,
      );

      fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đồng ý để AI thu và xử lý giọng nói/ }));
      fireEvent.click(screen.getByRole("button", { name: "Vào phòng luyện nói" }));

      act(() => {
        latestCallbacks!.onReady();
        latestCallbacks!.onAnswerReady(true);
        latestCallbacks!.onAnswerStarted();
      });

      expect(activeRecognition).not.toBeNull();

      // Chữ nhảy ra ngay khi đang nói mà chưa cần chờ Gemini Live gửi input_transcription
      act(() => {
        activeRecognition!.onresult?.({
          resultIndex: 0,
          results: [{ isFinal: false, 0: { transcript: "Hello my name" } }],
        });
      });
      expect(screen.getByRole("region", { name: "Lời nói trực tiếp của bạn" }).textContent).toBe("Hello my name");

      act(() => {
        activeRecognition!.onresult?.({
          resultIndex: 0,
          results: [{ isFinal: true, 0: { transcript: "Hello my name is Khanh." } }],
        });
      });
      expect(screen.getByRole("region", { name: "Lời nói trực tiếp của bạn" }).textContent).toBe(
        "Hello my name is Khanh.",
      );

      // Qua câu hỏi mới -> chữ cũ bị xóa sạch
      act(() => {
        latestCallbacks!.onAnswerEnded();
        latestCallbacks!.onSpeaking(true);
      });
      expect(screen.queryByRole("region", { name: "Lời nói trực tiếp của bạn" })).toBeNull();

      act(() => {
        latestCallbacks!.onSpeaking(false);
        latestCallbacks!.onAnswerReady(true);
        latestCallbacks!.onAnswerStarted();
      });
      expect(screen.getByRole("region", { name: "Lời nói trực tiếp của bạn" }).textContent).toBe("Đang nghe bạn nói…");
    } finally {
      delete (window as Window & { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    }
  });

  it("đồng bộ Phụ đề với Transcript nguyên văn (tree giữ nguyên tree) và chấm 4 tiêu chí IELTS + lưu ghi âm khi kết thúc", async () => {
    const onHistoryChange = vi.fn();
    mockAssessRoom.mockResolvedValue({
      run_id: "room_run_001",
      overall: 6.5,
      mode: "audio",
      criteria: [
        {
          criterion: "FC",
          band: 6.5,
          feedback: "Trả lời có mạch ý nhưng còn ngập ngừng nhẹ.",
          source_url: null,
          descriptor_ref: "FC_6",
          evidence: null,
          audio_evidence: { turn_id: 1, start_seconds: 0.5, end_seconds: 2.0, observation: "Ngắt nhịp ngắn." },
        },
        {
          criterion: "LR",
          band: 6.0,
          feedback: "Dùng lặp từ cơ bản; nên thay bằng cụm tự nhiên hơn.",
          source_url: null,
          descriptor_ref: "LR_6",
          evidence: { turn_id: 1, start: 0, end: 18, quote: "I have tree books." },
          audio_evidence: null,
        },
        {
          criterion: "GRA",
          band: 6.5,
          feedback: "Câu đơn rõ ràng nhưng chưa đa dạng mệnh đề phức.",
          source_url: null,
          descriptor_ref: "GRA_6",
          evidence: { turn_id: 1, start: 0, end: 18, quote: "I have tree books." },
          audio_evidence: null,
        },
        {
          criterion: "PR",
          band: 6.0,
          feedback: "Phát âm nhầm 'tree' thay vì 'three' (thiếu âm /θ/).",
          source_url: null,
          descriptor_ref: "PR_6",
          evidence: null,
          audio_evidence: {
            turn_id: 1,
            start_seconds: 0.8,
            end_seconds: 1.4,
            observation: "Đọc 'tree' thay vì 'three'.",
          },
        },
      ],
      turns: [
        {
          id: 1,
          part: 1,
          question: "How many books do you read?",
          transcript: "I have tree books.",
          audio: null,
        },
      ],
      next_step: "Luyện âm /θ/ trong cặp từ three/tree.",
      warnings: ["Điểm luyện tập ước lượng."],
      attempt: {
        topic_id: null,
        topic_title: "Phòng luyện nói · Part 1",
        mode: "room",
        part: 1,
        started_at: 1000,
        finished_at: 1040,
        graded_at: 1045,
        duration_seconds: 40,
        target_band: 7.0,
        grading_mode: "single",
      },
    });

    render(
      <MemoryRouter>
        <FocusModeProvider>
          <SpeakingRoom topics={[]} targetBand={7.0} onHistoryChange={onHistoryChange} />
        </FocusModeProvider>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đồng ý để AI thu và xử lý giọng nói/ }));
    fireEvent.click(screen.getByRole("button", { name: "Vào phòng luyện nói" }));

    act(() => {
      latestCallbacks!.onReady();
      latestCallbacks!.onSpeaking(true);
      latestCallbacks!.onTranscript("examiner", "How many books do you read?");
      latestCallbacks!.onSpeaking(false);
      latestCallbacks!.onAnswerReady(true);
      latestCallbacks!.onAnswerStarted();
    });

    // Server verbatim STT trả về "I have tree books." (replace: true) -> ghi đè cả Phụ đề và Transcript
    act(() => {
      latestCallbacks!.onTranscript("user", "I have tree books.", { replace: true, turn: 1 });
      // Gemini Live input_transcription sửa ngữ cảnh "three" gửi đến sau -> bị bỏ qua!
      latestCallbacks!.onTranscript("user", "I have three books.");
    });

    expect(screen.getByRole("region", { name: "Lời nói trực tiếp của bạn" }).textContent).toBe("I have tree books.");
    fireEvent.click(screen.getByText(/Transcript hội thoại/));
    const list = screen.getByRole("list", { name: "Hội thoại trực tiếp" });
    expect(list.textContent).toContain("I have tree books.");
    expect(list.textContent).not.toContain("I have three books.");

    // Ấn kết thúc hội thoại -> xác nhận Kết thúc & Chấm điểm
    fireEvent.click(screen.getByRole("button", { name: "Kết thúc hội thoại" }));
    fireEvent.click(screen.getByRole("button", { name: "Kết thúc & Chấm điểm" }));

    await waitFor(() => expect(mockAssessRoom).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Bản ghi toàn bộ phiên luyện nói (từ đầu đến cuối)")).toBeTruthy();
    expect(screen.getByText(/Độ trễ phản hồi TB:/)).toBeTruthy();
    expect(screen.getByTestId("session-audio-player")).toBeTruthy();
    expect(screen.getByText(/Phát âm nhầm 'tree' thay vì 'three'/)).toBeTruthy();
    expect(mockSaveRoomRecording).toHaveBeenCalledWith(
      "learner-1",
      expect.any(Blob),
      expect.objectContaining({
        runId: "room_run_001",
        overall: 6.5,
        part: 1,
        examinerStyle: "exam",
        criterionFocus: "all",
      }),
    );
    expect(onHistoryChange).toHaveBeenCalledTimes(1);
  });

  it("giữ snapshot audio đã thu khi rớt WebSocket (onError) để chấm điểm và chỉ lưu lịch sử khi có đủ kết quả chấm", async () => {
    mockAssessRoom.mockResolvedValue({
      run_id: "room_ws_err_01",
      overall: 6.0,
      mode: "audio",
      criteria: [
        { criterion: "FC", band: 6.0, feedback: "Trả lời mạch lạc.", source_url: null, descriptor_ref: "FC_6" },
        { criterion: "LR", band: 6.0, feedback: "Từ vựng phù hợp.", source_url: null, descriptor_ref: "LR_6" },
        { criterion: "GRA", band: 6.0, feedback: "Ngữ pháp rõ ràng.", source_url: null, descriptor_ref: "GRA_6" },
        { criterion: "PR", band: 6.0, feedback: "Phát âm dễ nghe.", source_url: null, descriptor_ref: "PR_6" },
      ],
      turns: [{ id: 1, part: 1, question: "Live Speaking Room Part 1", transcript: "I enjoy reading.", audio: null }],
      next_step: "Kéo dài câu trả lời hơn.",
      warnings: [],
      attempt: {
        topic_id: null,
        topic_title: "Phòng luyện nói · Part 1",
        mode: "room",
        part: 1,
        started_at: 1000,
        finished_at: 1010,
        graded_at: 1012,
        duration_seconds: 10,
        target_band: null,
        grading_mode: "single",
      },
    });

    render(
      <MemoryRouter>
        <FocusModeProvider>
          <SpeakingRoom topics={[]} />
        </FocusModeProvider>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đồng ý để AI thu và xử lý giọng nói/ }));
    fireEvent.click(screen.getByRole("button", { name: "Vào phòng luyện nói" }));

    act(() => {
      latestCallbacks!.onReady();
      latestCallbacks!.onAnswerReady(true);
      latestCallbacks!.onAnswerStarted();
      latestCallbacks!.onError("Kết nối phòng nói đã đóng. Bạn có thể mở lại để tiếp tục.");
    });

    expect(screen.getByRole("alert").textContent).toContain("Kết nối phòng nói đã đóng");
    fireEvent.click(screen.getByRole("button", { name: "Kết thúc hội thoại" }));
    fireEvent.click(screen.getByRole("button", { name: "Kết thúc & Chấm điểm" }));

    await waitFor(() => expect(mockAssessRoom).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(mockSaveRoomRecording).toHaveBeenCalledWith(
        "learner-1",
        expect.any(Blob),
        expect.objectContaining({ runId: "room_ws_err_01", overall: 6.0, part: 1, turnsCount: 1 }),
      ),
    );
  });

  it("không lưu bản ghi lẻ vào lịch sử khi thoát trước khi nói hoặc khi chấm điểm lỗi", async () => {
    mockAssessRoom.mockRejectedValue(new Error("AI tạm bận."));

    render(
      <MemoryRouter>
        <FocusModeProvider>
          <SpeakingRoom topics={[]} />
        </FocusModeProvider>
      </MemoryRouter>,
    );

    // Trường hợp 1: chưa có lượt nói nhưng vẫn bấm kết thúc
    fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đồng ý để AI thu và xử lý giọng nói/ }));
    fireEvent.click(screen.getByRole("button", { name: "Vào phòng luyện nói" }));
    fireEvent.click(screen.getByRole("button", { name: "Kết thúc hội thoại" }));
    fireEvent.click(screen.getByRole("button", { name: "Kết thúc" }));
    expect(mockSaveRoomRecording).not.toHaveBeenCalled();

    // Trường hợp 2: đã nói nhưng API chấm bị lỗi -> giữ player + nút Tải bản ghi tạm, không lưu bản ghi chưa chấm vào lịch sử
    fireEvent.click(screen.getByRole("button", { name: "Vào phòng luyện nói" }));
    act(() => {
      latestCallbacks!.onReady();
      latestCallbacks!.onAnswerReady(true);
      latestCallbacks!.onAnswerStarted();
    });
    fireEvent.click(screen.getByRole("button", { name: "Kết thúc hội thoại" }));
    fireEvent.click(screen.getByRole("button", { name: "Kết thúc & Chấm điểm" }));

    expect(await screen.findByText("Chưa chấm được phiên luyện nói")).toBeTruthy();
    expect(screen.getByTestId("session-audio-player")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tải bản ghi tạm" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Thử chấm lại" })).toBeTruthy();
    expect(mockSaveRoomRecording).not.toHaveBeenCalled();
  });

  it("giữ bản thu trước đó qua lần Thử kết nối lại bị lỗi để tải tạm hoặc chấm điểm", async () => {
    mockAssessRoom.mockResolvedValue({
      run_id: "room_reconnect_01",
      overall: 6.5,
      mode: "audio",
      criteria: [
        { criterion: "FC", band: 6.5, feedback: "Trả lời ổn.", source_url: null, descriptor_ref: "FC_6" },
        { criterion: "LR", band: 6.5, feedback: "Từ vựng ổn.", source_url: null, descriptor_ref: "LR_6" },
        { criterion: "GRA", band: 6.5, feedback: "Ngữ pháp ổn.", source_url: null, descriptor_ref: "GRA_6" },
        { criterion: "PR", band: 6.5, feedback: "Phát âm rõ.", source_url: null, descriptor_ref: "PR_6" },
      ],
      turns: [{ id: 1, part: 1, question: "Live Speaking Room Part 1", transcript: "I study software.", audio: null }],
      next_step: "Giữ nhịp nói ổn định.",
      warnings: [],
      attempt: {
        topic_id: null,
        topic_title: "Phòng luyện nói · Part 1",
        mode: "room",
        part: 1,
        started_at: 1000,
        finished_at: 1010,
        graded_at: 1012,
        duration_seconds: 10,
        target_band: null,
        grading_mode: "single",
      },
    });

    render(
      <MemoryRouter>
        <FocusModeProvider>
          <SpeakingRoom topics={[]} />
        </FocusModeProvider>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đồng ý để AI thu và xử lý giọng nói/ }));
    fireEvent.click(screen.getByRole("button", { name: "Vào phòng luyện nói" }));

    act(() => {
      latestCallbacks!.onReady();
      latestCallbacks!.onAnswerReady(true);
      latestCallbacks!.onAnswerStarted();
      latestCallbacks!.onError("Mất kết nối tạm thời.");
    });

    expect(screen.getByRole("button", { name: "Tải bản ghi tạm" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Thử kết nối lại" }));

    // Kết nối mới sập trước khi thu được âm thanh mới
    latestConversation!.captureSessionAudio.mockReturnValueOnce({ fullSession: null, candidateOnly: null });
    act(() => {
      latestCallbacks!.onError("Kết nối lại thất bại.");
    });

    expect(screen.getByRole("button", { name: "Tải bản ghi tạm" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Kết thúc hội thoại" }));
    fireEvent.click(screen.getByRole("button", { name: "Kết thúc & Chấm điểm" }));

    await waitFor(() => expect(mockAssessRoom).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(mockSaveRoomRecording).toHaveBeenCalledWith(
        "learner-1",
        expect.any(Blob),
        expect.objectContaining({ runId: "room_reconnect_01" }),
      ),
    );
  });

  it("giữ đúng Part 3 và chủ đề đã chọn khi phòng luyện nói báo lỗi ngay sau khi bắt đầu trước lúc React render lại", async () => {
    mockAssessRoom.mockResolvedValue({
      run_id: "room_part3_immediate_err",
      overall: 6.5,
      mode: "audio",
      criteria: [
        { criterion: "FC", band: 6.5, feedback: "Trả lời ổn.", source_url: null, descriptor_ref: "FC_6" },
        { criterion: "LR", band: 6.5, feedback: "Từ vựng ổn.", source_url: null, descriptor_ref: "LR_6" },
        { criterion: "GRA", band: 6.5, feedback: "Ngữ pháp ổn.", source_url: null, descriptor_ref: "GRA_6" },
        { criterion: "PR", band: 6.5, feedback: "Phát âm rõ.", source_url: null, descriptor_ref: "PR_6" },
      ],
      turns: [
        { id: 1, part: 3, question: "Live Speaking Room Part 3", transcript: "Cities evolve quickly.", audio: null },
      ],
      next_step: "Phân tích sâu hơn nguyên nhân.",
      warnings: [],
      attempt: {
        topic_id: "education",
        topic_title: "Giáo dục",
        mode: "room",
        part: 3,
        started_at: 1000,
        finished_at: 1010,
        graded_at: 1012,
        duration_seconds: 10,
        target_band: null,
        grading_mode: "single",
      },
    });

    render(
      <MemoryRouter>
        <FocusModeProvider>
          <SpeakingRoom topics={[{ id: "education", title: "Giáo dục" }]} />
        </FocusModeProvider>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText("Phần luyện"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("Chủ đề"), { target: { value: "education" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đồng ý để AI thu và xử lý giọng nói/ }));

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Vào phòng luyện nói" }));
      latestCallbacks!.onReady();
      latestCallbacks!.onAnswerReady(true);
      latestCallbacks!.onAnswerStarted();
      // Lỗi xảy ra đồng bộ trong cùng tick với start() trước khi sessionPart kịp commit state Part 3
      latestCallbacks!.onError("Mất kết nối ngay khi mở phòng Part 3.");
    });

    fireEvent.click(screen.getByRole("button", { name: "Thử kết nối lại" }));
    latestConversation!.captureSessionAudio.mockReturnValueOnce({ fullSession: null, candidateOnly: null });
    act(() => {
      latestCallbacks!.onError("Kết nối lại Part 3 thất bại.");
    });

    fireEvent.click(screen.getByRole("button", { name: "Kết thúc hội thoại" }));
    fireEvent.click(screen.getByRole("button", { name: "Kết thúc & Chấm điểm" }));

    await waitFor(() => expect(mockAssessRoom).toHaveBeenCalledTimes(1));
    expect(mockAssessRoom.mock.calls[0][2]).toMatchObject({
      part: 3,
      topicId: "education",
    });
  });
});
