import { afterEach, describe, expect, it } from "vitest";
import type { Session } from "../../services/vocabularyService";
import { clearAllReviewDrafts, readReviewDraft, writeReviewDraft } from "./reviewDraft";

afterEach(() => {
  window.sessionStorage.clear();
});

function makeSession(overrides: Partial<Session> = {}): Session {
  return {
    session_id: "sess-1",
    status: "active",
    cursor: 0,
    total: 5,
    mode: "auto",
    results: [],
    challenge: {
      challenge_id: "ch-1",
      prompt: "Giảm nhẹ tác động",
      mode: "production",
      topic: "Environment",
      hinted: false,
      revealed: false,
    },
    ...overrides,
  };
}

describe("reviewDraft", () => {
  it("lưu và khôi phục nháp + pending request_id khớp tài khoản, phiên và challenge", () => {
    const session = makeSession();
    writeReviewDraft(
      session,
      "mitig",
      { kind: "answer:submit", payload: { challenge_id: "ch-1", request_id: "req-1", answer: "mitig" } },
      "learner-a",
    );
    expect(readReviewDraft(session, "learner-a")).toMatchObject({
      ownerKey: "learner-a",
      sessionId: "sess-1",
      challengeId: "ch-1",
      answer: "mitig",
      pending: { kind: "answer:submit", payload: { request_id: "req-1" } },
    });
  });

  it("không cho tài khoản khác đọc nháp của tài khoản trước và tự dọn sạch", () => {
    const session = makeSession();
    writeReviewDraft(session, "private draft", null, "learner-a");
    expect(readReviewDraft(session, "learner-b")).toBeNull();

    clearAllReviewDrafts();
    expect(readReviewDraft(session, "learner-a")).toBeNull();
  });

  it("xóa nháp khi challenge hoặc trạng thái phiên đã đổi", () => {
    const s1 = makeSession();
    writeReviewDraft(s1, "mitigate", null, "learner-a");
    const s2 = makeSession({ challenge: { ...s1.challenge!, challenge_id: "ch-2" } });
    expect(readReviewDraft(s2, "learner-a")).toBeNull();
  });
});
