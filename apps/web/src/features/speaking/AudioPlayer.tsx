import styles from "./Media.module.css";
import { Button } from "../../design-system";
import { useEffect, useRef, useState } from "react";
import { Download, Pause, Play, Repeat2, RotateCcw, RotateCw, Trash2 } from "lucide-react";
import { AudioWaveform } from "./AudioWaveform";

export function audioTime(seconds: number) {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function AudioPlayer({
  audio,
  disabled = false,
  onDelete,
}: {
  audio: Blob;
  disabled?: boolean;
  onDelete?: () => void;
}) {
  const player = useRef<HTMLAudioElement>(null);
  const [url, setUrl] = useState("");
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [rate, setRate] = useState(1);
  const [loopAudio, setLoopAudio] = useState<Blob | null>(null);
  const loop = loopAudio === audio;
  const [error, setError] = useState("");

  useEffect(() => {
    const next = URL.createObjectURL(audio);
    setUrl(next);
    setPosition(0);
    setDuration(0);
    setPlaying(false);
    setLoopAudio(null);
    setError("");
    return () => URL.revokeObjectURL(next);
  }, [audio]);

  useEffect(() => {
    if (disabled && player.current && !player.current.paused) player.current.pause();
  }, [disabled]);

  function seek(value: number) {
    if (!player.current || !duration) return;
    const next = Math.max(0, Math.min(duration, value));
    player.current.currentTime = next;
    setPosition(next);
  }

  async function toggle() {
    const element = player.current;
    if (!element) return;
    setError("");
    if (!element.paused) {
      element.pause();
      return;
    }
    try {
      if (element.ended) seek(0);
      element.playbackRate = rate;
      await element.play();
    } catch {
      setError("Chưa phát được bản thu. Hãy thử lại hoặc tải bản thu về.");
    }
  }

  const progress = duration ? (position / duration) * 100 : 0;
  return (
    <div className={styles.player} role="group" aria-label="Trình phát bản ghi">
      <audio
        ref={player}
        src={url || undefined}
        hidden
        preload="metadata"
        aria-label="Nghe lại bản thu"
        loop={loop}
        onLoadedMetadata={(event) => {
          const length = event.currentTarget.duration;
          setDuration(Number.isFinite(length) ? length : 0);
          event.currentTarget.playbackRate = rate;
        }}
        onDurationChange={(event) => {
          if (Number.isFinite(event.currentTarget.duration)) setDuration(event.currentTarget.duration);
        }}
        onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={(event) => {
          setPosition(event.currentTarget.currentTime);
          setPlaying(false);
        }}
        onError={() => setError("Không đọc được bản thu. Hãy ghi âm lại.")}
      />
      <Button
        type="button"
        variant="secondary"
        onClick={() => void toggle()}
        disabled={disabled || !url}
        aria-label={playing ? "Tạm dừng bản thu" : "Phát bản thu"}
      >
        {playing ? <Pause size={20} aria-hidden="true" /> : <Play size={20} aria-hidden="true" />}
      </Button>
      <div className={styles.playerTrack}>
        <div className={styles.playerWave}>
          <AudioWaveform audio={audio} progress={progress} />
          <input
            type="range"
            className={styles.playerSeek}
            aria-label="Tua bản ghi"
            min={0}
            max={duration || 1}
            step={0.01}
            value={position}
            disabled={disabled || !duration}
            aria-valuetext={`${audioTime(position)} trên ${audioTime(duration)}`}
            onChange={(event) => seek(Number(event.target.value))}
          />
          <span className={styles.playerCursor} style={{ left: `${progress}%` }} aria-hidden="true" />
        </div>
        <div className={styles.playerTimes}>
          <span>{audioTime(position)}</span>
          <span>{audioTime(duration)}</span>
        </div>
      </div>
      {onDelete && (
        <Button
          type="button"
          variant="danger"
          aria-label="Xoá bản thu"
          title="Xoá bản thu"
          disabled={disabled}
          onClick={onDelete}
        >
          <Trash2 size={18} aria-hidden="true" />
        </Button>
      )}
      <div className={styles.playerTools}>
        <Button
          type="button"
          variant="secondary"
          aria-label="Lùi 5 giây"
          title="Lùi 5 giây"
          disabled={disabled || !duration}
          onClick={() => seek(position - 5)}
        >
          <RotateCcw size={17} aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="secondary"
          aria-label="Tiến 5 giây"
          title="Tiến 5 giây"
          disabled={disabled || !duration}
          onClick={() => seek(position + 5)}
        >
          <RotateCw size={17} aria-hidden="true" />
        </Button>
        <label className={styles.playerSpeed}>
          <span className={styles.srOnly}>Tốc độ phát bản thu</span>
          <select
            value={rate}
            disabled={disabled}
            onChange={(event) => {
              const next = Number(event.target.value);
              setRate(next);
              if (player.current) player.current.playbackRate = next;
            }}
          >
            {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((value) => (
              <option key={value} value={value}>
                {Number.isInteger(value) ? value.toFixed(1) : value}×
              </option>
            ))}
          </select>
        </label>
        <Button
          type="button"
          variant="secondary"
          aria-label="Lặp bản thu"
          title="Lặp bản thu"
          aria-pressed={loop}
          disabled={disabled}
          onClick={() => setLoopAudio(loop ? null : audio)}
        >
          <Repeat2 size={18} aria-hidden="true" />
        </Button>
        {url && (
          <a
            href={url}
            download="aielts-speaking.wav"
            className={styles.playerDownload}
            aria-label="Tải bản thu"
            title="Tải bản thu"
          >
            <Download size={18} aria-hidden="true" />
          </a>
        )}
      </div>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
