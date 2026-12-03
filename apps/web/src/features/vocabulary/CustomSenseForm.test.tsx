import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { vocabApi } from "../../services/vocabularyService";
import { renderWithProviders } from "../../test/render";
import { CustomSenseForm } from "./CustomSenseForm";

vi.mock("../../services/vocabularyService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/vocabularyService")>()),
  vocabApi: vi.fn(),
}));
const api = vi.mocked(vocabApi);
const suggested = {
  word: "bank",
  pos: "noun",
  definition_en: "land beside a river",
  definition_vi: "bờ sông",
  example: "We sat on the bank of the river.",
  collocation: "river bank",
  topic: "Environment",
};

beforeEach(() => {
  api.mockReset();
});
afterEach(cleanup);

describe("Custom sense input preserves learner work", () => {
  it("keeps authored fields and selected topic while filling missing fields from AI", async () => {
    api.mockResolvedValue({ draft: suggested });
    renderWithProviders(<CustomSenseForm word="bank" onCreated={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/^Nghĩa tiếng Việt/), {
      target: { value: "Nghĩa do tôi viết" },
    });
    fireEvent.change(screen.getByLabelText(/^Ví dụ chứa nguyên từ \/ cụm từ trên/), {
      target: { value: "Trees grow along the bank of the river." },
    });
    fireEvent.change(screen.getByLabelText("Chủ đề"), {
      target: { value: "Finance" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Nhờ AI gợi ý bản nháp" }));
    await screen.findByText(/giữ nguyên nội dung bạn đã soạn/);
    expect((screen.getByLabelText(/^Nghĩa tiếng Việt/) as HTMLInputElement).value).toBe("Nghĩa do tôi viết");
    expect((screen.getByLabelText(/^Ví dụ chứa nguyên từ \/ cụm từ trên/) as HTMLTextAreaElement).value).toBe(
      "Trees grow along the bank of the river.",
    );
    expect((screen.getByLabelText("Chủ đề") as HTMLSelectElement).value).toBe("Finance");
    expect((screen.getByLabelText(/^Nghĩa tiếng Anh/) as HTMLInputElement).value).toBe(suggested.definition_en);
    expect(api.mock.calls.some(([path]) => path === "/catalog/custom")).toBe(false);
  });

  it("blocks an invalid word even if form submission is dispatched programmatically", async () => {
    renderWithProviders(
      <CustomSenseForm word="hello123" initialDraft={suggested} onCreated={vi.fn()} onCancel={vi.fn()} />,
    );
    fireEvent.change(screen.getByLabelText(/^Từ \/ cụm từ tiếng Anh/), {
      target: { value: "hello123" },
    });
    fireEvent.submit(screen.getByRole("button", { name: "Tạo bản xem trước" }).closest("form")!);
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("chỉ gồm chữ cái"));
    expect(api).not.toHaveBeenCalled();
  });

  it("submits the learner-controlled values without replacing them on a rerender", async () => {
    const onCreated = vi.fn();
    api.mockResolvedValue({ sense_id: "custom.bank" });
    renderWithProviders(
      <CustomSenseForm word="bank" initialDraft={suggested} onCreated={onCreated} onCancel={vi.fn()} />,
    );
    fireEvent.change(screen.getByLabelText(/^Nghĩa tiếng Việt/), {
      target: { value: "bờ sông tôi muốn học" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Tạo bản xem trước" }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce());
    expect(api).toHaveBeenCalledWith("/catalog/custom", {
      ...suggested,
      definition_vi: "bờ sông tôi muốn học",
    });
  });
});
