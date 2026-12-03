export function recommendedWritingSeconds(taskType: "task1" | "task2"): number {
  return taskType === "task1" ? 20 * 60 : 40 * 60;
}

export function formatElapsed(elapsedSeconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(elapsedSeconds));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function isOvertime(elapsedSeconds: number, allowedSeconds: number): boolean {
  return elapsedSeconds > allowedSeconds;
}
