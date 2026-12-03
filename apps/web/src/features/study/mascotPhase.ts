import type { MascotState } from "../../brand";
import type { FocalPhase } from "./studyPresentation";

export const STUDY_MASCOT_MAP: Record<FocalPhase, MascotState> = {
  welcome: "idle",
  ready: "static",
  searching: "searching",
  thinking: "thinking",
  celebrate: "celebrate",
  encourage: "encourage",
  error: "error",
};
