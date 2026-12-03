import styles from "./Media.module.css";
import { Button } from "../../design-system";
import { useCallback, useEffect, useRef, useState } from "react";
import { Square, Volume2 } from "lucide-react";
import { speakingApi } from "../../services/speakingService";
import type { Credential, ExaminerVoice, Question } from "../../services/speakingService";
import { ExaminerAvatar } from "./ExaminerAvatar";
import { playUnlockedExaminerAudio, prepareExaminerAudio } from "./examinerAudio";

type Props = {
  question: Question;
  disabled: boolean;
  autoPlay?: boolean;
  credential?: Credential;
  voice?: ExaminerVoice;
  onSpeaking: (speaking: boolean) => void;
  onReadComplete?: () => void;
  listening?: boolean;
  processing?: boolean;
  paused?: boolean;
  captions?: boolean;
  avatarSize?: number;
};

export function ExaminerQuestion({
  question,
  disabled,
  autoPlay = true,
  credential,
  voice,
  onSpeaking,
  onReadComplete,
  listening = false,
  processing = false,
  paused = false,
  captions = true,
  avatarSize = 190,
}: Props) {
  const [speaking, setSpeaking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [nativeFailed, setNativeFailed] = useState(false);
  const [message, setMessage] = useState("");
  const active = useRef<SpeechSynthesisUtterance | null>(null);
  const readComplete = useRef(onReadComplete);
  readComplete.current = onReadComplete;
  const timer = useRef<number | undefined>();
  const player = useRef<HTMLAudioElement>(null);
  const voiceUrl = useRef("");
  const voiceBlob = useRef<Blob | null>(null);
  const stopUnlocked = useRef<(() => void) | null>(null);
  const fallback = useRef<(() => void) | null>(null);
  const download = useRef<AbortController | null>(null);
  const autoPlayed = useRef(false);
  const canSpeak = useRef(false);
  canSpeak.current = !disabled && !paused && !listening && !processing;
  const available =
    typeof window.speechSynthesis?.speak === "function" && typeof SpeechSynthesisUtterance === "function";
  const browserVoiceId = voice?.source === "browser" ? voice.id : undefined;
  const windowsVoiceId = voice?.source === "windows" ? voice.id : undefined;
  const preferBrowserVoice = available && !windowsVoiceId;
  const script = (
    question.cues.length
      ? `${question.prompt} You should say. ${question.cues.map((cue) => cue.replace(/[.?]+$/, "") + ".").join(" ")}`
      : question.prompt
  ).replace(/\bAIELTS\b/g, "A-IELTS");

  const stop = useCallback(() => {
    window.clearTimeout(timer.current);
    if (active.current) {
      active.current.onend = null;
      active.current.onerror = null;
      active.current = null;
      window.speechSynthesis.cancel();
    }
    download.current?.abort();
    download.current = null;
    stopUnlocked.current?.();
    stopUnlocked.current = null;
    if (player.current && !player.current.paused) player.current.pause();
    setLoading(false);
    setSpeaking(false);
    onSpeaking(false);
  }, [onSpeaking]);

  const playNative = useCallback(() => {
    if (!canSpeak.current || !available || active.current) return;
    const utterance = new SpeechSynthesisUtterance(script);
    const synth = window.speechSynthesis;
    const voices = synth.getVoices?.() ?? [];
    const selected = browserVoiceId
      ? voices.find((item) => item.voiceURI === browserVoiceId)
      : (voices.find((item) => /^en[-_]GB$/i.test(item.lang)) ??
        voices.find((item) => /^en(?:[-_]|$)/i.test(item.lang)));
    if (browserVoiceId && !selected) {
      setNativeFailed(true);
      fallback.current?.();
      return;
    }
    if (selected) utterance.voice = selected;
    utterance.lang = selected?.lang ?? "en-GB";
    utterance.volume = 1;
    const finish = (error: boolean, cancel = false) => {
      if (active.current !== utterance) return;
      window.clearTimeout(timer.current);
      active.current = null;
      if (cancel) synth.cancel();
      setSpeaking(false);
      setNativeFailed(error);
      onSpeaking(false);
      if (error && canSpeak.current) fallback.current?.();
      if (!error) readComplete.current?.();
    };
    utterance.onstart = () => {
      if (active.current !== utterance) return;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => finish(true, true), 60_000);
    };
    utterance.onend = () => finish(false);
    utterance.onerror = () => finish(true);
    active.current = utterance;
    setNativeFailed(false);
    setMessage("");
    setSpeaking(true);
    onSpeaking(true);
    timer.current = window.setTimeout(() => finish(true, true), 2_500);
    try {
      if (synth.paused) synth.resume();
      synth.speak(utterance);
    } catch {
      finish(true);
    }
  }, [available, browserVoiceId, onSpeaking, script]);

  const playAudio = useCallback(async () => {
    const audio = player.current;
    if (!canSpeak.current || !audio || download.current) return;
    setMessage("");
    const controller = new AbortController();
    download.current = controller;
    onSpeaking(true);
    try {
      if (!voiceUrl.current) {
        setLoading(true);
        const wav = await speakingApi.questionAudio(question.id, controller.signal, credential, windowsVoiceId);
        if (controller.signal.aborted) return;
        if (!canSpeak.current) {
          onSpeaking(false);
          return;
        }
        voiceUrl.current = URL.createObjectURL(wav);
        voiceBlob.current = wav;
        audio.src = voiceUrl.current;
      }
      setLoading(false);
      audio.currentTime = 0;
      try {
        await audio.play();
      } catch (cause) {
        if (!(cause instanceof DOMException) || cause.name !== "NotAllowedError" || !voiceBlob.current) throw cause;
        const release = await playUnlockedExaminerAudio(voiceBlob.current, () => {
          stopUnlocked.current = null;
          setSpeaking(false);
          onSpeaking(false);
          readComplete.current?.();
        });
        if (!release) throw cause;
        if (controller.signal.aborted || !canSpeak.current) {
          release();
          return;
        }
        stopUnlocked.current = release;
      }
      if (!controller.signal.aborted && canSpeak.current) setSpeaking(true);
    } catch (cause) {
      if (controller.signal.aborted) return;
      setSpeaking(false);
      setMessage(
        cause instanceof DOMException && cause.name === "NotAllowedError"
          ? "Giọng đọc đã sẵn sàng. Bấm Nghe câu hỏi để phát."
          : cause instanceof Error
            ? cause.message
            : "Không phát được giọng examiner.",
      );
      onSpeaking(false);
    } finally {
      if (download.current === controller) {
        download.current = null;
        setLoading(false);
      }
    }
  }, [credential, onSpeaking, question.id, windowsVoiceId]);
  fallback.current = () => {
    void playAudio();
  };

  useEffect(() => {
    if (paused || listening || processing) stop();
  }, [paused, listening, processing, stop]);

  useEffect(() => {
    const audio = player.current;
    return () => {
      stop();
      if (audio && !audio.paused) audio.pause();
      autoPlayed.current = false;
      if (voiceUrl.current) URL.revokeObjectURL(voiceUrl.current);
      voiceUrl.current = "";
      voiceBlob.current = null;
    };
  }, [stop]);

  useEffect(() => {
    if (disabled || paused || listening || processing || !autoPlay || autoPlayed.current) return;
    autoPlayed.current = true;
    if (preferBrowserVoice) playNative();
    else void playAudio();
  }, [autoPlay, disabled, paused, listening, processing, playAudio, playNative, preferBrowserVoice]);

  return (
    <div className={styles.examiner}>
      <ExaminerAvatar
        size={avatarSize}
        activity={
          paused
            ? "paused"
            : listening
              ? "listening"
              : loading || processing
                ? "thinking"
                : speaking
                  ? "speaking"
                  : "idle"
        }
      />
      <div className={styles.examinerContent}>
        <div className={styles.examinerHeading}>
          <p className={styles.pageEyebrow}>IELTS EXAMINER</p>
          <div className={styles.actions}>
            {speaking || loading ? (
              <Button type="button" onClick={stop}>
                <Square size={16} aria-hidden="true" /> Dừng đọc câu hỏi
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    prepareExaminerAudio();
                    if (preferBrowserVoice && !nativeFailed && !voiceUrl.current) playNative();
                    else void playAudio();
                  }}
                >
                  <Volume2 size={17} aria-hidden="true" /> Nghe câu hỏi
                </Button>
              </>
            )}
          </div>
        </div>
        {captions && <h2 lang="en">{question.prompt}</h2>}
        {captions && question.cues.length > 0 && (
          <ul lang="en">
            {question.cues.map((cue) => (
              <li key={cue}>{cue}</li>
            ))}
          </ul>
        )}
        {!captions && (
          <p className={styles.captionHidden}>Phụ đề đang tắt. Nghe examiner và trả lời bằng lời của bạn.</p>
        )}
        <audio
          ref={player}
          hidden
          preload="none"
          onEnded={() => {
            setSpeaking(false);
            onSpeaking(false);
            readComplete.current?.();
          }}
          onError={() => {
            if (!voiceUrl.current) return;
            URL.revokeObjectURL(voiceUrl.current);
            voiceUrl.current = "";
            voiceBlob.current = null;
            setSpeaking(false);
            setMessage("Không phát được tệp WAV. Bấm Nghe câu hỏi để thử lại.");
            onSpeaking(false);
          }}
        />
        {loading && <p role="status">Đang tải giọng examiner…</p>}
        {speaking && <p role="status">Examiner đang đọc câu hỏi…</p>}
        {message && <p role="status">{message}</p>}
      </div>
    </div>
  );
}
