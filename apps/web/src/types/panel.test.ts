import { describe, expect, it } from "vitest";
import mean from "../test/fixtures/uc07-samples/mean_task2.json";
import moderator from "../test/fixtures/uc07-samples/moderator_resolve.json";
import approved from "../test/fixtures/uc07-samples/approved.json";
import wait from "../test/fixtures/uc07-samples/wait_candidate.json";
import reuse from "../test/fixtures/uc07-samples/reuse_mean_task2.json";
import { isWritingAssessment } from "./writing";
import { isPanelRunView, isPublishedPanel } from "./panel";

describe("UC07 public boundary", () => {
  it("accepts the source poll and UC02 source result", () => {
    expect(isPanelRunView(reuse.single_poll.body)).toBe(true);
    expect(isWritingAssessment(reuse.single_result.body, "task2", reuse.single_request.json.essay)).toBe(true);
  });
  it("accepts runtime mean .25, M and teacher with historical refer_teacher", () => {
    for (const sample of [mean, moderator, approved]) {
      expect(isPublishedPanel(sample.result.body, sample.request.json.task_type, sample.request.json.essay)).toBe(true);
    }
    expect(mean.result.body.final_score.criteria[0].band).toBe(6.25);
  });
  it("accepts the B2 feedback_status on examiner assessments and rejects unknown values", () => {
    const body = mean.result.body;
    const withStatus = (status: unknown) => ({
      ...body,
      examiner_assessments: {
        ...body.examiner_assessments,
        A: { ...body.examiner_assessments.A, feedback_status: status },
      },
    });
    expect(isPublishedPanel(withStatus("partial"), "task2", mean.request.json.essay)).toBe(true);
    expect(isPublishedPanel(withStatus("complete"), "task2", mean.request.json.essay)).toBe(true);
    expect(isPublishedPanel(withStatus("missing"), "task2", mean.request.json.essay)).toBe(false);
    expect(
      isWritingAssessment(
        { ...reuse.single_result.body, feedback_status: "partial" },
        "task2",
        reuse.single_request.json.essay,
      ),
    ).toBe(true);
    expect(
      isWritingAssessment(
        { ...reuse.single_result.body, feedback_status: "other" },
        "task2",
        reuse.single_request.json.essay,
      ),
    ).toBe(false);
  });
  it("rejects withheld scores, backwards/mixed events and malformed public data", () => {
    const view = wait.poll[0].body;
    expect(isPanelRunView(view)).toBe(true);
    expect(isPanelRunView({ ...view, final_score: mean.result.body.final_score })).toBe(false);
    expect(isPanelRunView({ ...view, events: [{ ...view.events[0], run_id: "another" }] })).toBe(false);
    expect(isPanelRunView({ ...view, events: [{ ...view.events[0], status: "invented_progress" }] })).toBe(false);
    for (const change of [
      { publication_status: "withheld" },
      { final_score: { ...mean.result.body.final_score, overall_band: 6.25 } },
      { source: "teacher" },
    ])
      expect(isPublishedPanel({ ...mean.result.body, ...change }, "task2", mean.request.json.essay)).toBe(false);
  });
  it("validates every published HTTP fixture from T10, including both Task1 paths", () => {
    const samples = import.meta.glob("../test/fixtures/uc07-samples/*.json", { eager: true, import: "default" });
    let published = 0;
    for (const [filename, sample] of Object.entries(samples)) {
      type Submission = { json?: { task_type: string; essay: string }; fields?: { task_type: string; essay: string } };
      const s = sample as {
        result?: { status_code: number; body: unknown };
        request?: Submission;
        single_request?: Submission;
      };
      const request = s.single_request || s.request;
      const submitted = request?.json || request?.fields;
      if (s.result?.status_code === 200 && submitted) {
        expect(isPublishedPanel(s.result.body, submitted.task_type, submitted.essay), filename).toBe(true);
        published++;
      }
    }
    expect(published).toBeGreaterThanOrEqual(6);
  });
  it("checks exact first-occurrence UTF-16 offsets against submitted snapshot", () => {
    const sample = structuredClone(mean.result.body);
    const essay = "😀 Tiếng Việt\r\n" + mean.request.json.essay;
    for (const a of Object.values(sample.examiner_assessments))
      for (const c of a.criteria)
        for (const e of c.evidence) {
          e.start_char += 15;
          e.end_char += 15;
        }
    // Derive JS length, never normalize the submitted text.
    const prefix = "😀 Tiếng Việt\r\n".length;
    for (const a of Object.values(sample.examiner_assessments))
      for (const c of a.criteria)
        for (const e of c.evidence) {
          e.start_char += prefix - 15;
          e.end_char += prefix - 15;
        }
    expect(isPublishedPanel(sample, "task2", essay)).toBe(true);
    sample.examiner_assessments.A.criteria[0].evidence[0].start_char--;
    expect(isPublishedPanel(sample, "task2", essay)).toBe(false);
  });
});
