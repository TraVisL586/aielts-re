import { useEffect, useRef, useState } from "react";
import { vocabApi, type DictionaryLookup } from "../../services/vocabularyService";

export function useVocabularyAudio(scope: string, accent: string, onNotice: (text: string) => void) {
  const [status, setStatus] = useState<"idle" | "loading" | "playing" | "unavailable">("idle");
  const generation = useRef(0);
  const recording = useRef<HTMLAudioElement | null>(null);
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);

  function stop() {
    generation.current += 1;
    if (recording.current) {
      recording.current.onended = null;
      recording.current.onerror = null;
      recording.current.pause();
      recording.current = null;
    }
    if (utterance.current) {
      utterance.current.onstart = null;
      utterance.current.onend = null;
      utterance.current.onerror = null;
      if ("speechSynthesis" in window) speechSynthesis.cancel();
      utterance.current = null;
    }
  }

  useEffect(() => {
    stop();
    setStatus("idle");
    return stop;
  }, [scope, accent]);

  async function speak(word: string) {
    stop();
    const current = generation.current;
    setStatus("loading");
    const found = await vocabApi<DictionaryLookup>("/dictionary?q=" + encodeURIComponent(word), undefined, {
      silentUnauthorized: true,
    }).catch(() => null);
    if (current !== generation.current) return;
    let usedFallback = false;

    function fallback() {
      if (current !== generation.current || usedFallback) return;
      usedFallback = true;
      const voices =
        "speechSynthesis" in window
          ? speechSynthesis.getVoices().filter((v) => v.localService && v.lang.startsWith("en"))
          : [];
      const voice = voices.find((v) => v.lang === accent) || voices[0];
      if (!voice) {
        setStatus("unavailable");
        onNotice("Chưa phát được âm thanh. Hãy thử lại hoặc đổi dạng bài; lỗi âm thanh không làm bạn bị tính sai.");
        return;
      }
      const speech = new SpeechSynthesisUtterance(word);
      utterance.current = speech;
      speech.voice = voice;
      speech.lang = voice.lang;
      speech.rate = 0.8;
      speech.onstart = () => {
        if (current === generation.current) setStatus("playing");
      };
      speech.onend = () => {
        if (current === generation.current) setStatus("idle");
      };
      speech.onerror = () => {
        if (current === generation.current) {
          setStatus("unavailable");
          onNotice("Giọng đọc chưa hoạt động. Bạn có thể đổi dạng bài, không tính sai.");
        }
      };
      speechSynthesis.speak(speech);
    }

    const url = accent === "en-GB" ? found?.audio_uk || found?.audio_us : found?.audio_us || found?.audio_uk;
    if (!url) {
      fallback();
      return;
    }
    const audio = new Audio(url);
    recording.current = audio;
    audio.onended = () => {
      if (current === generation.current) setStatus("idle");
    };
    audio.onerror = fallback;
    try {
      await audio.play();
      if (current === generation.current && !usedFallback) setStatus("playing");
    } catch {
      fallback();
    }
  }

  return { status, speak };
}
