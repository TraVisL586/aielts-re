import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SpeakingConversation } from "./liveAudio";

class Socket {
  static OPEN = 1;
  static current: Socket;
  readyState = 1;
  bufferedAmount = 0;
  send = vi.fn();
  close = vi.fn();
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onerror?: () => void;
  onclose?: () => void;
  constructor() {
    Socket.current = this;
  }
  receive(message: unknown) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
}
const track = { enabled: true, stop: vi.fn() };
const sources: {
  stop: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  onended: (() => void) | null;
}[] = [];
class Context {
  currentTime = 0;
  destination = {};
  resume = vi.fn().mockResolvedValue(undefined);
  close = vi.fn().mockResolvedValue(undefined);
  audioWorklet = { addModule: vi.fn().mockResolvedValue(undefined) };
  createMediaStreamSource = () => ({ connect: vi.fn(), disconnect: vi.fn() });
  createBuffer = (_channels: number, length: number, rate: number) => ({
    getChannelData: () => new Float32Array(length),
    duration: length / rate,
  });
  createBufferSource() {
    const source = {
      buffer: null,
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
      onended: null,
    };
    sources.push(source);
    return source;
  }
}
class Worklet {
  static current: Worklet;
  port = { onmessage: null as null | ((event: { data: ArrayBuffer | null }) => void), postMessage: vi.fn() };
  connect = vi.fn();
  disconnect = vi.fn();
  constructor() {
    Worklet.current = this;
  }
}
function callbacks() {
  return {
    onReady: vi.fn(),
    onSpeaking: vi.fn(),
    onAnswerReady: vi.fn(),
    onAnswerStarted: vi.fn(),
    onAnswerEnded: vi.fn(),
    onTranscript: vi.fn(),
    onError: vi.fn(),
  };
}

