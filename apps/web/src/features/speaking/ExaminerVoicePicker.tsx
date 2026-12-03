import { useEffect, useState } from "react";
import { Field, Select } from "../../design-system";
import { speakingApi, type ExaminerVoice } from "../../services/speakingService";
import { voiceLabel } from "./voices";

const PREFERENCE_KEY = "aielts.speaking.voice.v1";
const keyFor = (voice: ExaminerVoice) => `${voice.source}:${voice.id}`;

export function useExaminerVoice() {
  const [preferred, setPreferred] = useState(() => {
    try {
      return localStorage.getItem(PREFERENCE_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [browserVoices, setBrowserVoices] = useState<ExaminerVoice[]>([]);
  const [serverVoices, setServerVoices] = useState<ExaminerVoice[]>([]);
  useEffect(() => {
    let current = true;
    const synth = window.speechSynthesis;
    const refresh = () => {
      const voices = (synth?.getVoices() ?? [])
        .filter((voice) => /^en(?:[-_]|$)/i.test(voice.lang))
        .sort((left, right) => Number(Boolean(right.localService)) - Number(Boolean(left.localService)));
      setBrowserVoices(voices.map(({ voiceURI, name, lang }) => ({ id: voiceURI, name, lang, source: "browser" })));
    };
    refresh();
    synth?.addEventListener("voiceschanged", refresh);
    speakingApi.voices().then(
      (voices) => {
        if (current) setServerVoices(voices.map((voice) => ({ ...voice, source: "windows" })));
      },
      () => {
        if (current) setServerVoices([]);
      },
    );
    return () => {
      current = false;
      synth?.removeEventListener("voiceschanged", refresh);
    };
  }, []);
  const voice = [...browserVoices, ...serverVoices].find((item) => keyFor(item) === preferred);
  function select(key: string) {
    setPreferred(key);
    try {
      localStorage.setItem(PREFERENCE_KEY, key);
    } catch {
      /* Use the preference for this visit. */
    }
  }
  return { voice, browserVoices, serverVoices, select };
}

export function ExaminerVoicePicker({
  selection,
  disabled,
  label = "Giọng giám khảo",
}: {
  selection: ReturnType<typeof useExaminerVoice>;
  disabled?: boolean;
  label?: string;
}) {
  const { voice, browserVoices, serverVoices, select } = selection;
  return (
    <Field label={label}>
      <Select disabled={disabled} value={voice ? keyFor(voice) : ""} onChange={(event) => select(event.target.value)}>
        <option value="">Tự động</option>
        {[
          { label: "Trình duyệt", voices: browserVoices },
          { label: "Máy chủ", voices: serverVoices },
        ]
          .filter((group) => group.voices.length > 0)
          .map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.voices.map((item) => (
                <option key={keyFor(item)} value={keyFor(item)}>
                  {voiceLabel(item)}
                </option>
              ))}
            </optgroup>
          ))}
      </Select>
    </Field>
  );
}
