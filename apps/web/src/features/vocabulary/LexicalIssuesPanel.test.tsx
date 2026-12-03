import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { vocabApi } from "../../services/vocabularyService";
import { renderWithProviders } from "../../test/render";
import { LexicalIssuesPanel, type LexicalIssueInput } from "./LexicalIssuesPanel";

vi.mock("../../services/vocabularyService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/vocabularyService")>()),
  vocabApi: vi.fn(),
}));
const api = vi.mocked(vocabApi);

const issue = (extra: Partial<LexicalIssueInput>): LexicalIssueInput => ({
  type: "collocation",
  original: "do a crime",
  target: "commit a crime",
  sentence: "Some people do a crime.",
  severity: "minor",
  note: "Cụm tự nhiên hơn.",
  level: "general",
  source: "model",
  start_char: 12,
  ...extra,
});

const spelling = issue({
  type: "spelling",
  original: "enviroment",
  target: "environment",
  sentence: "The enviroment is dirty.",
  source: "code",
  start_char: 4,
});

const repeated = issue({
  type: "repetition",
  original: "important",
  target: "important",
  note: "Từ này xuất hiện 6 lần.",
  source: "code",
  start_char: 40,
});

beforeEach(() => {
  api.mockReset();
});
afterEach(cleanup);

describe("LexicalIssuesPanel", () => {
  it("shows nothing without issues, as for older results", () => {
    const { container } = renderWithProviders(<LexicalIssuesPanel issues={[]} />);
    expect(container.textContent).toBe("");
  });

  it("groups by type and says the list does not decide the band", () => {
    renderWithProviders(<LexicalIssuesPanel issues={[issue({}), spelling]} />);
    expect(screen.getByRole("heading", { name: "Chính tả" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Kết hợp từ" })).toBeTruthy();
    expect(screen.getByText(/không tính theo số mục/)).toBeTruthy();
    expect(screen.getByText("AI gợi ý", { exact: false })).toBeTruthy();
  });

  it("flags only issues that may mislead the reader", () => {
    renderWithProviders(<LexicalIssuesPanel issues={[issue({ severity: "impedes" })]} />);
    expect(screen.getByText(/có thể gây hiểu nhầm/)).toBeTruthy();
  });

  it("saves a phrase with its sentence and issue type", async () => {
    api.mockImplementation(async (path: string) => {
      if (path === "/catalog/search") return { senses: [] } as never;
      if (path === "/cards") return { cards: [] } as never;
      throw new Error(`Unexpected ${path}`);
    });
    renderWithProviders(<LexicalIssuesPanel issues={[issue({})]} />);
    fireEvent.click(screen.getByRole("button", { name: "Lưu để ôn" }));
    const dialog = await screen.findByRole("dialog", { name: "Lưu từ commit a crime" });
    expect(within(dialog).getByText("Some people do a crime.")).toBeTruthy();
    expect(await within(dialog).findByText(/Kho từ chưa có/)).toBeTruthy();
  });

  it("does not offer to save a repeated word as a new word", () => {
    renderWithProviders(<LexicalIssuesPanel issues={[repeated]} />);
    expect(screen.queryByRole("button", { name: "Lưu để ôn" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Coach từ vựng" })).toBeNull();
  });

  it("hands learnable issues to the coach with their type and target", async () => {
    api.mockResolvedValue({ run_id: "r", status: "completed", message: "Xong.", summary: "Xong." } as never);
    renderWithProviders(<LexicalIssuesPanel issues={[issue({}), repeated]} />);
    fireEvent.click(screen.getByRole("button", { name: "Gợi ý cho tôi" }));
    await screen.findByRole("status");
    expect(api.mock.calls[0][1]).toEqual({
      goal: "lexis",
      issues: [
        {
          type: "collocation",
          original: "do a crime",
          target: "commit a crime",
          sentence: "Some people do a crime.",
        },
      ],
    });
  });
});
