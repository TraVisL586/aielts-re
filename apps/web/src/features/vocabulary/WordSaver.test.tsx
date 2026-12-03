import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { vocabApi, VocabularyError, type Sense } from "../../services/vocabularyService";
import { renderWithProviders } from "../../test/render";
import { WordSaver, cleanSelection, sentenceAround } from "./WordSaver";

vi.mock("../../services/vocabularyService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/vocabularyService")>()),
  vocabApi: vi.fn(),
}));
const api = vi.mocked(vocabApi);

const sense = (extra: Partial<Sense>): Sense => ({
  sense_id: "mitigate.harm",
  entry_id: "mitigate",
  word: "mitigate",
  pos: "verb",
  topic: "Environment",
  definition_en: "to make less severe",
  definition_vi: "giảm nhẹ tác hại",
  example: "x",
  target: "x",
  collocations: [],
  family: [],
  synonyms: [],
  antonyms: [],
  cefr: null,
  ipa_uk: null,
  ipa_us: null,
  source: "",
  forms: ["mitigate", "mitigated"],
  ...extra,
});
const river = sense({ sense_id: "bank.river", word: "bank", definition_vi: "bờ sông", forms: ["bank", "banks"] });
const money = sense({ sense_id: "bank.finance", word: "bank", definition_vi: "ngân hàng", forms: ["bank", "banks"] });
const PROMPT = "Many cities face floods. New dams mitigated the damage. Discuss both views.";

function backend(
  senses: Sense[],
  extra: Record<string, (body?: unknown) => unknown> = {},
  cards: { sense_id: string }[] = [],
) {
  api.mockImplementation(async (path: string, body?: unknown) => {
    if (path === "/catalog/search") return { senses } as never;
    if (path === "/cards") return { cards } as never;
    if (extra[path]) return extra[path](body) as never;
    throw new Error(`Unexpected call ${path}`);
  });
}

function Room() {
  const [essay, setEssay] = useState("My essay so far");
  return (
    <>
      <WordSaver>
        <textarea aria-label="Đề" readOnly value={PROMPT} />
      </WordSaver>
      <textarea aria-label="Bài viết" value={essay} onChange={(e) => setEssay(e.target.value)} />
    </>
  );
}

function selectWord(word: string) {
  const box = screen.getByLabelText("Đề") as HTMLTextAreaElement;
  const start = PROMPT.indexOf(word);
  box.setSelectionRange(start, start + word.length);
  fireEvent.mouseUp(box, { clientX: 40, clientY: 40 });
}

const openPanel = async (word: string) => {
  selectWord(word);
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`Lưu “${word}`) }));
};

const calls = (path: string) => api.mock.calls.filter(([called]) => called === path);

beforeEach(() => {
  api.mockReset();
});
afterEach(cleanup);

describe("cleanSelection", () => {
  it.each([
    ["mitigated", "mitigated"],
    [" damage, ", "damage"],
    ["(floods).", "floods"],
    ["Vietnam's", "Vietnam"],
    ["Vietnam’s", "Vietnam"],
    ["carbon  footprint", "carbon footprint"],
    ["well-being", "well-being"],
  ])("accepts %s", (input, word) => {
    expect(cleanSelection(input)).toBe(word);
  });

  it.each([
    [""],
    ["   "],
    ["123"],
    ["2020"],
    ["..."],
    ["môi trường"],
    ["one two three four five"],
    ["x".repeat(65)],
    ["10 percent"],
  ])("ignores %s", (input) => {
    expect(cleanSelection(input)).toBe("");
  });
});

it("finds the sentence around a selection", () => {
  const start = PROMPT.indexOf("mitigated");
  expect(sentenceAround(PROMPT, start, start + 9)).toBe("New dams mitigated the damage.");
  expect(sentenceAround("no full stop here", 3, 7)).toBe("no full stop here");
});

