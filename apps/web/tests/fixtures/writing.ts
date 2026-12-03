import type { WritingAssessment, WritingTaskType, CriterionName } from "../../src/types/writing";

export const essay = "  😀 Students learn practical skills through community service.\n\nEducation benefits society.";
export const prompt = "Discuss community service and education.";

/** Contract fixture only; these scores are not an assessment by a real model. */
export function assessment(text = essay, task: WritingTaskType = "task2"): WritingAssessment {
  const quote = text.includes("Students learn practical skills") ? "Students learn practical skills" : text.trim();
  const start = text.indexOf(quote);
  const names: CriterionName[] = [
    task === "task1" ? "Task Achievement" : "Task Response",
    "Coherence and Cohesion", "Lexical Resource", "Grammatical Range and Accuracy",
  ];
  const codes = [task === "task1" ? "TA" : "TR", "CC", "LR", "GRA"];
  return {
    status: "success", run_id: "fixture-run", task_type: task,
    word_count: 15, overall_band: 6.5,
    criteria: names.map((criterion, index) => ({
      criterion, band: 6.5, comment: "Nhận xét kiểm thử.",
      evidence: [{ quote, start_char: start, end_char: start + quote.length }],
      descriptor_refs: [(task === "task1" ? "T1_" : "T2_") + codes[index] + "_B60_TEST_01"],
    })),
    corrections: [], flags: ["plagiarism_not_checked"],
    disclaimer: "Điểm ước lượng do AI chấm, chỉ dùng để luyện tập, không thay thế điểm thi chính thức.",
    policy_version: "uc02-project-phase1-v1",
    trace: {
      step_budget: { used: 5, limit: 12 }, tools_called: ["text_metrics", "retrieval", "verify"],
      steps: [{ name: "tools", status: "success", duration_ms: 1 }],
      duration_ms: 100, model_calls: 1, input_tokens: 100, output_tokens: 50,
      usage_available: true, estimated_cost_usd: null,
    },
  };
}
