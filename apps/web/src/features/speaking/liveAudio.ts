import { speakingLiveUrl, type Part } from "../../services/speakingService";
import { pcmToWav } from "./wav";

export type TranscriptMeta = {
  replace?: boolean;
  turn?: number;
};

export type LiveRoomOptions = {
  style?: "exam" | "coach";
  focus?: "all" | "FC" | "LR" | "GRA";
};

type Callbacks = {
  onReady: () => void;
  onSpeaking: (speaking: boolean) => void;
  onAnswerReady: (ready: boolean) => void;
  onAnswerStarted: () => void;
  onAnswerEnded: () => void;
  onRecorded?: (audio: Blob) => void;
  onTranscript: (role: "user" | "examiner", text: string, meta?: TranscriptMeta) => void;
  onError: (message: string) => void;
};

function downsample24kTo16k(pcm24: Int16Array): ArrayBuffer {
  const outLength = Math.max(1, Math.floor((pcm24.length * 16000) / 24000));
  const out = new Int16Array(outLength);
  const ratio = pcm24.length / outLength;
  for (let index = 0; index < outLength; index++) {
    const pos = index * ratio;
    const low = Math.floor(pos);
    const high = Math.min(low + 1, pcm24.length - 1);
    const frac = pos - low;
    out[index] = Math.round(pcm24[low] * (1 - frac) + pcm24[high] * frac);
  }
  return out.buffer;
}

/** Owns microphone, socket and playback resources for one conversation. */
export class SpeakingConversation {
  private socket?: WebSocket;
  private stream?: MediaStream;
  private capture?: AudioContext;
  private playback?: AudioContext;
  private worklet?: AudioWorkletNode;
  private source?: MediaStreamAudioSourceNode;
  private sources = new Set<AudioBufferSourceNode>();
  private nextAudioAt = 0;
  private closed = false;
  private ready = false;
  private paused = false;
  private answerReady = false;
  private answering = false;
  private finishing = false;
  private sentAudio = false;
  private silenceSamples = 0;
  private recording: ArrayBuffer[] = [];
  private candidateSessionPcm: ArrayBuffer[] = [];
  private fullSessionPcm: ArrayBuffer[] = [];
  private holdTurn = false;
  private replyComplete = false;
  private timeout?: number;
  private answerTimeout?: number;

  constructor(private callbacks: Callbacks) {}

