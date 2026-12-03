export function getWordTier(taskType: "task1" | "task2", count: number): "under" | "sweet" | "neutral" | "over" {
  const [min, sweet, neutral] = taskType === "task1" ? [150, 190, 220] : [250, 300, 350];
  return count < min ? "under" : count <= sweet ? "sweet" : count <= neutral ? "neutral" : "over";
}
