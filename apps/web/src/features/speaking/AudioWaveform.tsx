import styles from "./Media.module.css";
import { useEffect, useState } from "react";

async function waveform(audio: Blob) {
  const bytes = new DataView(await audio.arrayBuffer());
  // toCandidateWav always produces a 44-byte header and 16-bit mono PCM.
  const samples = Math.floor((bytes.byteLength - 44) / 2);
  if (samples < 1) return "";
  const columns = Math.min(samples, 96);
  return Array.from({ length: columns }, (_, column) => {
    const start = Math.floor((samples * column) / columns);
    const end = Math.floor((samples * (column + 1)) / columns);
    let min = 0;
    let max = 0;
    for (let index = start; index < end; index++) {
      const value = bytes.getInt16(44 + index * 2, true) / 32768;
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
    const x = ((column + 0.5) * 300) / columns;
    return `M${x} ${25 - max * 24} V${25 - min * 24}`;
  }).join(" ");
}

export function AudioWaveform({ audio, progress = 0 }: { audio: Blob; progress?: number }) {
  const [path, setPath] = useState("");
  useEffect(() => {
    let active = true;
    setPath("");
    void waveform(audio)
      .then((next) => {
        if (active) setPath(next);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [audio]);
  return (
    <svg className={styles.waveform} viewBox="0 0 300 50" preserveAspectRatio="none" aria-hidden="true">
      <path className={styles.waveformAxis} d="M0 25 H300" />
      <path className={styles.waveformUnplayed} d={path} vectorEffect="non-scaling-stroke" />
      <path
        className={styles.waveformPlayed}
        d={path}
        vectorEffect="non-scaling-stroke"
        style={{ clipPath: `inset(0 ${100 - Math.max(0, Math.min(100, progress))}% 0 0)` }}
      />
    </svg>
  );
}
