import { describe, expect, it } from "vitest";
import importedRooms from "./importedWritingRooms.json";
import { writingRooms, ieltsInternationalAttribution } from "./writingRooms";

describe("imported writing bank", () => {
  it("keeps only the two selected AI rooms and their data tables", () => {
    expect(importedRooms.task1).toHaveLength(10);
    expect(importedRooms.task1.flatMap((item) => item.item_id ?? [])).toEqual([
      "academic-task1-01",
      "academic-task1-05",
    ]);
    expect(new Set(writingRooms.map((room) => room.id)).size).toBe(writingRooms.length);
    const rooms = writingRooms.filter((room) => room.id.startsWith("academic-task1-"));
    expect(rooms.map((room) => room.id)).toEqual(["academic-task1-01", "academic-task1-05"]);
    for (const room of rooms) {
      expect(room.presetId).toBe(room.id);
      expect(room.source).toBe("Do AI tạo đề");
      expect(room.dataTables?.length).toBeGreaterThan(0);
      expect(room.imageSrc).toBeUndefined();
      expect(room.promptText).toContain("at least 150 words");
      expect(room.attribution?.licenseName).toBe("project-authored");
    }
  });

  it("keeps all eight group-authored Task 1 image rooms and their preset IDs", () => {
    expect(writingRooms.filter((room) => room.taskType === "Task 1")).toHaveLength(10);
    const originals = writingRooms.filter((room) => room.source === "Đề do nhóm soạn");
    expect(originals.map((room) => room.id)).toEqual(Array.from({ length: 8 }, (_, index) => `ai-task1-0${index + 1}`));
    for (const [index, room] of originals.entries()) {
      expect(room.taskType).toBe("Task 1");
      expect(room.presetId).toBe(room.id);
      expect(room.imageSrc).toBe(`/writing/task1/task1_0${index + 1}.png`);
      expect(room.attribution).toMatchObject({ creator: "Nhóm 11", licenseName: "project-authored" });
    }
  });

  it("includes twenty licensed questions in five groups of four", () => {
    const rooms = writingRooms.filter((room) => room.id.startsWith("ielts-international-task2-"));
    expect(rooms).toHaveLength(20);
    expect(new Set(rooms.map((room) => room.questionType)).size).toBe(5);
    for (const room of rooms) {
      expect(rooms.filter((r) => r.questionType === room.questionType)).toHaveLength(4);
      expect(room.taskType).toBe("Task 2");
      expect(room.source).toBe("Do IELTS International tạo đề");
      expect(room.attribution).toEqual(ieltsInternationalAttribution);
      for (const key of ["creator", "sourceUrl", "licenseUrl", "notice", "disclaimer"] as const) {
        expect(room.attribution?.[key]).toBeTruthy();
      }
      expect(room.attribution?.modified).toBe(false);
    }
  });
});