  async start(part: Part, topic: string, options?: LiveRoomOptions) {
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === "undefined") {
        throw new Error("Phòng nói cần trình duyệt hỗ trợ micro trên localhost hoặc HTTPS.");
      }
      this.capture = new AudioContext({ sampleRate: 16000 });
      this.playback = new AudioContext({ sampleRate: 24000 });
      await Promise.all([this.capture.resume(), this.playback.resume()]);
      if (this.closed) return;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (this.closed) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      this.stream = stream;
      this.setPaused(false);
      await this.capture.audioWorklet.addModule(`${import.meta.env.BASE_URL}audio/pcm-capture.js`);
      if (this.closed) return;
      this.source = this.capture.createMediaStreamSource(stream);
      this.worklet = new AudioWorkletNode(this.capture, "pcm-capture");
      this.worklet.port.onmessage = ({ data }: MessageEvent<ArrayBuffer | null>) => {
        if (data === null) {
          this.finishAnswer();
          return;
        }
        if (
          (!this.answering && !this.finishing) ||
          this.paused ||
          this.closed ||
          this.socket?.readyState !== WebSocket.OPEN
        )
          return;
        if (this.socket.bufferedAmount > 64_000) {
          this.fail("Kết nối đang chậm, buổi nói đã dừng. Hãy kiểm tra mạng rồi mở lại phòng.");
          return;
        }
        if (this.answering) {
          const pcm = new Int16Array(data);
          const power = pcm.reduce((sum, sample) => sum + sample ** 2, 0) / pcm.length;
          const voiced = power >= (32768 * 0.012) ** 2;
          if (!this.sentAudio) {
            if (!voiced || !this.sendControl("answer_start")) return;
            this.sentAudio = true;
            this.callbacks.onAnswerStarted();
          }
          this.silenceSamples = voiced ? 0 : this.silenceSamples + pcm.length;
        } else if (!this.sentAudio) return;
        if (this.callbacks.onRecorded) this.recording.push(data);
        this.candidateSessionPcm.push(data);
        this.fullSessionPcm.push(data);
        this.socket.send(data);
        if (this.answering && this.answerTimeout === undefined && !this.holdTurn && this.silenceSamples >= 5 * 16000)
          this.endAnswer();
      };
      this.source.connect(this.worklet);
      // The processor outputs silence; connecting it keeps capture running.
      this.worklet.connect(this.capture.destination);
      const socket = new WebSocket(speakingLiveUrl());
      this.socket = socket;
      this.waitForExaminer("Kết nối phòng luyện nói quá lâu. Hãy kiểm tra mạng rồi thử lại.");
      socket.onopen = () => {
        if (!this.closed) {
          socket.send(
            JSON.stringify({
              type: "start",
              part,
              topic_id: topic,
              ...(options?.style ? { style: options.style } : {}),
              ...(options?.focus ? { focus: options.focus } : {}),
            }),
          );
        }
      };
      socket.onmessage = (event) => {
        if (this.closed) return;
        try {
          const message = JSON.parse(event.data);
          if (message.type === "ready") {
            this.waitForExaminer();
            this.ready = true;
            this.callbacks.onReady();
          } else if (message.type === "audio") {
            if (!this.answering && !this.finishing) {
              this.waitForExaminer();
              this.play(message.data);
            }
          } else if (message.type === "interrupted") {
            this.interrupt();
          } else if (message.type === "turn_complete" && !this.answering && !this.finishing) {
            window.clearTimeout(this.timeout);
            this.replyComplete = true;
            this.updateAnswerReady();
          } else if (
            message.type === "transcript" &&
            (message.role === "user" || (message.role === "examiner" && !this.answering && !this.finishing))
          ) {
            this.callbacks.onTranscript(message.role, message.text, {
              replace: Boolean(message.replace),
              turn: typeof message.turn === "number" ? message.turn : undefined,
            });
          } else if (message.type === "error") {
            this.fail(message.detail || "Phòng luyện nói gặp lỗi. Hãy thử mở lại phòng.");
          }
        } catch {
          this.fail("Không đọc được phản hồi âm thanh. Hãy mở lại phòng.");
        }
      };
      socket.onerror = () => this.fail("Không kết nối được phòng nói. Kiểm tra backend và kết nối mạng rồi thử lại.");
      socket.onclose = () => {
        if (!this.closed) this.fail("Kết nối phòng nói đã đóng. Bạn có thể mở lại để tiếp tục.");
      };
    } catch (cause) {
      const message =
        cause instanceof DOMException && cause.name === "NotAllowedError"
          ? "Quyền micro đã bị từ chối. Hãy cho phép micro trong trình duyệt rồi mở lại phòng."
          : cause instanceof DOMException && cause.name === "NotFoundError"
            ? "Không tìm thấy micro. Hãy kết nối thiết bị rồi thử lại."
            : cause instanceof Error
              ? cause.message
              : "Không mở được phòng nói.";
      this.fail(message);
    }
  }

  private waitForExaminer(message = "Giám khảo chưa phản hồi. Hãy thử kết nối lại.") {
    window.clearTimeout(this.timeout);
    this.timeout = window.setTimeout(() => this.fail(message), 30_000);
  }

  private play(encoded: string) {
    const context = this.playback;
    if (!context || this.closed) return;
    this.replyComplete = false;
    const bytes = Uint8Array.from(atob(encoded), (value) => value.charCodeAt(0));
    const pcm = new DataView(bytes.buffer);
    const examinerSamples = new Int16Array(bytes.length / 2);
    for (let index = 0; index < examinerSamples.length; index++) examinerSamples[index] = pcm.getInt16(index * 2, true);
    this.fullSessionPcm.push(downsample24kTo16k(examinerSamples));
    const buffer = context.createBuffer(1, bytes.length / 2, 24000);
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < samples.length; index++) samples[index] = examinerSamples[index] / 32768;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    this.sources.add(source);
    source.onended = () => {
      this.sources.delete(source);
      source.disconnect();
      if (!this.closed && !this.sources.size) this.callbacks.onSpeaking(false);
      this.updateAnswerReady();
    };
    this.nextAudioAt = Math.max(context.currentTime + 0.02, this.nextAudioAt);
    source.start(this.nextAudioAt);
    this.nextAudioAt += buffer.duration;
    this.updateAnswerReady();
    this.callbacks.onSpeaking(true);
  }

  private interrupt() {
    this.sources.forEach((source) => {
      source.onended = null;
      source.stop();
      source.disconnect();
    });
    this.sources.clear();
    this.nextAudioAt = 0;
    if (!this.closed) this.callbacks.onSpeaking(false);
    this.updateAnswerReady();
  }

  private updateAnswerReady() {
    const ready =
      this.ready && !this.closed && this.replyComplete && !this.answering && !this.finishing && this.sources.size === 0;
    if (ready === this.answerReady) return;
    this.answerReady = ready;
    this.callbacks.onAnswerReady(ready);
  }

  beginAnswer(durationSeconds?: number) {
    if (!this.answerReady) return false;
    if (durationSeconds && !this.sendControl("answer_start")) return false;
    this.answering = true;
    this.sentAudio = durationSeconds !== undefined;
    this.setPaused(this.paused);
    this.replyComplete = false;
    this.updateAnswerReady();
    if (durationSeconds) {
      this.answerTimeout = window.setTimeout(() => this.endAnswer(), durationSeconds * 1000);
      this.callbacks.onAnswerStarted();
    }
    return true;
  }

  endAnswer() {
    if (!this.answering || !this.sentAudio) return false;
    window.clearTimeout(this.answerTimeout);
    this.answerTimeout = undefined;
    this.answering = false;
    this.finishing = true;
    this.setPaused(this.paused);
    this.worklet?.port.postMessage("finish");
    // Send the end signal even if the audio worklet cannot flush (e.g. a suspended capture device).
    this.timeout = window.setTimeout(() => this.finishAnswer(), 250);
    this.callbacks.onAnswerEnded();
    return true;
  }

  private finishAnswer() {
    if (!this.finishing || this.closed) return;
    this.finishing = false;
    this.saveRecording();
    if (!this.sendControl("answer_end")) return;
    this.waitForExaminer();
  }

  captureSessionAudio(): { fullSession: Blob | null; candidateOnly: Blob | null } {
    return {
      fullSession: this.fullSessionPcm.length ? pcmToWav(this.fullSessionPcm) : null,
      candidateOnly: this.candidateSessionPcm.length ? pcmToWav(this.candidateSessionPcm) : null,
    };
  }

  private saveRecording() {
    if (!this.recording.length) return;
    this.callbacks.onRecorded?.(pcmToWav(this.recording));
    this.recording = [];
  }

  private sendControl(type: "answer_start" | "answer_end") {
    try {
      if (this.socket?.readyState === WebSocket.OPEN) {
        this.socket.send(JSON.stringify({ type }));
        return true;
      }
    } catch {
      // A socket can close before the control message is sent.
    }
    this.fail("Kết nối phòng nói đã đóng. Hãy thử kết nối lại.");
    return false;
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    this.silenceSamples = 0;
    this.stream?.getAudioTracks().forEach((track) => {
      track.enabled = this.answering && !paused;
    });
    if (this.answering) this.worklet?.port.postMessage(paused ? "mute" : "capture");
  }

  setHoldTurn(hold: boolean) {
    this.holdTurn = hold;
    this.silenceSamples = 0;
  }

  private fail(message: string) {
    if (this.closed) return;
    this.close();
    this.callbacks.onError(message);
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.saveRecording();
    this.ready = false;
    this.answering = false;
    this.finishing = false;
    this.answerReady = false;
    window.clearTimeout(this.timeout);
    window.clearTimeout(this.answerTimeout);
    this.interrupt();
    this.stream?.getTracks().forEach((track) => track.stop());
    if (this.worklet) this.worklet.port.onmessage = null;
    this.worklet?.disconnect();
    this.source?.disconnect();
    void this.capture?.close().catch(() => {});
    void this.playback?.close().catch(() => {});
    this.socket?.close();
  }
}
