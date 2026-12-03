let context: AudioContext | undefined;

// Called synchronously by the start/replay button, before fetching a question or voice.
// The resumed context also supports browsers that reject a delayed HTMLAudio.play().
export function prepareExaminerAudio() {
  if (typeof window.AudioContext !== "function") return;
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume().catch(() => {});
  } catch {
    /* HTMLAudio remains available if Web Audio is unavailable. */
  }
}

export async function playUnlockedExaminerAudio(blob: Blob, ended: () => void): Promise<(() => void) | null> {
  if (!context || context.state !== "running") return null;
  const buffer = await context.decodeAudioData(await blob.arrayBuffer());
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.onended = ended;
  source.start();
  return () => {
    source.onended = null;
    source.stop();
    source.disconnect();
  };
}