beforeEach(() => {
  track.enabled = true;
  sources.length = 0;
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal("AudioContext", Context);
  vi.stubGlobal("AudioWorkletNode", Worklet);
  vi.stubGlobal("navigator", {
    mediaDevices: {
      getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [track], getAudioTracks: () => [track] }),
    },
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("waits for the question to finish and keeps the answer open through thinking and muting", async () => {
  const events = callbacks();
  const live = new SpeakingConversation(events);
  await live.start(3, "learning");
  expect(track.enabled).toBe(false);
  const socket = Socket.current;
  socket.onopen?.();
  expect(JSON.parse(socket.send.mock.calls[0][0])).toEqual({ type: "start", part: 3, topic_id: "learning" });
  const data = new Int16Array(1600).fill(1200).buffer;
  Worklet.current.port.onmessage?.({ data });
  expect(socket.send).toHaveBeenCalledTimes(1);
  socket.receive({ type: "ready" });
  Worklet.current.port.onmessage?.({ data });
  expect(socket.send).toHaveBeenCalledTimes(1);
  socket.receive({ type: "audio", data: btoa("\0\0\0\0") });
  expect(sources[0].start).toHaveBeenCalledOnce();
  socket.receive({ type: "turn_complete" });
  expect(live.beginAnswer()).toBe(false);
  sources[0].onended?.();
  expect(events.onSpeaking).toHaveBeenLastCalledWith(false);
  expect(events.onAnswerReady).toHaveBeenLastCalledWith(true);
  expect(live.beginAnswer()).toBe(true);
  expect(track.enabled).toBe(true);
  expect(socket.send).toHaveBeenCalledTimes(1);
  Worklet.current.port.onmessage?.({ data });
  expect(socket.send.mock.calls[1][0]).toBe(JSON.stringify({ type: "answer_start" }));
  expect(socket.send).toHaveBeenLastCalledWith(data);
  socket.receive({ type: "audio", data: btoa("\0\0\0\0") });
  socket.receive({ type: "transcript", role: "examiner", text: "Premature question?" });
  socket.receive({ type: "turn_complete" });
  expect(sources).toHaveLength(1);
  expect(events.onTranscript).not.toHaveBeenCalled();
  const calls = socket.send.mock.calls.length;
  live.setPaused(true);
  expect(track.enabled).toBe(false);
  Worklet.current.port.onmessage?.({ data });
  expect(socket.send).toHaveBeenCalledTimes(calls);
  live.setPaused(false);
  expect(track.enabled).toBe(true);
  Worklet.current.port.onmessage?.({ data });
  expect(socket.send).toHaveBeenLastCalledWith(data);
  expect(live.endAnswer()).toBe(true);
  expect(track.enabled).toBe(false);
  expect(Worklet.current.port.postMessage).toHaveBeenLastCalledWith("finish");
  const tail = new ArrayBuffer(512);
  Worklet.current.port.onmessage?.({ data: tail });
  expect(socket.send).toHaveBeenLastCalledWith(tail);
  Worklet.current.port.onmessage?.({ data: null });
  expect(JSON.parse(socket.send.mock.calls.at(-1)![0])).toEqual({ type: "answer_end" });
  expect(live.endAnswer()).toBe(false);
  socket.receive({ type: "audio", data: btoa("\0\0\0\0") });
  expect(sources[1].start).toHaveBeenCalledOnce();
  live.close();
  expect(sources[1].stop).toHaveBeenCalledOnce();
  expect(track.stop).toHaveBeenCalledOnce();
  expect(socket.close).toHaveBeenCalledOnce();
  expect(Worklet.current.port.onmessage).toBeNull();
});

it("finishes a spoken answer even if the worklet is suspended", async () => {
  vi.useFakeTimers();
  const events = callbacks();
  const live = new SpeakingConversation(events);
  await live.start(1, "");
  const socket = Socket.current;
  socket.receive({ type: "ready" });
  socket.receive({ type: "turn_complete" });
  expect(live.beginAnswer()).toBe(true);
  expect(live.endAnswer()).toBe(false);
  Worklet.current.port.onmessage?.({ data: new Int16Array(1600).fill(1200).buffer });
  expect(live.endAnswer()).toBe(true);
  expect(live.beginAnswer()).toBe(false);
  vi.advanceTimersByTime(250);
  expect(socket.send).toHaveBeenLastCalledWith(JSON.stringify({ type: "answer_end" }));
  socket.receive({ type: "turn_complete" });
  expect(live.beginAnswer()).toBe(true);
  live.close();
});

it("waits for speech and ends only after five seconds of consecutive silence", async () => {
  const events = callbacks();
  const live = new SpeakingConversation(events);
  await live.start(1, "");
  Socket.current.receive({ type: "ready" });
  Socket.current.receive({ type: "turn_complete" });
  live.beginAnswer();
  const quiet = new Int16Array(1600).buffer;
  const speech = new Int16Array(1600).fill(1200).buffer;
  const feed = (data: ArrayBuffer | null) => Worklet.current.port.onmessage?.({ data });
  for (let index = 0; index < 60; index++) feed(quiet);
  expect(Socket.current.send).not.toHaveBeenCalled();
  expect(events.onAnswerStarted).not.toHaveBeenCalled();
  feed(speech);
  expect(Socket.current.send.mock.calls).toEqual([[JSON.stringify({ type: "answer_start" })], [speech]]);
  expect(events.onAnswerStarted).toHaveBeenCalledOnce();
  live.setHoldTurn(true);
  for (let index = 0; index < 60; index++) feed(quiet);
  expect(events.onAnswerEnded).not.toHaveBeenCalled();
  live.setHoldTurn(false);
  for (let index = 0; index < 49; index++) feed(quiet);
  expect(events.onAnswerEnded).not.toHaveBeenCalled();
  feed(speech);
  for (let index = 0; index < 50; index++) feed(quiet);
  expect(events.onAnswerEnded).toHaveBeenCalledOnce();
  feed(null);
  expect(Socket.current.send).toHaveBeenLastCalledWith(JSON.stringify({ type: "answer_end" }));
  live.close();
});

it("releases the microphone when the examiner connects but never finishes the first turn", async () => {
  vi.useFakeTimers();
  const events = callbacks();
  const live = new SpeakingConversation(events);
  await live.start(1, "");
  Socket.current.receive({ type: "ready" });
  expect(events.onReady).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(30_000);
  expect(events.onError).toHaveBeenCalledWith("Giám khảo chưa phản hồi. Hãy thử kết nối lại.");
  expect(track.stop).toHaveBeenCalledOnce();
  expect(Socket.current.close).toHaveBeenCalledOnce();
});

it("stops a microphone permission request that resolves after leaving", async () => {
  let allow!: (value: MediaStream) => void;
  vi.mocked(navigator.mediaDevices.getUserMedia).mockReturnValue(
    new Promise((resolve) => {
      allow = resolve;
    }),
  );
  const events = callbacks();
  const live = new SpeakingConversation(events);
  const starting = live.start(1, "");
  await Promise.resolve();
  await Promise.resolve();
  live.close();
  allow({ getTracks: () => [track] } as unknown as MediaStream);
  await starting;
  expect(track.stop).toHaveBeenCalledOnce();
  expect(events.onReady).not.toHaveBeenCalled();
});

it("releases the microphone on provider errors and ignores late messages", async () => {
  const events = callbacks();
  const live = new SpeakingConversation(events);
  await live.start(1, "");
  Socket.current.receive({ type: "error", detail: "Missing Live configuration" });
  expect(events.onError).toHaveBeenCalledWith("Missing Live configuration");
  expect(track.stop).toHaveBeenCalledOnce();
  Socket.current.receive({ type: "ready" });
  Socket.current.receive({ type: "transcript", role: "examiner", text: "Late response" });
  expect(events.onReady).not.toHaveBeenCalled();
  expect(events.onTranscript).not.toHaveBeenCalled();
});
