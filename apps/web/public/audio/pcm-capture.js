// Mono PCM16 at 16 kHz, batched into 100 ms messages for Gemini Live.
class PcmCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.chunk = new Int16Array(1600);
    this.offset = 0;
    this.phase = 0;
    this.sum = 0;
    this.count = 0;
    this.capturing = false;
    this.port.onmessage = ({ data }) => {
      if (data === "finish") {
        if (this.offset) {
          const tail = this.chunk.slice(0, this.offset).buffer;
          this.port.postMessage(tail, [tail]);
        }
        this.port.postMessage(null);
      }
      this.capturing = data === "capture";
      this.offset = 0;
      this.phase = 0;
      this.sum = 0;
      this.count = 0;
    };
  }
  process(inputs) {
    const input = inputs[0]?.[0];
    if (!this.capturing || !input) return true;
    for (const sample of input) {
      this.sum += sample;
      this.count++;
      this.phase += 16000;
      if (this.phase < sampleRate) continue;
      const value = Math.max(-1, Math.min(1, this.sum / this.count));
      this.chunk[this.offset++] = Math.round(value * (value < 0 ? 32768 : 32767));
      this.phase -= sampleRate;
      this.sum = 0;
      this.count = 0;
      if (this.offset === this.chunk.length) {
        this.port.postMessage(this.chunk.buffer, [this.chunk.buffer]);
        this.chunk = new Int16Array(1600);
        this.offset = 0;
      }
    }
    return true;
  }
}
registerProcessor("pcm-capture", PcmCapture);
