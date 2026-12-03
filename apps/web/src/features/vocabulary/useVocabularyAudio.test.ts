import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { vocabApi } from "../../services/vocabularyService";
import { useVocabularyAudio } from "./useVocabularyAudio";

vi.mock("../../services/vocabularyService", () => ({ vocabApi: vi.fn() }));
const api = vi.mocked(vocabApi);

beforeEach(() => {
  api.mockReset();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Vocabulary audio lifecycle", () => {
  it("ignores a dictionary response from a question that has already changed", async () => {
    let resolve!: (value: unknown) => void;
    api.mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }) as never,
    );
    const AudioMock = vi.fn();
    vi.stubGlobal("Audio", AudioMock);
    const { result, rerender } = renderHook(({ scope }) => useVocabularyAudio(scope, "en-GB", vi.fn()), {
      initialProps: { scope: "q1" },
    });
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.speak("bank");
    });
    rerender({ scope: "q2" });
    await act(async () => {
      resolve({ audio_uk: "https://example.test/bank.ogg" });
      await pending;
    });
    expect(AudioMock).not.toHaveBeenCalled();
    expect(result.current.status).toBe("idle");
  });

  it("stops an active recording when the learner changes question", async () => {
    api.mockResolvedValue({ audio_uk: "https://example.test/bank.ogg" } as never);
    const recording = {
      play: vi.fn(async () => undefined),
      pause: vi.fn(),
      onended: null,
      onerror: null,
    };
    vi.stubGlobal(
      "Audio",
      vi.fn(function () {
        return recording;
      }),
    );
    const { result, rerender } = renderHook(({ scope }) => useVocabularyAudio(scope, "en-GB", vi.fn()), {
      initialProps: { scope: "q1" },
    });
    await act(async () => {
      await result.current.speak("bank");
    });
    expect(result.current.status).toBe("playing");
    rerender({ scope: "q2" });
    expect(recording.pause).toHaveBeenCalledOnce();
    expect(recording.onended).toBeNull();
    expect(result.current.status).toBe("idle");
  });

  it("reports unavailable audio without sending any answer or changing a schedule", async () => {
    api.mockRejectedValue(new Error("offline"));
    vi.stubGlobal("speechSynthesis", { getVoices: () => [] });
    const notice = vi.fn();
    const { result } = renderHook(() => useVocabularyAudio("q1", "en-GB", notice));
    await act(async () => {
      await result.current.speak("bank");
    });
    await waitFor(() => expect(result.current.status).toBe("unavailable"));
    expect(notice.mock.calls[0][0]).toContain("không làm bạn bị tính sai");
    expect(api.mock.calls).toEqual([["/dictionary?q=bank", undefined, { silentUnauthorized: true }]]);
  });
});
