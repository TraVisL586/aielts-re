import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

it("starts a reusable audio context in the user gesture and releases fallback playback", async () => {
  vi.resetModules();
  const source = {
    buffer: null,
    onended: null as (() => void) | null,
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    disconnect: vi.fn(),
  };
  let context!: FakeContext;
  class FakeContext {
    state = "suspended";
    destination = {};
    constructor() {
      context = this;
    }
    resume = vi.fn(async () => {
      this.state = "running";
    });
    decodeAudioData = vi.fn(async () => ({ duration: 3 }));
    createBufferSource = () => source;
  }
  vi.stubGlobal("AudioContext", FakeContext);
  const { prepareExaminerAudio, playUnlockedExaminerAudio } = await import("./examinerAudio");
  const blob = { arrayBuffer: async () => new ArrayBuffer(1) } as Blob;
  expect(await playUnlockedExaminerAudio(blob, vi.fn())).toBeNull();
  prepareExaminerAudio();
  expect(context.resume).toHaveBeenCalledOnce();
  const ended = vi.fn();
  const stop = await playUnlockedExaminerAudio(blob, ended);
  expect(source.connect).toHaveBeenCalledWith(context.destination);
  expect(source.start).toHaveBeenCalledOnce();
  source.onended?.();
  expect(ended).toHaveBeenCalledOnce();
  stop?.();
  expect(source.onended).toBeNull();
  expect(source.stop).toHaveBeenCalledOnce();
  expect(source.disconnect).toHaveBeenCalledOnce();
});
