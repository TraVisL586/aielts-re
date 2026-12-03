import { deleteRoomRecordingsByOwner } from "../../services/speakingRoomStorage";

const LOCAL_EXACT_KEYS = ["aielts.speaking.session.v1", "uc06-session"];
const LOCAL_PREFIXES = ["uc06-ctx-"];
const SESSION_PREFIXES = [
  "aielts.vocab.",
  "aielts.study.",
  "aielts.ws.scroll.",
  "uc06-review-draft:",
  "aielts.writing.guest-draft:",
];
const PENDING_DEVICE_ERASURE_KEY = "aielts.speaking.pending_device_erasure.v1";

export function readPendingDeviceErasureActors(): string[] {
  try {
    const raw = window.localStorage.getItem(PENDING_DEVICE_ERASURE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string" && item.length > 0)
      : [];
  } catch {
    return [];
  }
}

export function hasPendingDeviceErasure(actorId: string): boolean {
  return readPendingDeviceErasureActors().includes(actorId);
}

export function markPendingDeviceErasure(actorId: string): void {
  try {
    const actors = readPendingDeviceErasureActors();
    if (!actors.includes(actorId)) {
      window.localStorage.setItem(PENDING_DEVICE_ERASURE_KEY, JSON.stringify([...actors, actorId]));
    }
  } catch {
    // Trình duyệt có thể chặn localStorage ở chế độ riêng tư.
  }
}

export function clearPendingDeviceErasure(actorId: string): void {
  try {
    const remaining = readPendingDeviceErasureActors().filter((item) => item !== actorId);
    if (remaining.length > 0) {
      window.localStorage.setItem(PENDING_DEVICE_ERASURE_KEY, JSON.stringify(remaining));
    } else {
      window.localStorage.removeItem(PENDING_DEVICE_ERASURE_KEY);
    }
  } catch {
    // Trình duyệt có thể chặn localStorage ở chế độ riêng tư.
  }
}

function removeMatchingKeys(storage: Storage, exact: string[], prefixes: string[]): void {
  for (const key of exact) storage.removeItem(key);
  for (let i = storage.length - 1; i >= 0; i -= 1) {
    const key = storage.key(i);
    if (key && prefixes.some((prefix) => key.startsWith(prefix))) {
      storage.removeItem(key);
    }
  }
}

export interface ClearClientLearningOptions {
  actorId?: string;
  /** True khi người học xác nhận Xóa lịch sử học tập (xóa cả bản thu IndexedDB của tài khoản). */
  eraseRoomRecordings?: boolean;
}

export interface ClearClientLearningResult {
  storageCleared: boolean;
  recordingsCleared: boolean;
}

/** Xóa toàn bộ nháp, vị trí cuộn và ngữ cảnh chuyển tiếp cục bộ khi đăng xuất hoặc xóa dữ liệu học tập. */
export async function clearClientLearningStorage(
  options: ClearClientLearningOptions = {},
): Promise<ClearClientLearningResult> {
  let storageCleared = true;
  let recordingsCleared = true;
  try {
    removeMatchingKeys(window.localStorage, LOCAL_EXACT_KEYS, LOCAL_PREFIXES);
    removeMatchingKeys(window.sessionStorage, [], SESSION_PREFIXES);
  } catch {
    storageCleared = false;
  }
  if (options.eraseRoomRecordings && options.actorId) {
    try {
      await deleteRoomRecordingsByOwner(options.actorId);
      clearPendingDeviceErasure(options.actorId);
    } catch {
      markPendingDeviceErasure(options.actorId);
      recordingsCleared = false;
    }
  }
  return { storageCleared, recordingsCleared };
}
