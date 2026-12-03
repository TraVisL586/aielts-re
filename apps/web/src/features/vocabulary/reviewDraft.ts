import type { Session } from "../../services/vocabularyService";

export type PendingVocabularyRequest = {
  kind: string;
  payload: Record<string, unknown>;
};

export type ReviewDraft = {
  ownerKey: string;
  sessionId: string;
  challengeId: string;
  answer: string;
  pending: PendingVocabularyRequest | null;
};

const PREFIX = "uc06-review-draft:";

function storageKey(ownerKey: string, sessionId: string): string {
  return `${PREFIX}${ownerKey}:${sessionId}`;
}

/**
 * Đọc bản nháp câu trả lời đang nhập theo đúng bộ (tài khoản + phiên + challenge).
 * Khi không khớp tài khoản hoặc challenge thì bỏ qua và dọn sạch nháp cũ.
 */
export function readReviewDraft(session: Session, ownerKey = "default"): ReviewDraft | null {
  const key = storageKey(ownerKey, session.session_id);
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const draft = JSON.parse(raw) as Partial<ReviewDraft>;
    if (
      session.status !== "active" ||
      typeof draft.challengeId !== "string" ||
      draft.ownerKey !== ownerKey ||
      draft.sessionId !== session.session_id ||
      draft.challengeId !== session.challenge?.challenge_id
    ) {
      clearReviewDraft(session.session_id, ownerKey);
      return null;
    }
    if (typeof draft.answer !== "string" || draft.answer.length > 2000) return null;
    const pending = draft.pending ?? null;
    if (
      pending &&
      (typeof pending.kind !== "string" ||
        !pending.kind.startsWith("answer:") ||
        pending.payload?.challenge_id !== draft.challengeId ||
        typeof pending.payload?.request_id !== "string")
    ) {
      return null;
    }
    return {
      ownerKey,
      sessionId: session.session_id,
      challengeId: draft.challengeId,
      answer: draft.answer,
      pending,
    };
  } catch {
    return null;
  }
}

export function writeReviewDraft(
  session: Session,
  answer: string,
  pending: PendingVocabularyRequest | null,
  ownerKey = "default",
): void {
  try {
    if (session.status !== "active" || !session.challenge) {
      clearReviewDraft(session.session_id, ownerKey);
      return;
    }
    const payload: ReviewDraft = {
      ownerKey,
      sessionId: session.session_id,
      challengeId: session.challenge.challenge_id,
      answer,
      pending: pending?.kind.startsWith("answer:") ? pending : null,
    };
    window.sessionStorage.setItem(storageKey(ownerKey, session.session_id), JSON.stringify(payload));
  } catch {
    // Môi trường trình duyệt chặn storage: trạng thái trong bộ nhớ vẫn hoạt động bình thường.
  }
}

export function clearReviewDraft(sessionId: string, ownerKey = "default"): void {
  try {
    window.sessionStorage.removeItem(storageKey(ownerKey, sessionId));
  } catch {
    // Best effort.
  }
}

export function clearAllReviewDrafts(): void {
  try {
    for (let index = window.sessionStorage.length - 1; index >= 0; index -= 1) {
      const name = window.sessionStorage.key(index);
      if (name?.startsWith(PREFIX)) window.sessionStorage.removeItem(name);
    }
  } catch {
    // Best effort.
  }
}
