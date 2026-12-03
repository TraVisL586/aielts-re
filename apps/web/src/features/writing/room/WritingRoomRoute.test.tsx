import { describe, expect, it } from "vitest";
import { useFocusMode } from "../../../app/providers";
import { compliance } from "../../../design-system";
import { fireEvent, renderWithProviders, screen, within } from "../../../test/render";
import { writingRooms } from "../writingRooms";
import { countWords, wordGuidance } from "./essayFacts";
import { WritingRoomRoute } from "./WritingRoomRoute";

const task2 = writingRooms.find((room) => room.taskType === "Task 2" && room.attribution)!;

/** Đứng thay FocusBar của shell: đọc tiêu đề focus và bấm Thoát như người học. */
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

function renderRoom(roomId: string, search = "?mode=mock") {
  return renderWithProviders(
    <>
      <FocusProbe />
      <WritingRoomRoute />
    </>,
    {
      route: `/writing/${roomId}${search}`,
      path: "/writing/:roomId",
      session: "learner",
      extraRoutes: [
        { path: "/writing", element: <p>Danh sách đề</p> },
        { path: "/study/learn/:activityId", element: <p>Buổi học UC05</p> },
      ],
    },
  );
}

const editor = () => screen.getByRole("textbox", { name: "Bài làm của bạn" });

describe("essayFacts", () => {
  it("đếm từ như bộ đếm cũ và gợi ý theo độ dài tối thiểu", () => {
    expect(countWords("   ")).toBe(0);
    expect(countWords("  One two\nthree\tfour  ")).toBe(4);
    expect(wordGuidance("task1", 0).message).toBe("Tối thiểu 150 từ");
    expect(wordGuidance("task2", 200).message).toBe("Còn 50 từ nữa");
    expect(wordGuidance("task2", 280).message).toBe("Đã đạt độ dài chuẩn");
    expect(wordGuidance("task2", 400).message).toBe("Hơi dài, chú ý thời gian");
  });
});

describe("WritingRoomRoute — phòng viết", () => {
  it.each([
    { id: "academic-task1-01", value: "53" },
    { id: "academic-task1-05", value: "37" },
  ])("hiện bảng số liệu và tiêu chí chấm cho $id", ({ id, value }) => {
    const task1 = writingRooms.find((room) => room.id === id)!;
    renderRoom(task1.id);
    expect(screen.getByTestId("focus-title").textContent).toBe(`Task 1 · ${task1.title}`);
    expect(screen.getByRole("heading", { level: 1, name: task1.title })).toBeTruthy();
    expect(screen.getByText(task1.promptText.replace(/\s+/g, " "))).toBeTruthy();
    const table = screen.getByRole("table");
    expect(within(table).getByRole("cell", { name: value })).toBeTruthy();
    expect(screen.getByText("Task Achievement")).toBeTruthy();
    const toggle = screen.getByRole("button", { name: "Thu gọn" });
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Xem tiêu chí" }).getAttribute("aria-expanded")).toBe("false");
    // Danh sách phải thật sự rời khỏi trang, không chỉ đổi thuộc tính.
    expect(screen.queryByText("Task Achievement")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Xem tiêu chí" }));
    expect(screen.getByText("Task Achievement")).toBeTruthy();
  });

  it("đề CC BY hiện nguồn và giấy phép; Task 2 dùng tiêu chí Task Response", () => {
    renderRoom(task2.id);
    expect(screen.getByText(/Giấy phép: CC BY 4.0/)).toBeTruthy();
    expect(screen.getByText("Task Response")).toBeTruthy();
    expect(screen.getByText("0 / 250 từ")).toBeTruthy();
  });

  it("bộ đếm từ cập nhật khi viết và ghi rõ chỉ để tham khảo", () => {
    renderRoom(task2.id);
    fireEvent.change(editor(), { target: { value: "Public transport matters a lot." } });
    expect(screen.getByText("5 / 250 từ")).toBeTruthy();
    expect(screen.getByText("Còn 245 từ nữa")).toBeTruthy();
    expect(
      screen.getByRole("progressbar", { name: "Số từ so với độ dài tối thiểu" }).getAttribute("aria-valuenow"),
    ).toBe("5");
    expect(screen.getByText(compliance.WORD_COUNT_SOURCE)).toBeTruthy();
  });

  it("tạm dừng đồng hồ khóa ô viết cho tới khi tiếp tục", () => {
    renderRoom(task2.id);
    fireEvent.click(screen.getByRole("button", { name: "Tạm dừng đồng hồ" }));
    expect(editor()).toHaveProperty("readOnly", true);
    const overlay = screen.getByText("Bài làm đang tạm dừng").parentElement!;
    fireEvent.click(within(overlay).getByRole("button", { name: "Tiếp tục" }));
    expect(editor()).toHaveProperty("readOnly", false);
    expect(screen.getByRole("button", { name: "Tạm dừng đồng hồ" })).toBeTruthy();
  });

  it("thoát khi chưa viết gì thì về thẳng danh sách đề", () => {
    const { router } = renderRoom(task2.id);
    fireEvent.click(screen.getByRole("button", { name: "Thoát (shell)" }));
    expect(router.state.location.pathname).toBe("/writing");
  });

  it("thoát khi đã viết phải xác nhận; ở lại thì giữ nguyên bài", () => {
    const { router } = renderRoom(task2.id);
    fireEvent.change(editor(), { target: { value: "My draft" } });
    fireEvent.click(screen.getByRole("button", { name: "Thoát (shell)" }));
    const dialog = screen.getByRole("dialog", { name: "Rời phòng viết?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Ở lại viết tiếp" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(editor()).toHaveProperty("value", "My draft");

    fireEvent.click(screen.getByRole("button", { name: "Thoát (shell)" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Rời phòng" }));
    expect(router.state.location.pathname).toBe("/writing");
  });

  it("nút nộp khóa khi chưa viết hoặc khi đồng hồ đang tạm dừng và luôn có dòng giải thích", () => {
    renderRoom(task2.id);
    const submit = () => screen.getByRole("button", { name: "Nộp bài để chấm" });
    expect(submit()).toHaveProperty("disabled", true);
    expect(screen.getByText("Viết ít nhất một đoạn bài làm để mở nút nộp bài.")).toBeTruthy();
    expect(screen.getByText(compliance.AI_SCORE_DISCLAIMER)).toBeTruthy();
    fireEvent.change(editor(), { target: { value: "My essay" } });
    expect(submit()).toHaveProperty("disabled", false);
    expect(screen.queryByText("Viết ít nhất một đoạn bài làm để mở nút nộp bài.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tạm dừng đồng hồ" }));
    expect(submit()).toHaveProperty("disabled", true);
    expect(screen.getByText("Tiếp tục đồng hồ để nộp bài.")).toBeTruthy();
  });

  it("phòng không tồn tại: báo lỗi và dẫn về danh sách đề", () => {
    renderRoom("khong-co-phong-nay");
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Về danh sách đề" }).getAttribute("href")).toBe("/writing");
  });

  it("có ?study_activity= khi thoát chưa viết bài sẽ quay về đúng buổi học UC05", () => {
    const { router } = renderRoom(task2.id, "?study_activity=act-1");
    fireEvent.click(screen.getByRole("button", { name: "Thoát (shell)" }));
    expect(router.state.location.pathname).toBe("/study/learn/act-1");
  });
});
