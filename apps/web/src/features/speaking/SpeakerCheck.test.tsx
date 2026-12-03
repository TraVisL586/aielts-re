import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SpeakerCheck } from "./SpeakerCheck";

const mockApi = vi.hoisted(() => ({
  voiceSample: vi.fn(),
}));

vi.mock("../../services/speakingService", () => ({
  speakingApi: mockApi,
}));

describe("SpeakerCheck — phát đúng giọng giám khảo đã chọn", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function (this: HTMLMediaElement) {
      this.dispatchEvent(new Event("ended"));
      return Promise.resolve();
    });
    if (!URL.createObjectURL) {
      Object.defineProperty(URL, "createObjectURL", { value: vi.fn(() => "blob:mock-voice"), writable: true });
    } else {
      vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-voice");
    }
    if (!URL.revokeObjectURL) {
      Object.defineProperty(URL, "revokeObjectURL", { value: vi.fn(), writable: true });
    } else {
      vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    }
  });

  it("phát đúng giọng trình duyệt đã chọn và không đánh vần AIELTS", async () => {
    const speak = vi.fn((utterance: SpeechSynthesisUtterance) => {
      utterance.onend?.(new Event("end") as SpeechSynthesisEvent);
    });
    const cancel = vi.fn();
    const zira = { voiceURI: "zira-uri", name: "Microsoft Zira Desktop", lang: "en-US" } as SpeechSynthesisVoice;
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: { getVoices: () => [zira], speak, cancel, paused: false, resume: vi.fn() },
    });
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      configurable: true,
      value: class MockUtterance {
        text: string;
        voice: SpeechSynthesisVoice | null = null;
        lang = "";
        volume = 1;
        onend: ((event: SpeechSynthesisEvent) => void) | null = null;
        onerror: ((event: SpeechSynthesisErrorEvent) => void) | null = null;
        constructor(text: string) {
          this.text = text;
        }
      },
    });

    const onStatus = vi.fn();
    render(
      <SpeakerCheck
        voice={{ id: "zira-uri", name: "Microsoft Zira Desktop", lang: "en-US", source: "browser" }}
        onStatusChange={onStatus}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Thử loa \/ tai nghe/ }));

    expect(speak).toHaveBeenCalledTimes(1);
    expect(cancel).not.toHaveBeenCalled();
    const spoken = speak.mock.calls[0][0] as SpeechSynthesisUtterance;
    expect(spoken.voice).toBe(zira);
    expect(spoken.text).toBe("Hello, A-IELTS.");
    expect(spoken.text).not.toContain("AIELTS");
    await waitFor(() => expect(onStatus).toHaveBeenCalledWith(expect.stringContaining("Zira en-US")));
  });

  it("tự lùi sang mẫu thử Hello AIELTS chuẩn khi giọng trình duyệt bị lỗi như Ken en-AU", async () => {
    const speak = vi.fn((utterance: SpeechSynthesisUtterance) => {
      utterance.onerror?.(new Event("error") as SpeechSynthesisErrorEvent);
    });
    const ken = {
      voiceURI: "ken-au",
      name: "Microsoft Ken Online (Natural) - English (Australia)",
      lang: "en-AU",
      localService: false,
    } as SpeechSynthesisVoice;
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        getVoices: () => [ken],
        speak,
        cancel: vi.fn(),
        paused: false,
        speaking: false,
        pending: false,
        resume: vi.fn(),
      },
    });
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      configurable: true,
      value: class MockUtterance {
        text: string;
        voice: SpeechSynthesisVoice | null = null;
        lang = "";
        volume = 1;
        onstart: ((event: SpeechSynthesisEvent) => void) | null = null;
        onend: ((event: SpeechSynthesisEvent) => void) | null = null;
        onerror: ((event: SpeechSynthesisErrorEvent) => void) | null = null;
        constructor(text: string) {
          this.text = text;
        }
      },
    });

    const onStatus = vi.fn();
    render(
      <SpeakerCheck
        voice={{
          id: "ken-au",
          name: "Microsoft Ken Online (Natural) - English (Australia)",
          lang: "en-AU",
          source: "browser",
        }}
        onStatusChange={onStatus}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Thử loa \/ tai nghe/ }));

    await waitFor(() => expect(onStatus).toHaveBeenCalledWith(expect.stringContaining("Hello AIELTS")));
    expect(onStatus).toHaveBeenCalledWith(expect.stringContaining("Ken en-AU"));
  });

  it("gọi đúng /voice-sample với voice_id khi người học chọn giọng Windows máy chủ", async () => {
    mockApi.voiceSample.mockResolvedValue(new Blob(["RIFFmockWAVE"], { type: "audio/wav" }));
    const onStatus = vi.fn();

    render(
      <SpeakerCheck
        voice={{ id: "HKEY_DAVID", name: "Microsoft David Desktop", lang: "en-US", source: "windows" }}
        onStatusChange={onStatus}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Thử loa \/ tai nghe/ }));

    await waitFor(() => expect(mockApi.voiceSample).toHaveBeenCalledWith("HKEY_DAVID", expect.any(AbortSignal)));
    await waitFor(() => expect(onStatus).toHaveBeenCalledWith(expect.stringContaining("David en-US")));
  });

  it("xóa trạng thái cũ khi đổi sang giọng khác", async () => {
    mockApi.voiceSample.mockResolvedValue(new Blob(["RIFFmockWAVE"], { type: "audio/wav" }));
    const onStatus = vi.fn();
    const { rerender } = render(
      <SpeakerCheck
        voice={{ id: "HKEY_DAVID", name: "Microsoft David Desktop", lang: "en-US", source: "windows" }}
        onStatusChange={onStatus}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Thử loa \/ tai nghe/ }));
    await waitFor(() => expect(onStatus).toHaveBeenCalledWith(expect.stringContaining("David en-US")));

    onStatus.mockClear();
    rerender(
      <SpeakerCheck
        voice={{ id: "HKEY_ZIRA", name: "Microsoft Zira Desktop", lang: "en-US", source: "windows" }}
        onStatusChange={onStatus}
      />,
    );
    expect(onStatus).toHaveBeenCalledWith("");
  });
});
