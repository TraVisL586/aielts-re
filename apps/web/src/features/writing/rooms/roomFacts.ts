import type { WritingRoom } from "../writingRooms";

export type TaskFilter = "all" | "task1" | "task2";

export const TASK_FILTERS: ReadonlyArray<{ value: TaskFilter; label: string }> = [
  { value: "all", label: "Tất cả" },
  { value: "task1", label: "Task 1" },
  { value: "task2", label: "Task 2" },
];

/** Đọc bộ lọc từ ?task=; giá trị lạ quay về "all". */
export function parseTaskFilter(value: string | null): TaskFilter {
  return value === "task1" || value === "task2" ? value : "all";
}

export function filterRooms(rooms: readonly WritingRoom[], filter: TaskFilter): WritingRoom[] {
  if (filter === "all") return [...rooms];
  const taskType = filter === "task1" ? "Task 1" : "Task 2";
  return rooms.filter((room) => room.taskType === taskType);
}

/** Thời lượng và số từ tối thiểu theo dạng đề Academic, dùng cho thẻ đề và hộp xác nhận. */
export function roomFormat(room: Pick<WritingRoom, "taskType">): { minutes: number; minWords: number } {
  return room.taskType === "Task 1" ? { minutes: 20, minWords: 150 } : { minutes: 40, minWords: 250 };
}

export const roomHref = (room: Pick<WritingRoom, "id">) => `/writing/${encodeURIComponent(room.id)}?mode=mock`;
export const CUSTOM_ROOM_HREF = "/writing/custom?mode=mock";
/** Lịch sử chấm của học viên nằm trong báo cáo UC10 (mục "Lịch sử bài đã làm"). */
export const WRITING_HISTORY_HREF = "/reports?history=writing#uc10-learner-history";
