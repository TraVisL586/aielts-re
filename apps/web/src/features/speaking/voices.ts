import type { VoiceOption } from "../../services/speakingService";

export function voiceLabel(voice: VoiceOption): string {
  const name = voice.name
    .replace(/^(?:Microsoft|Google|Apple)\s+/i, "")
    .replace(/\s+(?:Online|Desktop)\b.*$/i, "")
    .replace(/\s*\([^)]*\)/g, "")
    .replace(/\s+-\s+English\b.*$/i, "")
    .trim();
  return `${name || voice.name} ${voice.lang.replace(/_/g, "-")}`;
}
