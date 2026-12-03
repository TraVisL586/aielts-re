import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { vocabApi, VocabularyError } from "../../services/vocabularyService";
import { renderWithProviders } from "../../test/render";
import { DictionaryPanel } from "./DictionaryPanel";

vi.mock("../../services/vocabularyService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/vocabularyService")>()),
  vocabApi: vi.fn(),
}));

const api = vi.mocked(vocabApi);
const entry = {
  pos: "adjective",
  definition_en: "Of the highest quality.",
  example: "An excellent result.",
};
const lookup = {
  word: "excellent",
  corrected_from: "exellent",
  ipa: "/ˈɛksələnt/",
  audio_uk: null,
  audio_us: "https://x/excellent-us.mp3",
  entries: [entry],
  source: {
    url: "https://en.wiktionary.org/wiki/excellent",
    license: "CC BY-SA 3.0",
  },
};
const draft = {
  word: "excellent",
  pos: "adjective",
  definition_en: entry.definition_en,
  definition_vi: "xuất sắc",
  example: entry.example,
  collocation: "excellent result",
  topic: "Society",
};

function backend(routes: Record<string, unknown>) {
  api.mockImplementation(async (path: string) => {
    const match = Object.keys(routes).find((key) => path.startsWith(key));
    return routes[match!] as never;
  });
}

