import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { studyApi, type LearningLesson } from "../../services/studyService";
import { useStudyWriting } from "./useStudyWriting";

vi.mock("../../services/studyService", () => ({ studyApi: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const lesson = {
  activity: { id: "a", prompt: "A selected prompt" },
  title: "A selected lesson",
  format: "essay",
  status: "active",
  version: 0,
  draft: "A saved draft",
  revision: 1,
} as LearningLesson;

function Room() {
  const [answer, setAnswer] = useState("");
  const study = useStudyWriting("A selected prompt", answer, setAnswer, { activityId: "a", busy: false });
  return (
    <>
      <input aria-label="Essay" value={answer} onChange={(e) => setAnswer(e.target.value)} />
      <Link to="/study">Plan</Link>
      <button type="button" onClick={() => void study.flush().catch(() => undefined)}>
        Save
      </button>
      <p>{study.saving}</p>
      <p>{study.error}</p>
    </>
  );
}

function renderRoom() {
  render(
    <MemoryRouter initialEntries={["/writing/resource?study_activity=a"]}>
      <Routes>
        <Route path="/writing/:resource" element={<Room />} />
        <Route path="/study" element={<p>Plan destination</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("linked full Writing draft", () => {
  it("restores the selected activity draft rather than an empty new essay", async () => {
    vi.mocked(studyApi).mockResolvedValue(lesson);
    renderRoom();
    await waitFor(() => expect((screen.getByLabelText("Essay") as HTMLInputElement).value).toBe("A saved draft"));
    expect(vi.mocked(studyApi).mock.calls[0][0]).toBe("/learning/a");
  });

  it("flushes the newest text before following an app link back to the plan", async () => {
    vi.mocked(studyApi).mockImplementation(async (path, body) =>
      path?.endsWith("/draft") ? { ...lesson, draft: (body as { answer: string }).answer, version: 1 } : lesson,
    );
    renderRoom();
    await waitFor(() => expect((screen.getByLabelText("Essay") as HTMLInputElement).value).toBe("A saved draft"));
    fireEvent.change(screen.getByLabelText("Essay"), { target: { value: "The latest unfinished paragraph" } });
    fireEvent.click(screen.getByRole("link", { name: /^Plan$/ }));
    expect(await screen.findByText("Plan destination")).toBeTruthy();
    expect(
      vi
        .mocked(studyApi)
        .mock.calls.some(
          (c) =>
            c[0] === "/learning/a/draft" && (c[1] as { answer: string }).answer === "The latest unfinished paragraph",
        ),
    ).toBe(true);
  });

  it("recognizes a committed draft when its save acknowledgement is lost", async () => {
    let current = { ...lesson };
    vi.mocked(studyApi).mockImplementation(async (path, body) => {
      if (path?.endsWith("/draft")) {
        current = { ...current, draft: (body as { answer: string }).answer, version: 1 };
        throw new Error("Response lost");
      }
      return current;
    });
    renderRoom();
    await waitFor(() => expect((screen.getByLabelText("Essay") as HTMLInputElement).value).toBe("A saved draft"));
    fireEvent.change(screen.getByLabelText("Essay"), { target: { value: "A durable revised paragraph" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Đã lưu bản nháp")).toBeTruthy();
    expect(screen.queryByText("Response lost")).toBeNull();
  });
});
