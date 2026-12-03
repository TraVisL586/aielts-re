import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearAllContextHandoffs,
  clearConsumedHandoffCache,
  consumeContextHandoff,
  saveContextHandoff,
} from "./contextHandoff";

afterEach(() => {
  localStorage.clear();
  clearConsumedHandoffCache();
  vi.restoreAllMocks();
});

describe("contextHandoff", () => {
  it("stores context behind an opaque ctx id and cleans storage after consumption", () => {
    const token = saveContextHandoff("Many cities struggle with congestion.");
    expect(token).toBeTruthy();
    expect(token).not.toContain("congestion");
    expect(localStorage.getItem("uc06-ctx-" + token)).toBeTruthy();

    const params = new URLSearchParams(`q=congestion&ctx=${token}`);
    expect(consumeContextHandoff(params)).toBe("Many cities struggle with congestion.");
    expect(localStorage.getItem("uc06-ctx-" + token)).toBeNull();
    expect(consumeContextHandoff(params)).toBe("Many cities struggle with congestion.");
  });

  it("drops expired entries and skips blank context", () => {
    expect(saveContextHandoff("   ")).toBe("");
    const nowSpy = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    const token = saveContextHandoff("Old essay sentence.");
    nowSpy.mockReturnValue(1_000_000 + 11 * 60 * 1000);
    expect(consumeContextHandoff(new URLSearchParams(`ctx=${token}`))).toBe("");
    expect(localStorage.getItem("uc06-ctx-" + token)).toBeNull();
  });

  it("ignores legacy ?context= query param when ?ctx= is absent and clears all on logout", () => {
    expect(consumeContextHandoff(new URLSearchParams("q=bank&context=By+the+river."))).toBe("");
    const token = saveContextHandoff("Sensitive essay context.");
    clearAllContextHandoffs();
    expect(localStorage.getItem("uc06-ctx-" + token)).toBeNull();
    expect(consumeContextHandoff(new URLSearchParams(`ctx=${token}`))).toBe("");
  });

  it("isolates context handoffs across distinct owners", () => {
    const token = saveContextHandoff("Learner A private sentence.", "actor-a");
    expect(consumeContextHandoff(new URLSearchParams(`ctx=${token}`), "actor-b")).toBe("");
    expect(localStorage.getItem("uc06-ctx-" + token)).toBeNull();
  });
});