describe("DictionaryPanel", () => {
  beforeEach(() => {
    api.mockReset();
  });
  afterEach(cleanup);

  it("shows the corrected word, its source and saves only after a choice", async () => {
    backend({
      "/dictionary": lookup,
      "/draft": { draft },
      "/catalog/custom": { sense_id: "custom.1" },
      "/add": {},
    });
    const onSaved = vi.fn(async () => {});
    renderWithProviders(<DictionaryPanel word="exellent" onSaved={onSaved} />);
    expect(await screen.findByText(/Không có “exellent”/, undefined, { timeout: 2000 })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Wiktionary" })).toBeTruthy();
    expect(api.mock.calls.some(([path]) => path === "/add")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Học nghĩa này" }));
    expect(await screen.findByText("xuất sắc")).toBeTruthy();
    expect(api).toHaveBeenCalledWith("/draft", { word: "excellent", sense: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Lưu nghĩa này" }));
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled());
  });

  it("supports guest public lookup with login link instead of save actions", async () => {
    backend({ "/dictionary": lookup });
    renderWithProviders(<DictionaryPanel mode="guest" word="exellent" onSaved={async () => {}} />);
    expect(await screen.findByText(/Of the highest quality/, undefined, { timeout: 2000 })).toBeTruthy();
    const loginLink = screen.getByRole("link", { name: "Đăng nhập để lưu" }) as HTMLAnchorElement;
    expect(loginLink.getAttribute("href")).toContain("/login?next=");
    expect(screen.queryByRole("button", { name: "Học nghĩa này" })).toBeNull();
  });

  it("does not offer saving a draft without Vietnamese", async () => {
    backend({
      "/dictionary": lookup,
      "/draft": { draft: { ...draft, definition_vi: "" }, incomplete: true },
    });
    renderWithProviders(<DictionaryPanel word="excellent" onSaved={async () => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "Học nghĩa này" }, { timeout: 2000 }));
    expect(await screen.findByText(/AI đang bận/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Lưu nghĩa này" })).toBeNull();
  });

  it("reuses the save receipt when a committed save loses its response", async () => {
    backend({
      "/dictionary": lookup,
      "/draft": { draft },
      "/catalog/custom": { sense_id: "custom.1" },
    });
    const ordinary = api.getMockImplementation()!;
    let attempts = 0;
    api.mockImplementation(async (path, body, options) => {
      if (path === "/add") {
        attempts += 1;
        if (attempts === 1) throw new Error("Chưa xác nhận được kết quả lưu.");
        return {} as never;
      }
      return ordinary(path, body, options);
    });
    const onSaved = vi.fn(async () => {});
    renderWithProviders(<DictionaryPanel word="excellent" onSaved={onSaved} />);
    fireEvent.click(await screen.findByRole("button", { name: "Học nghĩa này" }, { timeout: 2000 }));
    fireEvent.click(await screen.findByRole("button", { name: "Lưu nghĩa này" }));
    await screen.findByText("Chưa xác nhận được kết quả lưu.");
    fireEvent.click(screen.getByRole("button", { name: "Lưu nghĩa này" }));
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    const writes = api.mock.calls.filter(([path]) => path === "/add");
    expect(writes).toHaveLength(2);
    expect(writes[0][1]).toEqual(writes[1][1]);
  });

  it("explains when the dictionary has nothing", async () => {
    backend({
      "/dictionary": {
        ...lookup,
        corrected_from: "",
        entries: [],
        source: null,
      },
    });
    renderWithProviders(<DictionaryPanel word="make a mistake" onSaved={async () => {}} />);
    expect(await screen.findByText(/chưa có từ này/, undefined, { timeout: 2000 })).toBeTruthy();
  });

  it("reports an existing dictionary sense without pretending a second card was saved", async () => {
    backend({
      "/dictionary": lookup,
      "/draft": { draft },
      "/catalog/custom": { sense_id: "custom.1" },
    });
    const ordinary = api.getMockImplementation()!;
    api.mockImplementation(async (path, body, options) => {
      if (path === "/add") throw new VocabularyError("Đã có", "DUPLICATE_CARD");
      return ordinary(path, body, options);
    });
    const onSaved = vi.fn(async () => {});
    renderWithProviders(<DictionaryPanel word="excellent" onSaved={onSaved} />);
    fireEvent.click(await screen.findByRole("button", { name: "Học nghĩa này" }, { timeout: 2000 }));
    fireEvent.click(await screen.findByRole("button", { name: "Lưu nghĩa này" }));
    expect(await screen.findByText(/không tạo thêm thẻ/)).toBeTruthy();
    expect(onSaved).toHaveBeenCalledWith({ sense_id: "custom.1" }, "duplicate");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("carries the original context through drafting and saving a dictionary sense", async () => {
    backend({
      "/dictionary": lookup,
      "/draft": { draft },
      "/catalog/custom": { sense_id: "custom.1" },
      "/add": {},
    });
    const onSaved = vi.fn(async () => {});
    renderWithProviders(<DictionaryPanel word="excellent" context="An excellent result." onSaved={onSaved} />);
    fireEvent.click(await screen.findByRole("button", { name: "Học nghĩa này" }, { timeout: 2000 }));
    fireEvent.click(await screen.findByRole("button", { name: "Lưu nghĩa này" }));
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(api).toHaveBeenCalledWith("/draft", {
      word: "excellent",
      sense: 0,
      context: "An excellent result.",
    });
    expect(api.mock.calls.find(([path]) => path === "/add")?.[1]).toMatchObject({
      sense_id: "custom.1",
      source_context: "An excellent result.",
    });
  });

  it("lets the learner complete a partial draft before previewing without saving a card", async () => {
    backend({
      "/dictionary": lookup,
      "/draft": { draft: { ...draft, definition_vi: "" }, incomplete: true },
      "/catalog/custom": { sense_id: "custom.1" },
    });
    const onPreview = vi.fn();
    renderWithProviders(<DictionaryPanel word="excellent" onSaved={async () => {}} onPreview={onPreview} />);
    fireEvent.click(await screen.findByRole("button", { name: "Học nghĩa này" }, { timeout: 2000 }));
    fireEvent.click(await screen.findByRole("button", { name: "Bổ sung hoặc sửa nghĩa" }));
    fireEvent.change(screen.getByLabelText(/^Nghĩa tiếng Việt/), {
      target: { value: "xuất sắc" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Tạo bản xem trước" }));
    await vi.waitFor(() => expect(onPreview).toHaveBeenCalledWith({ sense_id: "custom.1" }));
    expect(api.mock.calls.some(([path]) => path === "/add")).toBe(false);
  });
});
