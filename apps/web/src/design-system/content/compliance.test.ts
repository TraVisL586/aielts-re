import { describe, expect, it } from "vitest";
import { compliance, FLAG_LABELS, formatBand, guestTrialRemaining } from "./compliance";

describe("câu tuân thủ chuẩn", () => {
  it("disclaimer điểm luôn nói rõ là ước lượng và không thay điểm thi chính thức", () => {
    expect(compliance.AI_SCORE_DISCLAIMER).toContain("ước lượng");
    expect(compliance.AI_SCORE_DISCLAIMER).toContain("không thay thế điểm thi chính thức");
  });

  it("ghi chú SM-2 cấm quy đổi số từ thành Band", () => {
    expect(compliance.SM2_DECOUPLE_NOTICE).toContain("không quy đổi");
  });

  it("có nhãn chữ cho đủ 4 cờ kết quả chấm của UC-02", () => {
    expect(Object.keys(FLAG_LABELS).sort()).toEqual([
      "injection_detected",
      "off_topic",
      "possible_plagiarism",
      "under_length",
    ]);
  });

  it("Pronunciation ở chế độ văn bản là chưa đánh giá, không phải một con số", () => {
    expect(compliance.PRONUNCIATION_NOT_ASSESSED).toContain("Chưa đánh giá");
    expect(compliance.PRONUNCIATION_NOT_ASSESSED).not.toMatch(/\d/);
  });

  it("hiển thị số lượt dùng thử do server trả về", () => {
    expect(guestTrialRemaining(2, 3)).toBe("Còn 2/3 lượt dùng thử trên thiết bị này.");
  });

  it("chỉ định dạng band server trả về, một chữ số thập phân, không tự làm tròn về bước 0.5", () => {
    expect(formatBand(6.5)).toBe("6.5");
    expect(formatBand(7)).toBe("7.0");
    // Trung bình theo bước 0.25 của hội đồng UC07: không được làm tròn thành 6.3 / 6.8.
    expect(formatBand(6.25)).toBe("6.25");
    expect(formatBand(6.75)).toBe("6.75");
  });
});
