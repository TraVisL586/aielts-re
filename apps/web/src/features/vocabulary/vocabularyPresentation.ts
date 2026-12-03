import type { Card, Sense } from "../../services/vocabularyService";

export function matchesSenseQuery(sense: Sense, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;
  // Học viên có thể tìm bằng cả câu gợi ý hoặc một dạng biến đổi của từ.
  const tokens = normalized.match(/[a-z]+(?:-[a-z]+)*/g) || [];
  return (
    `${sense.word} ${sense.definition_vi}`.toLowerCase().includes(normalized) ||
    tokens.some((token) => sense.forms.includes(token))
  );
}

export const localDay = (): string =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

export const day = (value: string): string =>
  new Date(value + "T12:00:00").toLocaleDateString("vi-VN", {
    day: "numeric",
    month: "numeric",
  });

export const dueLabel = (value: string): string =>
  value < localDay() ? "đang đến hạn" : value === localDay() ? "hôm nay" : day(value);

export const cardState = (card: Card): "paused" | "due" | "upcoming" =>
  card.paused ? "paused" : card.due_date <= localDay() ? "due" : "upcoming";

export type ForecastDay = {
  date: string;
  label: string;
  count: number;
  highLoad: boolean;
};

export function buildForecast7Days(cards: Card[], todayStr = localDay()): ForecastDay[] {
  const counts = new Map<string, number>();
  for (const card of cards) {
    if (card.paused) continue;
    const bucket = card.due_date <= todayStr ? todayStr : card.due_date;
    counts.set(bucket, (counts.get(bucket) || 0) + 1);
  }
  const [y, m, d] = todayStr.split("-").map(Number);
  const result: ForecastDay[] = [];
  for (let offset = 0; offset < 7; offset += 1) {
    const dt = new Date(Date.UTC(y, m - 1, d + offset, 12, 0, 0));
    const date = dt.toISOString().slice(0, 10);
    const count = counts.get(date) || 0;
    result.push({
      date,
      label: offset === 0 ? "Hôm nay" : day(date),
      count,
      highLoad: count >= 8,
    });
  }
  return result;
}

export const modeNames: Record<string, string> = {
  cloze: "Điền từ đúng dạng",
  production: "Việt → Anh",
  recognition: "Tự nhớ nghĩa",
  audio: "Nghe → viết",
  sentence: "Dùng từ trong câu",
};

export const topics: Record<string, string> = {
  Environment: "Môi trường",
  Society: "Xã hội",
  Education: "Giáo dục",
  Technology: "Công nghệ",
  Finance: "Tài chính",
};

export const labels: Record<string, string> = {
  correct: "Chính xác",
  typo: "Chú ý chính tả",
  word_form: "Cần đổi dạng từ",
  usage_minor: "Đúng nghĩa, cần sửa câu",
  wrong: "Cùng xem lại nhé",
  assisted: "Hoàn thành với gợi ý",
  self_remembered: "Tự đánh giá: đã nhớ",
  self_forgot: "Tự đánh giá: cần ôn lại",
};
