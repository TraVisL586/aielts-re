import { beforeEach, describe, expect, it } from "vitest";
import { isPanelCreated, isPanelRunView, isPublishedPanel } from "../types/panel";
import { isWritingAssessment } from "../types/writing";
import { isRunCreated, isRunSnapshot } from "../types/writingRun";
import { handleMockRequest, resetMockState } from "./mockApi";

async function mockJson<T>(path: string, init?: RequestInit): Promise<{ status: number; data: T }> {
  const res = await handleMockRequest(`http://127.0.0.1:5173${path}`, init);
  expect(res).not.toBeNull();
  const data = (res!.status === 204 ? undefined : await res!.json()) as T;
  return { status: res!.status, data };
}

describe("standalone mock API", () => {
  beforeEach(() => {
    resetMockState();
  });

  it("supports guest trial, learner/teacher login, and logout", async () => {
    const me0 = await mockJson("/api/v1/auth/me");
    expect(me0.status).toBe(401);

    const trial = await mockJson<{ features: { writing: { remaining: number } } }>("/api/v1/guest/trial");
    expect(trial.status).toBe(200);
    expect(trial.data.features.writing.remaining).toBe(3);

    const learner = await mockJson<{ role: string }>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: "hocvien1", password: "secret" }),
    });
    expect(learner.status).toBe(200);
    expect(learner.data.role).toBe("learner");

    const teacher = await mockJson<{ role: string }>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: "teacher1", password: "secret" }),
    });
    expect(teacher.status).toBe(200);
    expect(teacher.data.role).toBe("teacher");
  });

  it("grades any Writing essay with valid UTF-16 evidence offsets and panel contract", async () => {
    await mockJson("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: "hocvien", password: "secret" }),
    });
    const essay =
      "Public transport plays a crucial role in modern cities. Firstly, affordable buses and trains reduce traffic congestion significantly. Secondly, reliable metro networks encourage commuters to leave private cars at home. In conclusion, investing in shared transit creates cleaner cities.";
    const input = { task_type: "task2" as const, prompt: "Public transport vs roads?", essay, time_spent_seconds: 600 };

    const created = await mockJson<{ run_id: string }>("/api/v1/writing/runs", {
      method: "POST",
      body: JSON.stringify(input),
    });
    expect(created.status).toBe(202);
    expect(isRunCreated(created.data)).toBe(true);

    const polled = await mockJson(`/api/v1/writing/runs/${created.data.run_id}?after_seq=0`);
    expect(isRunSnapshot(polled.data)).toBe(true);

    const result = await mockJson(`/api/v1/writing/runs/${created.data.run_id}/result`);
    expect(isWritingAssessment(result.data, "task2", essay)).toBe(true);

    const panelCreated = await mockJson<{ run_id: string }>("/api/v1/writing/panel/runs", {
      method: "POST",
      body: JSON.stringify(input),
    });
    expect(isPanelCreated(panelCreated.data)).toBe(true);
    const panelPoll = await mockJson(`/api/v1/writing/panel/runs/${panelCreated.data.run_id}?after_seq=0`);
    expect(isPanelRunView(panelPoll.data)).toBe(true);
    const panelResult = await mockJson(`/api/v1/writing/panel/runs/${panelCreated.data.run_id}/result`);
    expect(isPublishedPanel(panelResult.data, "task2", essay)).toBe(true);
  });

  it("serves speaking topics, NDJSON evaluation, study plan, vocabulary, and teacher approval", async () => {
    await mockJson("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: "hocvien", password: "secret" }),
    });

    const topics = await mockJson<Array<{ id: string }>>("/api/v1/speaking/topics");
    expect(topics.data.length).toBeGreaterThan(10);

    const evalRes = await handleMockRequest("http://127.0.0.1:5173/api/v1/speaking/assess", {
      method: "POST",
      body: JSON.stringify({ grading_mode: "single", target_band: 7.0 }),
    });
    expect(evalRes?.headers.get("content-type")).toContain("application/x-ndjson");
    const ndjson = await evalRes!.text();
    expect(ndjson).toContain('"type":"result"');

    const study = await mockJson<{ plans: Array<{ id: string }> }>("/api/v1/study");
    expect(study.data.plans.length).toBeGreaterThan(0);

    const stats = await mockJson<{ total: number }>("/api/v1/vocabulary/stats");
    expect(stats.data.total).toBeGreaterThan(0);

    const queue = await mockJson<{ items: Array<{ review_id: string }> }>("/api/v1/teacher/approval-queue");
    expect(queue.data.items.length).toBeGreaterThan(0);

    const weekly = await mockJson<{ submission_count: number }>("/api/v1/reports/weekly");
    expect(weekly.data.submission_count).toBeGreaterThan(0);
  });
});