describe("Saving a word while reading", () => {
  it("dismisses an unopened selection chip when the source is scrolled", async () => {
    backend([sense({})]);
    renderWithProviders(<Room />);
    selectWord("mitigated");
    expect(await screen.findByRole("button", { name: /Lưu “mitigated/ })).toBeTruthy();
    fireEvent.scroll(window);
    expect(screen.queryByRole("button", { name: /Lưu “mitigated/ })).toBeNull();
  });

  it("keeps an open save dialog on scroll in light-only portal mode", async () => {
    backend([sense({})]);
    renderWithProviders(<Room />);
    await openPanel("mitigated");
    const dialog = await screen.findByRole("dialog");
    fireEvent.scroll(dialog);
    expect(screen.getByRole("dialog")).toBe(dialog);
  });

  it("does nothing until the learner asks", () => {
    backend([]);
    renderWithProviders(<Room />);
    selectWord("mitigated");
    expect(api).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("offers nothing for a selection that is not a word", () => {
    renderWithProviders(<Room />);
    const box = screen.getByLabelText("Đề") as HTMLTextAreaElement;
    box.setSelectionRange(0, PROMPT.length);
    fireEvent.mouseUp(box);
    expect(screen.queryByRole("button", { name: /Lưu “/ })).toBeNull();
  });

  it("hides the offer when the selection is cleared", () => {
    renderWithProviders(<Room />);
    selectWord("mitigated");
    const box = screen.getByLabelText("Đề") as HTMLTextAreaElement;
    box.setSelectionRange(0, 0);
    fireEvent.mouseUp(box);
    expect(screen.queryByRole("button", { name: /Lưu “/ })).toBeNull();
  });

  it("saves an inflected word to its sense with the source sentence", async () => {
    backend([sense({}), river], { "/add": () => ({ due_date: "2026-11-09" }) });
    renderWithProviders(<Room />);
    await openPanel("mitigated");
    fireEvent.click(await screen.findByRole("button", { name: "Lưu nghĩa này" }));
    expect(await screen.findByRole("status")).toBeTruthy();
    expect(screen.getByText(/Đã lưu “giảm nhẹ tác hại” vào sổ tay. Lần ôn đầu: 9\/11/)).toBeTruthy();
    expect(calls("/add")[0][1]).toMatchObject({
      sense_id: "mitigate.harm",
      source_context: "New dams mitigated the damage.",
    });
  });

  it("makes the learner choose between two meanings and saves only that one", async () => {
    const add = vi.fn(() => ({ due_date: "2026-11-06" }));
    backend([river, { ...money, suggested: true }], { "/add": add });
    renderWithProviders(
      <WordSaver>
        <textarea aria-label="Đề" readOnly value="She went to the bank today." />
      </WordSaver>,
    );
    const box = screen.getByLabelText("Đề") as HTMLTextAreaElement;
    box.setSelectionRange(16, 20);
    fireEvent.mouseUp(box);
    fireEvent.click(await screen.findByRole("button", { name: /Lưu “bank/ }));
    const buttons = await screen.findAllByRole("button", { name: "Lưu nghĩa này" });
    expect(buttons).toHaveLength(2);
    expect(add).not.toHaveBeenCalled();
    expect(screen.getByText(/gợi ý theo câu này/)).toBeTruthy();
    fireEvent.click(buttons[1]);
    await screen.findByRole("status");
    expect(add).toHaveBeenCalledTimes(1);
  });

  it("marks a meaning already in the notebook instead of offering to save it", async () => {
    backend([sense({})], {}, [{ sense_id: "mitigate.harm" }]);
    renderWithProviders(<Room />);
    await openPanel("mitigated");
    expect(await screen.findByText("Đã có")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Lưu nghĩa này" })).toBeNull();
  });

  it("reports a duplicate from another tab as already saved", async () => {
    backend([sense({})], {
      "/add": () => {
        throw new VocabularyError("Đã có", "DUPLICATE_CARD");
      },
    });
    renderWithProviders(<Room />);
    await openPanel("mitigated");
    fireEvent.click(await screen.findByRole("button", { name: "Lưu nghĩa này" }));
    expect(await screen.findByText(/đã có trong sổ tay nên không tạo thêm thẻ/)).toBeTruthy();
  });

  it("retries a failed save with the same request", async () => {
    const ids: string[] = [];
    backend([sense({})], {
      "/add": (body) => {
        ids.push((body as { request_id: string }).request_id);
        if (ids.length === 1) throw new VocabularyError("Chưa kết nối được kho từ.", "CONNECTION_ERROR");
        return { due_date: "2026-11-06" };
      },
    });
    renderWithProviders(<Room />);
    await openPanel("mitigated");
    fireEvent.click(await screen.findByRole("button", { name: "Lưu nghĩa này" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByText(/Đã lưu/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Lưu nghĩa này" }));
    await screen.findByText(/Đã lưu/);
    expect(ids[0]).toBe(ids[1]);
  });

  it("credits the dictionary when the definition came from it", async () => {
    const draft = {
      word: "floods",
      pos: "noun",
      definition_en: "overflows of water",
      definition_vi: "lũ lụt",
      example: "The floods hit the city.",
      collocation: "severe floods",
      topic: "Environment",
    };
    backend([river], {
      "/draft": () => ({
        draft,
        dictionary: { url: "https://en.wiktionary.org/wiki/flood", license: "CC BY-SA 3.0" },
      }),
    });
    renderWithProviders(<Room />);
    await openPanel("floods");
    fireEvent.click(await screen.findByRole("button", { name: "Nhờ AI soạn nghĩa" }));
    expect((await screen.findByRole("link", { name: "Wiktionary" })).getAttribute("href")).toBe(
      "https://en.wiktionary.org/wiki/flood",
    );
    expect(screen.getByText(/nghĩa tiếng Việt do AI soạn/)).toBeTruthy();
  });

  it("drafts a word missing from the bank only on request and labels it unreviewed", async () => {
    const draft = {
      word: "floods",
      pos: "noun",
      definition_en: "overflows of water",
      definition_vi: "lũ lụt",
      example: "The floods hit the city.",
      collocation: "severe floods",
      topic: "Environment",
    };
    backend([river], {
      "/draft": () => ({ draft }),
      "/catalog/custom": () => sense({ sense_id: "custom.1", word: "floods", definition_vi: "lũ lụt" }),
      "/add": () => ({ due_date: "2026-11-06" }),
    });
    renderWithProviders(<Room />);
    await openPanel("floods");
    expect(await screen.findByText(/Kho từ chưa có/)).toBeTruthy();
    expect(calls("/draft")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Nhờ AI soạn nghĩa" }));
    expect(await screen.findByText(/Bản nháp AI, chưa được rà soát/)).toBeTruthy();
    expect(calls("/catalog/custom")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Lưu nghĩa này" }));
    await screen.findByText(/Đã lưu “floods”/);
    expect(calls("/draft")[0][1]).toEqual({ word: "floods", context: "Many cities face floods." });
    expect(calls("/add")[0][1]).toMatchObject({
      sense_id: "custom.1",
      source_context: "Many cities face floods.",
    });
  });

  it("explains a failed draft and keeps a manual way forward", async () => {
    backend([], {
      "/draft": () => {
        throw new VocabularyError("Chưa tạo được ví dụ hợp lệ.", "DRAFT_NOT_VERIFIED");
      },
    });
    renderWithProviders(<Room />);
    await openPanel("floods");
    fireEvent.click(await screen.findByRole("button", { name: "Nhờ AI soạn nghĩa" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    const link = screen.getByRole("link", { name: "Xem thêm ở trang Từ vựng" }) as HTMLAnchorElement;
    expect(link.target).toBe("_blank");
    expect(link.getAttribute("href")).toContain("q=floods");
  });

  it("stays usable when the vocabulary service is down", async () => {
    api.mockRejectedValue(new VocabularyError("Chưa kết nối được kho từ.", "CONNECTION_ERROR"));
    renderWithProviders(<Room />);
    await openPanel("mitigated");
    expect(await screen.findByRole("alert")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("leaves the essay untouched and closes on Escape", async () => {
    backend([sense({})]);
    renderWithProviders(<Room />);
    fireEvent.change(screen.getByLabelText("Bài viết"), { target: { value: "My longer essay draft" } });
    await openPanel("mitigated");
    fireEvent.keyDown(await screen.findByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect((screen.getByLabelText("Bài viết") as HTMLTextAreaElement).value).toBe("My longer essay draft");
  });

  it("never reacts to selections in the learner's own essay", () => {
    backend([]);
    renderWithProviders(<Room />);
    const essay = screen.getByLabelText("Bài viết") as HTMLTextAreaElement;
    essay.setSelectionRange(3, 8);
    fireEvent.mouseUp(essay);
    expect(screen.queryByRole("button", { name: /Lưu “/ })).toBeNull();
  });

  it("works on text in the feedback panel", async () => {
    backend([sense({})]);
    renderWithProviders(
      <WordSaver>
        <p>Consider using mitigated here.</p>
      </WordSaver>,
    );
    const node = screen.getByText(/Consider/);
    vi.spyOn(window, "getSelection").mockReturnValue({
      toString: () => "mitigated",
      anchorNode: node.firstChild,
    } as unknown as Selection);
    fireEvent.mouseUp(node, { clientX: 10, clientY: 10 });
    fireEvent.click(await screen.findByRole("button", { name: /Lưu “mitigated/ }));
    const dialog = await screen.findByRole("dialog", { name: "Lưu từ mitigated" });
    expect(within(dialog).getByText("mitigated")).toBeTruthy();
    expect(calls("/cards")).toHaveLength(1);
    vi.restoreAllMocks();
  });
});
