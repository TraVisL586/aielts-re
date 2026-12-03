import { Mascot, useMascotPhase, type MascotState } from "../../brand";

const STATES = {
  idle: "idle",
  listening: "listening",
  speaking: "speaking",
  thinking: "thinking",
  paused: "static",
} satisfies Record<string, MascotState>;

export function ExaminerAvatar({ activity = "idle", size = 120 }: { activity?: keyof typeof STATES; size?: number }) {
  const phase = useMascotPhase(STATES, activity);
  return <Mascot variant="examiner" state={phase} size={size} decorative />;
}
