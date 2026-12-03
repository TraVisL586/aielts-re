import { describe, expect, it } from "vitest";
import { isWritingAssessment } from "./writing";
import { assessment, essay } from "../../tests/fixtures/writing";

describe("Writing assessment boundary", () => {
  it.each(["task1", "task2"] as const)("accepts the %s contract with UTF-16 offsets", (task) => {
    expect(isWritingAssessment(assessment(essay, task), task, essay)).toBe(true);
  });

  it.each([
    [
      "empty evidence",
      (x: ReturnType<typeof assessment>) => {
        x.criteria[0].evidence = [];
      },
    ],
    [
      "empty refs",
      (x: ReturnType<typeof assessment>) => {
        x.criteria[0].descriptor_refs = [];
      },
    ],
    [
      "foreign task",
      (x: ReturnType<typeof assessment>) => {
        x.criteria[0].descriptor_refs = ["T1_TR_B60_TEST"];
      },
    ],
    [
      "foreign criterion",
      (x: ReturnType<typeof assessment>) => {
        x.criteria[0].descriptor_refs = ["T2_LR_B60_TEST"];
      },
    ],
    [
      "blank quote",
      (x: ReturnType<typeof assessment>) => {
        x.criteria[0].evidence[0].quote = " ";
      },
    ],
    [
      "wrong offsets",
      (x: ReturnType<typeof assessment>) => {
        x.criteria[0].evidence[0].start_char = 1;
      },
    ],
    [
      "nonfinite band",
      (x: ReturnType<typeof assessment>) => {
        x.criteria[0].band = NaN;
      },
    ],
    [
      "quarter band",
      (x: ReturnType<typeof assessment>) => {
        x.overall_band = 6.25;
      },
    ],
    [
      "duplicate criteria",
      (x: ReturnType<typeof assessment>) => {
        x.criteria[1].criterion = x.criteria[0].criterion;
      },
    ],
    [
      "negative token usage",
      (x: ReturnType<typeof assessment>) => {
        x.trace.input_tokens = -1;
      },
    ],
    [
      "invalid budget",
      (x: ReturnType<typeof assessment>) => {
        x.trace.step_budget.used = 13;
      },
    ],
    [
      "missing original",
      (x: ReturnType<typeof assessment>) => {
        x.corrections = [{ original: "fabricated", suggestion: "better", reason: "test", category: "grammar" }];
      },
    ],
  ] as const)("rejects %s", (_name, mutate) => {
    const value = assessment();
    mutate(value);
    expect(isWritingAssessment(value, "task2", essay)).toBe(false);
  });

  it("requires the first occurrence of a repeated quote", () => {
    const text = "Students learn practical skills. Students learn practical skills.";
    const value = assessment(text);
    value.criteria[0].evidence[0].start_char = text.lastIndexOf(value.criteria[0].evidence[0].quote);
    value.criteria[0].evidence[0].end_char = text.length - 1;
    expect(isWritingAssessment(value, "task2", text)).toBe(false);
  });

  it("rejects cross-task references for Task 1 too", () => {
    const value = assessment(essay, "task1");
    value.criteria[0].descriptor_refs = ["T2_TA_B60_TEST"];
    expect(isWritingAssessment(value, "task1", essay)).toBe(false);
  });
});
