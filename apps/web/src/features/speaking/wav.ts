const SAMPLE_RATE = 16000;
export const TURN_AUDIO_SECONDS = 180;

export async function toCandidateWav(source: Blob, _goalSeconds: number, _microphone = false): Promise<Blob> {
  const maxSourceMiB = 256;
  if (!source.size || source.size > maxSourceMiB * 1024 * 1024) {
    throw new Error(`Tệp ghi âm phải khác rỗng và tối đa ${maxSourceMiB} MiB trước khi chuyển đổi.`);
  }
  const decoder = new AudioContext({ sampleRate: SAMPLE_RATE });
  let decoded: AudioBuffer;
  try {
    decoded = await decoder.decodeAudioData(await source.arrayBuffer());
  } catch {
    throw new Error("Trình duyệt không đọc được tệp audio. Hãy thử tệp WAV hoặc ghi âm lại.");
  } finally {
    await decoder.close();
  }
  if (decoded.duration < 1) {
    throw new Error("Tệp audio cần dài ít nhất 1 giây.");
  }
  const frames = Math.round(decoded.duration * SAMPLE_RATE);
  if (44 + frames * 2 > maxSourceMiB * 1024 * 1024) {
    throw new Error("Bản WAV vượt dung lượng tải lên 256 MiB. Hãy chia bản ghi thành các tệp nhỏ hơn.");
  }
  const renderer = new OfflineAudioContext(1, frames, SAMPLE_RATE);
  const player = renderer.createBufferSource();
  player.buffer = decoded;
  player.connect(renderer.destination);
  player.start();
  const samples = (await renderer.startRendering()).getChannelData(0);
  const bytes = new ArrayBuffer(samples.length * 2);
  const view = new DataView(bytes);
  for (let index = 0; index < samples.length; index++) {
    const sample = Math.max(-1, Math.min(1, samples[index]));
    view.setInt16(index * 2, sample * (sample < 0 ? 32768 : 32767), true);
  }
  return pcmToWav([bytes]);
}

export function pcmToWav(chunks: ArrayBuffer[]): Blob {
  const size = chunks.reduce((total, chunk) => total + chunk.byteLength, 0);
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const label = (offset: number, name: string) => {
    for (let index = 0; index < name.length; index++) view.setUint8(offset + index, name.charCodeAt(index));
  };
  label(0, "RIFF");
  view.setUint32(4, size + 36, true);
  label(8, "WAVE");
  label(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  label(36, "data");
  view.setUint32(40, size, true);
  return new Blob([header, ...chunks], { type: "audio/wav" });
}
