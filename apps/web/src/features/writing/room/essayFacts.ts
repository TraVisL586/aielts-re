import { getWordTier } from "../wordTier";

/** Bộ đếm từ khi đang viết: chỉ để tham khảo, số từ chính thức do server đếm khi chấm. */
export function countWords(essay: string): number {
  const trimmed = essay.trim();
  return trimmed ? trimmed.split(/\s+/u).length : 0;
}

export function wordGuidance(taskType: "task1" | "task2", count: number): { min: number; message: string } {
  const min = taskType === "task1" ? 150 : 250;
  if (count === 0) return { min, message: `Tối thiểu ${min} từ` };
  if (count < min) return { min, message: `Còn ${min - count} từ nữa` };
  const tier = getWordTier(taskType, count);
  if (tier === "sweet") return { min, message: "Đã đạt độ dài chuẩn" };
  if (tier === "neutral") return { min, message: "Đủ số từ" };
  return { min, message: "Hơi dài, chú ý thời gian" };
}
