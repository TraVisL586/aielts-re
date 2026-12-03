const STORAGE_PREFIX = "uc06-ctx-";
const HANDOFF_TTL_MS = 10 * 60 * 1000;
const MAX_STORED_ENTRIES = 20;
const MAX_CONTEXT_LENGTH = 2000;

interface StoredHandoff {
  context: string;
  expiresAt: number;
  ownerKey?: string;
}

const consumedInTab = new Map<string, string>();
const memoryFallback = new Map<string, StoredHandoff>();

function purgeExpired(now: number): void {
  for (const [id, entry] of memoryFallback.entries()) {
    if (entry.expiresAt <= now) memoryFallback.delete(id);
  }
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key?.startsWith(STORAGE_PREFIX)) keys.push(key);
    }
    const valid: { key: string; expiresAt: number }[] = [];
    for (const key of keys) {
      const raw = window.localStorage.getItem(key);
      if (!raw) {
        window.localStorage.removeItem(key);
        continue;
      }
      try {
        const parsed = JSON.parse(raw) as { expiresAt?: number };
        if (!parsed.expiresAt || parsed.expiresAt <= now) {
          window.localStorage.removeItem(key);
        } else {
          valid.push({ key, expiresAt: parsed.expiresAt });
        }
      } catch {
        window.localStorage.removeItem(key);
      }
    }
    if (valid.length > MAX_STORED_ENTRIES) {
      valid.sort((a, b) => a.expiresAt - b.expiresAt);
      for (const extra of valid.slice(0, valid.length - MAX_STORED_ENTRIES)) {
        window.localStorage.removeItem(extra.key);
      }
    }
  } catch {
    // Fallback sang bộ nhớ trong tab.
  }
}

function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().slice(0, 12);
  }
  return Math.random().toString(36).slice(2, 14);
}

/**
 * Lưu trích đoạn câu Writing vào storage cục bộ dưới mã mờ (`?ctx=`) để nội dung bài viết
 * không đi qua URL/referrer.
 */
export function saveContextHandoff(rawContext: string, ownerKey?: string): string {
  const context = rawContext.slice(0, MAX_CONTEXT_LENGTH);
  if (!context.trim()) return "";
  const now = Date.now();
  purgeExpired(now);
  const id = generateId();
  const payload: StoredHandoff = ownerKey
    ? { context, expiresAt: now + HANDOFF_TTL_MS, ownerKey }
    : { context, expiresAt: now + HANDOFF_TTL_MS };
  memoryFallback.set(id, payload);
  try {
    window.localStorage.setItem(STORAGE_PREFIX + id, JSON.stringify(payload));
  } catch {
    // Best effort.
  }
  return id;
}

/** Đọc một lần theo mã `?ctx=` (an toàn cho StrictMode và tách chủ tài khoản). */
export function consumeContextHandoff(params: URLSearchParams, expectedOwnerKey?: string): string {
  const now = Date.now();
  const ctxId = params.get("ctx");
  if (ctxId) {
    const cacheKey = `${expectedOwnerKey ?? ""}::${ctxId}`;
    const cached = consumedInTab.get(cacheKey);
    if (cached !== undefined) return cached;
    let resolved = "";
    const matchesOwner = (entryOwner?: string) => !entryOwner || !expectedOwnerKey || entryOwner === expectedOwnerKey;
    try {
      const raw = window.localStorage.getItem(STORAGE_PREFIX + ctxId);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredHandoff>;
        if (parsed.context && (!parsed.expiresAt || parsed.expiresAt > now) && matchesOwner(parsed.ownerKey)) {
          resolved = parsed.context.slice(0, MAX_CONTEXT_LENGTH);
        }
        window.localStorage.removeItem(STORAGE_PREFIX + ctxId);
      }
    } catch {
      // Thử đọc trong bộ nhớ tab.
    }
    if (!resolved) {
      const mem = memoryFallback.get(ctxId);
      if (mem && mem.expiresAt > now && matchesOwner(mem.ownerKey)) {
        resolved = mem.context.slice(0, MAX_CONTEXT_LENGTH);
      }
      memoryFallback.delete(ctxId);
    }
    consumedInTab.set(cacheKey, resolved);
    purgeExpired(now);
    return resolved;
  }
  purgeExpired(now);
  return "";
}

export function clearConsumedHandoffCache(): void {
  consumedInTab.clear();
  memoryFallback.clear();
}

export function clearAllContextHandoffs(): void {
  clearConsumedHandoffCache();
  try {
    for (let i = window.localStorage.length - 1; i >= 0; i -= 1) {
      const key = window.localStorage.key(i);
      if (key?.startsWith(STORAGE_PREFIX)) window.localStorage.removeItem(key);
    }
  } catch {
    // Best effort.
  }
}
