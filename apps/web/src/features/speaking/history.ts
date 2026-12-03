import type {
  AttemptMetadata,
  Assessment,
  HistoryEntry,
  HistoryFilter,
  HistoryPage,
  TopicHistorySummary,
  HistoricalResult,
} from "../../types/speaking";
export type {
  AttemptMetadata,
  Assessment,
  HistoryEntry,
  HistoryFilter,
  HistoryPage,
  TopicHistorySummary,
  HistoricalResult,
};
export function bandStatus(band: number, target: number | null) {
  return band < 4 ? "low" : target === null ? "unconfigured" : band >= target ? "achieved" : "below";
}
export const STATUS_LABELS = {
  achieved: "Đạt mục tiêu",
  below: "Chưa đạt mục tiêu",
  low: "Cần củng cố nền tảng",
  unconfigured: "Đã thi · chưa đặt mục tiêu",
};
export function examDate(timestamp: number) {
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(timestamp * 1000);
}
export function examDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60),
    rest = Math.floor(seconds % 60);
  return minutes >= 60
    ? `${Math.floor(minutes / 60)} giờ ${minutes % 60} phút ${rest} giây`
    : `${minutes} phút ${rest} giây`;
}
