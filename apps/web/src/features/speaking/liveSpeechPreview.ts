import { useEffect, useRef, useState } from "react";

type SpeechRecognitionAlternativeLike = { transcript: string };
type SpeechRecognitionResultLike = {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
};
type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
};
type SpeechRecognitionErrorEventLike = { error?: string };
type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function recognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const host = window as Window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return host.SpeechRecognition ?? host.webkitSpeechRecognition ?? null;
}

/**
 * Provides immediate word-by-word caption preview while the learner is speaking.
 * Gemini Live buffers input_transcription until activity_end when manual VAD is enabled;
 * this hook bridges that visual gap without altering the authoritative transcript.
 */
export function useLiveSpeechPreview(enabled: boolean, turnKey: number | null) {
  const [text, setText] = useState("");
  const finalizedRef = useRef("");
  const unavailableRef = useRef(false);

  useEffect(() => {
    finalizedRef.current = "";
    setText("");
  }, [turnKey]);

  useEffect(() => {
    if (!enabled || turnKey === null || unavailableRef.current) return;
    const Ctor = recognitionConstructor();
    if (!Ctor) return;

    let active = true;
    let restarting: number | undefined;
    let recognition: SpeechRecognitionLike | null = null;

    const startInstance = () => {
      if (!active || unavailableRef.current) return;
      try {
        const instance = new Ctor();
        instance.lang = "en-US";
        instance.continuous = true;
        instance.interimResults = true;
        instance.onresult = (event) => {
          if (!active) return;
          let newlyFinal = "";
          let interim = "";
          for (let index = event.resultIndex; index < event.results.length; index++) {
            const result = event.results[index];
            const chunk = result[0]?.transcript?.trim() ?? "";
            if (!chunk) continue;
            if (result.isFinal) newlyFinal = newlyFinal ? `${newlyFinal} ${chunk}` : chunk;
            else interim = interim ? `${interim} ${chunk}` : chunk;
          }
          if (newlyFinal) {
            finalizedRef.current = finalizedRef.current ? `${finalizedRef.current} ${newlyFinal}` : newlyFinal;
          }
          const combined = [finalizedRef.current, interim].filter(Boolean).join(" ").trim();
          if (combined) setText(combined);
        };
        instance.onerror = (event) => {
          if (
            event.error === "not-allowed" ||
            event.error === "service-not-allowed" ||
            event.error === "audio-capture"
          ) {
            unavailableRef.current = true;
            active = false;
          }
        };
        instance.onend = () => {
          if (!active || unavailableRef.current) return;
          restarting = window.setTimeout(startInstance, 120);
        };
        recognition = instance;
        instance.start();
      } catch {
        // Browser speech preview is optional; Gemini Live audio capture continues unaffected.
      }
    };

    startInstance();

    return () => {
      active = false;
      window.clearTimeout(restarting);
      if (recognition) {
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        try {
          recognition.abort();
        } catch {
          try {
            recognition.stop();
          } catch {
            /* Ignore stop errors on already-stopped recognition instances. */
          }
        }
      }
    };
  }, [enabled, turnKey]);

  return text;
}
