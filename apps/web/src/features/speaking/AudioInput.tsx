import styles from "./Media.module.css";
import { Button } from "../../design-system";
import { useEffect, useRef, useState } from "react";
import { Mic, Square, Timer } from "lucide-react";
import { AudioPlayer } from "./AudioPlayer";
import { toCandidateWav } from "./wav";
import { countdownTime } from "./partTwoTiming";

const MICROPHONE_ERRORS: Record<string, string> = {
  NotAllowedError: "Quyền micro đã bị từ chối. Hãy cho phép micro trong cài đặt trình duyệt rồi thử lại.",
  NotFoundError: "Không tìm thấy micro. Hãy kết nối thiết bị rồi thử lại.",
  NotReadableError: "Không đọc được micro. Hãy kiểm tra thiết bị hoặc ứng dụng đang sử dụng micro.",
};

type Props = {
  audio: Blob | null;
  disabled: boolean;
  maxSeconds: number;
  onChange: (audio: Blob | null) => void;
  onBusy: (busy: boolean) => void;
  onRecordingChange?: (recording: boolean) => void;
  paused?: boolean;
  autoStart?: boolean;
  onTimeLimit?: (audio: Blob) => void;
};

export function AudioInput({
  audio,
  disabled,
  maxSeconds,
  onChange,
  onBusy,
  onRecordingChange,
  paused = false,
  autoStart = false,
  onTimeLimit,
}: Props) {
  const [stage, setStage] = useState<"idle" | "recording" | "working">("idle");
  const [error, setError] = useState("");
  const [recordedAt, setRecordedAt] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const pastDeadline = useRef(false);
  const autoAttempted = useRef(false);
  const mounted = useRef(true);
  const canRecord = useRef(!disabled && !paused);
  canRecord.current = !disabled && !paused;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (recorder.current?.state === "recording") recorder.current.stop();
      recorder.current?.stream.getTracks().forEach((track) => track.stop());
    };
  }, []);
  useEffect(() => {
    onRecordingChange?.(stage === "recording");
  }, [stage, onRecordingChange]);
  useEffect(() => {
    if (paused && recorder.current?.state === "recording") recorder.current.stop();
  }, [paused]);
  useEffect(() => {
    if (recordedAt === null) return;
    const tick = window.setInterval(() => setSeconds(Math.floor((performance.now() - recordedAt) / 1000)), 250);
    const timeout = window.setTimeout(
      () => {
        if (recorder.current?.state === "recording") {
          pastDeadline.current = true;
          recorder.current.stop();
        }
      },
      Math.max(0, maxSeconds * 1000 - (performance.now() - recordedAt)),
    );
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(timeout);
    };
  }, [recordedAt, maxSeconds]);

  async function convert(source: Blob, microphone = false, timedOut = false) {
    setStage("working");
    onBusy(true);
    setError("");
    try {
      const wav = await toCandidateWav(source, maxSeconds, microphone);
      if (mounted.current) {
        onChange(wav);
        if (timedOut) onTimeLimit?.(wav);
      }
    } catch (cause) {
      if (mounted.current) setError(cause instanceof Error ? cause.message : "Không đọc được audio.");
    } finally {
      if (mounted.current) {
        setStage("idle");
        onBusy(false);
      }
    }
  }

  async function record() {
    let stream: MediaStream | undefined;
    setError("");
    setStage("working");
    onBusy(true);
    pastDeadline.current = false;
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
        throw new Error("Cần trình duyệt hỗ trợ micro trên localhost hoặc HTTPS.");
      }
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current || !canRecord.current) {
        stream.getTracks().forEach((track) => track.stop());
        if (mounted.current) {
          setStage("idle");
          onBusy(false);
        }
        return;
      }
      const active = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      let failed = false;
      recorder.current = active;
      active.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      active.onstop = () => {
        active.stream.getTracks().forEach((track) => track.stop());
        if (mounted.current && recorder.current === active) {
          setRecordedAt(null);
          if (failed) {
            setStage("idle");
            onBusy(false);
          } else {
            void convert(new Blob(chunks, { type: active.mimeType }), true, pastDeadline.current);
          }
        }
      };
      active.onerror = () => {
        failed = true;
        if (mounted.current && recorder.current === active)
          setError("Thiết bị ghi âm gặp lỗi. Hãy kiểm tra micro rồi thử lại.");
        if (active.state !== "inactive") active.stop();
        active.stream.getTracks().forEach((track) => track.stop());
        if (mounted.current && recorder.current === active) {
          setRecordedAt(null);
          setStage("idle");
          onBusy(false);
        }
      };
      active.start(1000);
      setSeconds(0);
      setRecordedAt(performance.now());
      setStage("recording");
    } catch (cause) {
      stream?.getTracks().forEach((track) => track.stop());
      if (mounted.current) {
        setStage("idle");
        setError(
          cause instanceof DOMException
            ? (MICROPHONE_ERRORS[cause.name] ?? "Không mở được micro. Hãy kiểm tra thiết bị rồi thử lại.")
            : cause instanceof Error
              ? cause.message
              : "Không mở được micro.",
        );
        onBusy(false);
      }
    }
  }

  useEffect(() => {
    if (!autoStart || disabled || stage !== "idle" || audio || autoAttempted.current) return;
    autoAttempted.current = true;
    void record();
  }, [autoStart, disabled, stage, audio]);

  return (
    <div className={styles.audio}>
      <div className={styles.recording}>
        <div className={styles.actions}>
          {stage === "recording" ? (
            <Button
              type="button"
              variant="danger"
              onClick={() => {
                if (recorder.current?.state === "recording") recorder.current.stop();
              }}
            >
              <Square size={16} aria-hidden="true" /> Dừng ghi âm
            </Button>
          ) : (
            <Button type="button" onClick={() => void record()} disabled={disabled || stage !== "idle"}>
              <Mic size={18} aria-hidden="true" /> {audio ? "Ghi âm lại" : "Ghi âm"}
            </Button>
          )}
        </div>
        {stage === "recording" && (
          <span className={styles.clock} role="timer" aria-label="Thời gian ghi âm">
            <Timer size={17} aria-hidden="true" />
            {countdownTime(autoStart ? Math.max(0, maxSeconds - seconds) : seconds)}
            <small>{autoStart ? "Thời gian trả lời còn lại" : `Tự dừng sau ${maxSeconds} giây`}</small>
          </span>
        )}
      </div>
      {audio && <AudioPlayer audio={audio} disabled={disabled || stage !== "idle"} onDelete={() => onChange(null)} />}
      {stage !== "idle" && <p role="status">{stage === "recording" ? "Đang ghi âm…" : "Đang chuẩn bị audio…"}</p>}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
