import type { MascotState } from "../../brand";

export type VocabularyPhase =
  | "welcome"
  | "ready"
  | "searching"
  | "thinking"
  | "saved"
  | "correct"
  | "encourage"
  | "error"
  | "complete"
  | "hint"
  | "listening";

export const VOCABULARY_MASCOT_MAP: Record<VocabularyPhase, MascotState> = {
  welcome: "idle",
  ready: "static",
  searching: "searching",
  thinking: "thinking",
  saved: "celebrate",
  correct: "celebrate",
  encourage: "encourage",
  error: "error",
  complete: "celebrate",
  hint: "idle",
  listening: "speaking",
};
