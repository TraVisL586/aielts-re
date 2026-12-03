import { describe, expect, it } from "vitest";
import { compliance } from "../../../design-system";
import { fireEvent, renderWithProviders, screen, within } from "../../../test/render";
import { writingRooms } from "../writingRooms";
import { filterRooms, parseTaskFilter, roomFormat } from "./roomFacts";
import { WritingRoomsRoute } from "./WritingRoomsRoute";

const task1Count = writingRooms.filter((room) => room.taskType === "Task 1").length;
const task2Count = writingRooms.length - task1Count;
const cards = () => screen.getAllByRole("article");

describe("roomFacts", () => {
  it("đọc ?task= an toàn và lọc đúng dạng đề", () => {
    expect(parseTaskFilter("task1")).toBe("task1");
    expect(parseTaskFilter("Task 1")).toBe("all");
    expect(parseTaskFilter(null)).toBe("all");
    expect(filterRooms(writingRooms, "task2").every((room) => room.taskType === "Task 2")).toBe(true);
    expect(roomFormat({ taskType: "Task 1" })).toEqual({ minutes: 20, minWords: 150 });
    expect(roomFormat({ taskType: "Task 2" })).toEqual({ minutes: 40, minWords: 250 });
  });
});

describe("WritingRoomsRoute — thư viện đề", () => {
  it("hiện đầu trang, câu ước lượng và đủ mọi đề", () => {
    renderWithProviders(<WritingRoomsRoute />, { route: "/writing", session: "learner" });
    expect(screen.getByRole("heading", { level: 1, name: "Phòng luyện Writing" })).toBeTruthy();
    expect(screen.getByText(compliance.AI_SCORE_DISCLAIMER)).toBeTruthy();
    expect(cards()).toHaveLength(writingRooms.length);
    expect(screen.getByRole("status").textContent).toBe(`${writingRooms.length} đề`);
  });

  it("lọc Task 1/Task 2 bằng chip bật tắt và ghi vào ?task=", () => {
    const { router } = renderWithProviders(<WritingRoomsRoute />, { route: "/writing", session: "learner" });
    const filters = screen.getByRole("group", { name: "Lọc theo dạng đề" });
    fireEvent.click(within(filters).getByRole("button", { name: "Task 1" }));
    expect(router.state.location.search).toBe("?task=task1");
    expect(within(filters).getByRole("button", { name: "Task 1" }).getAttribute("aria-pressed")).toBe("true");
    expect(cards()).toHaveLength(task1Count);
    fireEvent.click(within(filters).getByRole("button", { name: "Task 2" }));
    expect(cards()).toHaveLength(task2Count);
    fireEvent.click(within(filters).getByRole("button", { name: "Tất cả" }));
    expect(router.state.location.search).toBe("");
    expect(cards()).toHaveLength(writingRooms.length);
  });

  it("mở trực tiếp ?task=task2 chỉ hiện đề Task 2", () => {
    renderWithProviders(<WritingRoomsRoute />, { route: "/writing?task=task2", session: "learner" });
    expect(cards()).toHaveLength(task2Count);
  });

  it("ghi nguồn trên từng đề Task 1 và gom nguồn CC BY 4.0 dưới thanh lọc", () => {
    renderWithProviders(<WritingRoomsRoute />, { route: "/writing", session: "learner" });
    const chartRoom = writingRooms.find((room) => room.dataTables)!;
    const chartCard = screen.getByRole("article", { name: chartRoom.title });
    expect(within(chartCard).getByText("Số liệu giả lập dùng để luyện tập.")).toBeTruthy();
    expect(within(chartCard).getByText(/Giấy phép: project-authored/)).toBeTruthy();

    const groupRoom = writingRooms.find((room) => room.source === "Đề do nhóm soạn")!;
    const groupCard = screen.getByRole("article", { name: groupRoom.title });
    expect(within(groupCard).getByText("Đề do nhóm soạn")).toBeTruthy();
    expect(within(groupCard).getByRole("img").getAttribute("src")).toBe(groupRoom.imageSrc);

    expect(screen.queryByText("Task 2 · Academic Essay")).toBeNull();
    const licensed = writingRooms.find((room) => room.attribution?.sourceUrl)!;
    const attributionBar = screen.getByLabelText("Nguồn và giấy phép đề mở");
    expect(within(attributionBar).getAllByText(/Giấy phép: CC BY 4.0/)).toHaveLength(1);
    expect(within(attributionBar).queryByText(/Giấy phép: project-authored/)).toBeNull();
    expect(within(attributionBar).getByRole("link", { name: licensed.attribution!.creator }).getAttribute("href")).toBe(
      licensed.attribution!.sourceUrl,
    );
  });

  it("bấm vào tiêu đề thẻ mở hộp thoại xác nhận; thẻ đang chọn mang view-transition-name", () => {
    const task1Room = writingRooms.find((item) => item.taskType === "Task 1" && item.imageSrc)!;
    renderWithProviders(<WritingRoomsRoute />, { route: "/writing", session: "learner" });
    const heading = screen.getByRole("heading", { level: 2, name: task1Room.title });
    fireEvent.click(heading);
    expect(screen.getByRole("dialog", { name: "Xác nhận thí sinh" })).toBeTruthy();
    expect(heading.className).toContain("transitionTitle");
    const card = screen.getByRole("article", { name: task1Room.title });
    expect(within(card).getByRole("img").className).toContain("transitionChart");
  });

  it("khách: badge Dùng thử trên đề, thêm đề tự soạn phải đăng nhập", () => {
    renderWithProviders(<WritingRoomsRoute />, { route: "/writing" });
    expect(screen.getAllByText("Dùng thử")).toHaveLength(writingRooms.length);
    expect(screen.getByRole("link", { name: "Đăng nhập để thêm đề của bạn" }).getAttribute("href")).toBe(
      "/login?next=%2Fwriting%2Fcustom%3Fmode%3Dmock&reason=required",
    );
    expect(screen.queryByRole("link", { name: "Lịch sử chấm" })).toBeNull();
  });

  it("học viên có lối vào Lịch sử chấm (báo cáo UC10); giáo viên thì không", () => {
    const { unmount } = renderWithProviders(<WritingRoomsRoute />, { route: "/writing", session: "learner" });
    expect(screen.getByRole("link", { name: "Lịch sử chấm" }).getAttribute("href")).toBe(
      "/reports?history=writing#uc10-learner-history",
    );
    unmount();
    renderWithProviders(<WritingRoomsRoute />, { route: "/writing", session: "teacher" });
    expect(screen.queryByRole("link", { name: "Lịch sử chấm" })).toBeNull();
  });

  it("học viên: không có badge Dùng thử, nút thêm đề tới phòng đề tự soạn", () => {
    renderWithProviders(<WritingRoomsRoute />, { route: "/writing", session: "learner" });
    expect(screen.queryByText("Dùng thử")).toBeNull();
    expect(screen.getByRole("link", { name: "Thêm đề Writing của bạn" }).getAttribute("href")).toBe(
      "/writing/custom?mode=mock",
    );
  });

  it("phải bật ô sẵn sàng mới vào phòng; Hủy đóng hộp thoại mà không điều hướng", () => {
    const room = writingRooms.find((room) => room.taskType === "Task 1")!;
    const { router } = renderWithProviders(<WritingRoomsRoute />, { route: "/writing", session: "learner" });
    const card = screen.getByRole("article", { name: room.title });

    fireEvent.click(within(card).getByRole("button", { name: "Luyện tập" }));
    const dialog = screen.getByRole("dialog", { name: "Xác nhận thí sinh" });
    expect(within(dialog).getByText(room.title)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Hủy" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(router.state.location.pathname).toBe("/writing");

    fireEvent.click(within(card).getByRole("button", { name: "Luyện tập" }));
    const reopened = screen.getByRole("dialog", { name: "Xác nhận thí sinh" });
    const enter = within(reopened).getByRole("button", { name: "Xác nhận và vào phòng" });
    expect(enter).toHaveProperty("disabled", true);
    fireEvent.click(within(reopened).getByRole("checkbox", { name: "Tôi sẵn sàng bắt đầu làm bài." }));
    expect(enter).toHaveProperty("disabled", false);
    fireEvent.click(enter);
    expect(router.state.location.pathname).toBe(`/writing/${room.id}`);
    expect(router.state.location.search).toBe("?mode=mock");
  });
});
