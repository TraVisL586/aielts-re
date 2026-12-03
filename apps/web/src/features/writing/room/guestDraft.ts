/**
 * Bài đang viết của khách, giữ tạm trong sessionStorage chỉ trong lúc đi đăng nhập/đăng ký
 * (docs/ux/auth-and-guest-trial.md). Đọc một lần rồi xóa; không gửi lên server, không dùng localStorage.
 */
export const GUEST_DRAFT_PREFIX = "aielts.writing.guest-draft:";
const MAX_AGE_MS = 2 * 60 * 60 * 1000;
const MAX_CHARS = 20000;

interface StoredDraft {
  prompt: string;
  essay: string;
  savedAt: number;
}

export function saveGuestDraft(roomId: string, prompt: string, essay: string): void {
  if (!essay.trim() || essay.length > MAX_CHARS) return;
  try {
    const value: StoredDraft = { prompt, essay, savedAt: Date.now() };
    window.sessionStorage.setItem(GUEST_DRAFT_PREFIX + roomId, JSON.stringify(value));
  } catch {
    // Trình duyệt chặn storage: người học vẫn có thể sao chép bài thủ công.
  }
}

/** Bài đã giữ nếu đúng phòng, đúng đề và chưa quá hạn. Không xóa: gọi clearGuestDraft sau khi đã hiện lại bài. */
export function readGuestDraft(roomId: string, prompt: string): string | null {
  try {
    const raw = window.sessionStorage.getItem(GUEST_DRAFT_PREFIX + roomId);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<StoredDraft>;
    if (
      value.prompt !== prompt ||
      typeof value.essay !== "string" ||
      value.essay.length > MAX_CHARS ||
      typeof value.savedAt !== "number" ||
      Date.now() - value.savedAt > MAX_AGE_MS
    ) {
      return null;
    }
    return value.essay;
  } catch {
    return null;
  }
}

export function clearGuestDraft(roomId: string): void {
  try {
    window.sessionStorage.removeItem(GUEST_DRAFT_PREFIX + roomId);
  } catch {
    // Best effort.
  }
}
