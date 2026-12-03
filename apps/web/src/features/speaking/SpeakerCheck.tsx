import styles from "./Media.module.css";
import { Button } from "../../design-system";
import { useCallback, useEffect, useRef, useState } from "react";
import { Square, Volume2 } from "lucide-react";
import { speakingApi, type ExaminerVoice } from "../../services/speakingService";
import { playUnlockedExaminerAudio, prepareExaminerAudio } from "./examinerAudio";
import { voiceLabel } from "./voices";

const SPEAKER_SAMPLE = `${import.meta.env.BASE_URL}assets/branding/aielts-speaker-test.mp3`;
const VOICE_SAMPLE_SCRIPT = "Hello, A-IELTS.";
const BROWSER_START_TIMEOUT_MS = 3000;
const BROWSER_SPEECH_DELAY_MS = 60;

type PlaybackTarget =
  | { kind: "auto" }
  | { kind: "browser"; voice: ExaminerVoice }
  | { kind: "windows"; voice: ExaminerVoice }
  | { kind: "fallback"; failedVoice: ExaminerVoice };

export function SpeakerCheck({
  disabled = false,
  voice,
  onStatusChange,
}: {
  disabled?: boolean;
  voice?: ExaminerVoice;
  onStatusChange?: (message: string) => void;
}) {
  const [playing, setPlaying] = useState(false);
  const [message, setMessage] = useState("");
  const player = useRef<HTMLAudioElement>(null);
  const timeout = useRef<number>();
  const startTimeout = useRef<number>();
  const speakDelay = useRef<number>();
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const playbackTarget = useRef<PlaybackTarget | null>(null);
  const fetchController = useRef<AbortController | null>(null);
  const objectUrl = useRef("");
  const stopUnlocked = useRef<(() => void) | null>(null);
  const statusCallback = useRef(onStatusChange);
  statusCallback.current = onStatusChange;

  const updateMessage = useCallback((next: string) => {
    setMessage(next);
    statusCallback.current?.(next);
  }, []);

  const cleanupPlayback = useCallback(() => {
    window.clearTimeout(timeout.current);
    window.clearTimeout(startTimeout.current);
    window.clearTimeout(speakDelay.current);
    fetchController.current?.abort();
    fetchController.current = null;
    if (utteranceRef.current) {
      utteranceRef.current.onstart = null;
      utteranceRef.current.onend = null;
      utteranceRef.current.onerror = null;
      utteranceRef.current = null;
      window.speechSynthesis?.cancel?.();
    }
    playbackTarget.current = null;
    stopUnlocked.current?.();
    stopUnlocked.current = null;
    const audio = player.current;
    if (audio && !audio.paused) audio.pause();
    if (objectUrl.current) {
      URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = "";
    }
    setPlaying(false);
  }, []);

  useEffect(() => {
    cleanupPlayback();
    updateMessage("");
  }, [voice?.source, voice?.id, cleanupPlayback, updateMessage]);

  useEffect(() => cleanupPlayback, [cleanupPlayback]);

  const finish = useCallback(
    (success: boolean, explicitTarget?: PlaybackTarget) => {
      const target = explicitTarget ?? playbackTarget.current ?? undefined;
      cleanupPlayback();
      if (!success) {
        updateMessage("Chưa phát được âm thử. Hãy kiểm tra loa hoặc tai nghe và quyền phát âm thanh của trang.");
        return;
      }
      if (target?.kind === "fallback") {
        updateMessage(
          `Giọng ${voiceLabel(target.failedVoice)} không phản hồi; đã phát mẫu thử “Hello AIELTS” thay thế để kiểm tra loa.`,
        );
        return;
      }
      if (target?.kind === "browser" || target?.kind === "windows") {
        updateMessage(
          `Đã phát mẫu thử “Hello AIELTS” bằng giọng ${voiceLabel(target.voice)}. Nếu bạn chưa nghe thấy, hãy kiểm tra âm lượng và thiết bị phát.`,
        );
        return;
      }
      updateMessage("Đã phát “Hello AIELTS”. Nếu bạn chưa nghe thấy, hãy kiểm tra âm lượng và thiết bị phát.");
    },
    [cleanupPlayback, updateMessage],
  );

  async function playBlob(audio: HTMLAudioElement, blob: Blob, target: PlaybackTarget) {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = URL.createObjectURL(blob);
    playbackTarget.current = target;
    audio.src = objectUrl.current;
    audio.currentTime = 0;
    try {
      await audio.play();
    } catch (cause) {
      if (!(cause instanceof DOMException) || cause.name !== "NotAllowedError") throw cause;
      const release = await playUnlockedExaminerAudio(blob, () => finish(true, target));
      if (!release) throw cause;
      stopUnlocked.current = release;
    }
  }

  async function playFallbackStatic(audio: HTMLAudioElement) {
    if (objectUrl.current) {
      URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = "";
    }
    audio.src = SPEAKER_SAMPLE;
    audio.currentTime = 0;
    await audio.play();
  }

  async function fallbackToStandardSample(audio: HTMLAudioElement, failedVoice: ExaminerVoice) {
    window.clearTimeout(startTimeout.current);
    window.clearTimeout(speakDelay.current);
    if (utteranceRef.current) {
      utteranceRef.current.onstart = null;
      utteranceRef.current.onend = null;
      utteranceRef.current.onerror = null;
      utteranceRef.current = null;
      window.speechSynthesis?.cancel?.();
    }
    const target: PlaybackTarget = { kind: "fallback", failedVoice };
    playbackTarget.current = target;
    try {
      await playFallbackStatic(audio);
    } catch {
      if (player.current === audio) finish(false, target);
    }
  }

  async function test() {
    if (playing) {
      cleanupPlayback();
      updateMessage("");
      return;
    }
    const audio = player.current;
    if (!audio) return;
    prepareExaminerAudio();
    setPlaying(true);
    updateMessage("");
    timeout.current = window.setTimeout(() => finish(false), 12000);

    // 1. Giọng trình duyệt (Web Speech API): cùng lời "Hello, A-IELTS.", tự lùi sang âm chuẩn nếu giọng trình duyệt lỗi
    if (voice?.source === "browser") {
      const synth = window.speechSynthesis;
      if (typeof synth?.speak === "function" && typeof SpeechSynthesisUtterance === "function") {
        const selected = (synth.getVoices?.() ?? []).find((item) => item.voiceURI === voice.id);
        if (selected) {
          const utterance = new SpeechSynthesisUtterance(VOICE_SAMPLE_SCRIPT);
          const browserTarget: PlaybackTarget = { kind: "browser", voice };
          utterance.voice = selected;
          utterance.lang = selected.lang || voice.lang || "en-US";
          utterance.volume = 1;
          let settled = false;
          const failToFallback = () => {
            if (settled || utteranceRef.current !== utterance) return;
            settled = true;
            void fallbackToStandardSample(audio, voice);
          };
          utterance.onstart = () => {
            if (utteranceRef.current !== utterance) return;
            window.clearTimeout(startTimeout.current);
          };
          utterance.onend = () => {
            if (settled || utteranceRef.current !== utterance) return;
            settled = true;
            utterance.onstart = null;
            utterance.onend = null;
            utterance.onerror = null;
            utteranceRef.current = null;
            finish(true, browserTarget);
          };
          utterance.onerror = () => failToFallback();
          utteranceRef.current = utterance;
          playbackTarget.current = browserTarget;
          startTimeout.current = window.setTimeout(failToFallback, BROWSER_START_TIMEOUT_MS);
          const startSpeak = () => {
            if (settled || utteranceRef.current !== utterance) return;
            try {
              if (synth.paused) synth.resume();
              synth.speak(utterance);
            } catch {
              failToFallback();
            }
          };
          try {
            if (synth.speaking || synth.pending) {
              synth.cancel();
              speakDelay.current = window.setTimeout(startSpeak, BROWSER_SPEECH_DELAY_MS);
            } else {
              startSpeak();
            }
            return;
          } catch {
            settled = true;
            utteranceRef.current = null;
          }
        }
      }
      await fallbackToStandardSample(audio, voice);
      return;
    }

    // 2. Giọng máy chủ Windows (gọi đúng giọng qua /api/v1/speaking/voice-sample)
    if (voice?.source === "windows") {
      const windowsTarget: PlaybackTarget = { kind: "windows", voice };
      const controller = new AbortController();
      fetchController.current = controller;
      try {
        const wav = await speakingApi.voiceSample(voice.id, controller.signal);
        if (controller.signal.aborted) return;
        await playBlob(audio, wav, windowsTarget);
        return;
      } catch {
        if (!controller.signal.aborted) await fallbackToStandardSample(audio, voice);
        return;
      }
    }

    // 3. Chế độ Tự động hoặc không chọn giọng riêng: phát tệp âm thử chuẩn
    playbackTarget.current = { kind: "auto" };
    try {
      await playFallbackStatic(audio);
    } catch {
      if (player.current === audio) finish(false, { kind: "auto" });
    }
  }

  const audioElement = (
    <audio
      ref={player}
      src={SPEAKER_SAMPLE}
      preload="none"
      hidden
      onEnded={() => finish(true)}
      onError={() => finish(false)}
    />
  );
  const triggerButton = (
    <Button type="button" variant="secondary" disabled={disabled} onClick={() => void test()}>
      {playing ? (
        <>
          <Square size={15} aria-hidden="true" /> Dừng âm thử
        </>
      ) : (
        <>
          <Volume2 size={17} aria-hidden="true" /> Thử loa / tai nghe
        </>
      )}
    </Button>
  );
  if (onStatusChange) {
    return (
      <>
        {audioElement}
        {triggerButton}
      </>
    );
  }
  return (
    <div className={styles.deviceCheck}>
      {audioElement}
      {triggerButton}
      <p className={styles.dataNote} role="status">
        {message}
      </p>
    </div>
  );
}
