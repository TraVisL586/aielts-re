import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { vocabApi } from "../../services/vocabularyService";
import { renderWithProviders } from "../../test/render";
import { DictionaryPanel } from "./DictionaryPanel";

vi.mock("../../services/vocabularyService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/vocabularyService")>()),
  vocabApi: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("DictionaryPanel lemma suggestion", () => {
  it("renders lemma suggestion notice when lookup resolves an inflected token", async () => {
    vi.mocked(vocabApi).mockResolvedValue({
      word: "fluctuate",
      corrected_from: "",
      lemma_suggestion: "fluctuate",
      ipa: "/ˈflʌktʃueɪt/",
      audio_uk: null,
      audio_us: null,
      entries: [{ pos: "verb", definition_en: "to rise and fall", example: "Prices fluctuate." }],
      source: { url: "https://en.wiktionary.org/wiki/fluctuate", license: "CC BY-SA 3.0" },
    } as never);
    renderWithProviders(<DictionaryPanel word="fluctuated" onSaved={async () => {}} />);
    expect(await screen.findByText(/Đang hiện dạng gốc “fluctuate”/)).toBeTruthy();
  });
});
