import { describe, expect, it } from "vitest";
import { shouldTransition } from "./pageTransitions";

const here = "http://127.0.0.1:5173/writing?task=2";

describe("shouldTransition", () => {
  it("đổi pathname thì chạy chuyển trang", () => {
    expect(shouldTransition("/speaking", here)).toBe(true);
    expect(shouldTransition({ pathname: "/vocabulary", search: "?screen=review" }, here)).toBe(true);
    expect(shouldTransition("ai-task1-01", "http://127.0.0.1:5173/writing/")).toBe(true);
  });

  it("chỉ đổi query hoặc hash thì không chạy", () => {
    expect(shouldTransition("?task=1", here)).toBe(false);
    expect(shouldTransition({ search: "?task=1" }, here)).toBe(false);
    expect(shouldTransition("/writing?task=1", here)).toBe(false);
    expect(shouldTransition("#danh-sach", here)).toBe(false);
  });

  it("tôn trọng viewTransition do lời gọi tự đặt", () => {
    expect(shouldTransition("/speaking", here, { viewTransition: false })).toBe(false);
    expect(shouldTransition("?task=1", here, { viewTransition: true })).toBe(true);
  });

  it("không có đích thì không chạy", () => {
    expect(shouldTransition(null, here)).toBe(false);
  });
});
