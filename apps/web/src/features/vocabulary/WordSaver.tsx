import { BookmarkPlus, Check, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button, ClayButton, GlassSurface, IconButton, SourceAttribution, StatusBadge } from "../../design-system";
import { vocabApi, VocabularyError, type Card, type Sense } from "../../services/vocabularyService";
import { useSession } from "../auth";
import { saveContextHandoff } from "./contextHandoff";
import { day } from "./vocabularyPresentation";
import styles from "./WordSaver.module.css";

const MAX_WORDS = 4;
const WORD = /^[A-Za-z]+(?:[ -][A-Za-z]+)*$/;

export interface WordPick {
  word: string;
  context: string;
  x: number;
  y: number;
  issueType?: string;
}

export type Pick = WordPick;

interface Draft {
  word: string;
  pos: string;
  definition_en: string;
  definition_vi: string;
  example: string;
  collocation: string;
  topic: string;
}

interface SavedNotice {
  message: string;
}

/** Chỉ nhận một từ hoặc cụm ngắn hợp lệ khi người học bôi đen; bỏ qua chọn dài/số/ký tự lạ. */
export function cleanSelection(text: string): string {
  const word = text
    .trim()
    .replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, "")
    .replace(/['’]s$/i, "")
    .replace(/\s+/g, " ");
  return word.length <= 64 && word.split(" ").length <= MAX_WORDS && WORD.test(word) ? word : "";
}

/** Trích câu chứa đoạn bôi đen để phân biệt hai nghĩa khác nhau của cùng một từ. */
export function sentenceAround(text: string, start: number, end: number): string {
  const before = Math.max(
    text.lastIndexOf(".", start - 1),
    text.lastIndexOf("?", start - 1),
    text.lastIndexOf("!", start - 1),
    text.lastIndexOf("\n", start - 1),
  );
  const after = [".", "?", "!", "\n"].map((mark) => text.indexOf(mark, end)).filter((index) => index >= 0);
  return text
    .slice(before + 1, after.length ? Math.min(...after) + 1 : text.length)
    .trim()
    .slice(0, 2000);
}

function readSelection(target: EventTarget): { text: string; context: string } {
  if (target instanceof HTMLTextAreaElement) {
    const { selectionStart: start, selectionEnd: end, value } = target;
    return { text: value.slice(start, end), context: sentenceAround(value, start, end) };
  }
  const selection = window.getSelection();
  const text = selection?.toString() || "";
  const source = selection?.anchorNode?.textContent || "";
  const start = source.indexOf(text.trim());
  return { text, context: start >= 0 ? sentenceAround(source, start, start + text.trim().length) : "" };
}

const newKey = () => crypto.randomUUID();

export interface SavePanelProps {
  pick: WordPick;
  onClose: () => void;
}

export function SavePanel({ pick, onClose }: SavePanelProps) {
  const { status, identity } = useSession();
  const ownerKey =
    status === "learner" || status === "teacher"
      ? identity?.actorId || identity?.username || identity?.displayName || status
      : undefined;
  const [senses, setSenses] = useState<Sense[] | null>(null);
  const [owned, setOwned] = useState<string[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [origin, setOrigin] = useState<{ url: string; license: string } | null>(null);
  const [incomplete, setIncomplete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<SavedNotice | null>(null);
  // Mỗi sense giữ một request_id cố định để retry không tạo hai thẻ trùng.
  const keys = useRef<Record<string, string>>({});
  const panel = useRef<HTMLDivElement>(null);
  const target = pick.word.toLowerCase();
  const handoffParam = useMemo(() => {
    const token = saveContextHandoff(pick.context, ownerKey);
    return token ? `&ctx=${encodeURIComponent(token)}` : "";
  }, [ownerKey, pick.context]);

  useEffect(() => {
    const element = panel.current;
    if (element && !element.contains(document.activeElement)) element.focus();
  }, [busy, draft, saved]);

  useEffect(() => {
    let live = true;
    Promise.all([
      vocabApi<{ senses: Sense[] }>("/catalog/search", { q: "", context: pick.context }),
      vocabApi<{ cards: Card[] }>("/cards"),
    ])
      .then(([catalog, notebook]) => {
        if (!live) return;
        setSenses(catalog.senses.filter((s) => s.word === target || s.forms.includes(target)));
        setOwned(notebook.cards.map((card) => card.sense_id));
      })
      .catch((err) => {
        if (live) {
          setSenses([]);
          setError((err as Error).message);
        }
      });
    return () => {
      live = false;
    };
  }, [pick.context, target]);

  async function act(operation: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await operation();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function add(senseId: string, label: string) {
    keys.current[senseId] ||= newKey();
    try {
      const card = await vocabApi<Card>("/add", {
        sense_id: senseId,
        request_id: keys.current[senseId],
        source_context: pick.context,
        ...(pick.issueType ? { issue_type: pick.issueType } : {}),
      });
      setSaved({ message: `Đã lưu “${label}” vào sổ tay. Lần ôn đầu: ${day(card.due_date)}.` });
    } catch (err) {
      if (!(err instanceof VocabularyError) || err.code !== "DUPLICATE_CARD") throw err;
      setSaved({ message: `“${label}” đã có trong sổ tay nên không tạo thêm thẻ.` });
    }
  }

  const askDraft = () =>
    act(async () => {
      const result = await vocabApi<{
        draft: Draft;
        incomplete?: boolean;
        dictionary?: { url: string; license: string };
      }>("/draft", { word: pick.word, context: pick.context });
      setDraft(result.draft);
      setOrigin(result.dictionary || null);
      setIncomplete(Boolean(result.incomplete));
    });

  const saveDraft = () =>
    act(async () => {
      if (!draft) return;
      const sense = await vocabApi<Sense>("/catalog/custom", draft);
      await add(sense.sense_id, sense.word);
    });

  return (
    <GlassSurface
      ref={panel}
      as="section"
      tier="solid"
      radius="xl"
      padding="lg"
      tabIndex={-1}
      role="dialog"
      aria-label={`Lưu từ ${pick.word}`}
      className={styles.panel}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <header className={styles.panelHeader}>
        <strong lang="en">{pick.word}</strong>
        <IconButton label="Đóng" icon={<X size={16} />} variant="ghost" size="sm" onClick={onClose} />
      </header>

      {pick.context ? (
        <blockquote className={styles.context} lang="en">
          {pick.context}
        </blockquote>
      ) : null}

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      {saved ? (
        <p className={styles.done} role="status">
          <Check size={16} aria-hidden="true" />
          <span>{saved.message}</span>
        </p>
      ) : senses === null ? (
        <p role="status">Đang tìm nghĩa…</p>
      ) : draft ? (
        <div className={styles.draft}>
          {origin ? (
            <>
              <SourceAttribution source="Wiktionary" license={origin.license} href={origin.url} />
              <small>Định nghĩa tiếng Anh từ Wiktionary; nghĩa tiếng Việt do AI soạn, chưa được rà soát.</small>
            </>
          ) : (
            <small>Bản nháp AI, chưa được rà soát. Hãy đọc lại trước khi lưu.</small>
          )}
          <p className={styles.meaning}>{draft.definition_vi}</p>
          <p lang="en">{draft.definition_en}</p>
          <p lang="en">
            <em>{draft.example}</em>
          </p>
          {incomplete ? (
            <p role="status">AI đang bận nên chưa có nghĩa tiếng Việt. Hãy thử lại sau ít phút.</p>
          ) : (
            <div className={styles.draftActions}>
              <ClayButton tone="primary" size="sm" disabled={busy} loading={busy} onClick={() => void saveDraft()}>
                {busy ? "Đang lưu…" : "Lưu nghĩa này"}
              </ClayButton>
            </div>
          )}
        </div>
      ) : senses.length > 0 ? (
        <ul className={styles.senseList}>
          {senses.map((sense) => (
            <li key={sense.sense_id}>
              <span>
                <span className={styles.meaning}>{sense.definition_vi}</span>
                {sense.suggested ? <small> · gợi ý theo câu này</small> : null}
                <small>
                  {sense.word} · {sense.pos}
                </small>
              </span>
              {owned.includes(sense.sense_id) ? (
                <StatusBadge tone="neutral">Đã có</StatusBadge>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => void act(() => add(sense.sense_id, sense.definition_vi))}
                >
                  Lưu nghĩa này
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.draft}>
          <p>Kho từ chưa có “{pick.word}”.</p>
          <div className={styles.draftActions}>
            <Button variant="secondary" size="sm" disabled={busy} onClick={() => void askDraft()}>
              {busy ? "AI đang soạn…" : "Nhờ AI soạn nghĩa"}
            </Button>
          </div>
          <small>Từ và câu này được gửi tới nhà cung cấp model đã cấu hình. Thẻ chỉ được tạo khi bạn chọn lưu.</small>
        </div>
      )}

      {!saved ? (
        <a
          className={styles.exploreLink}
          href={`/vocabulary?q=${encodeURIComponent(pick.word)}${handoffParam}`}
          target="_blank"
          rel="noopener"
        >
          Xem thêm ở trang Từ vựng
        </a>
      ) : null}
    </GlassSurface>
  );
}

export interface WordSaverProps {
  children: ReactNode;
}

/** Cho phép lưu từ khi đọc đề hoặc xem nhận xét mà không rời phòng làm bài. */
export function WordSaver({ children }: WordSaverProps) {
  const [pick, setPick] = useState<WordPick | null>(null);
  const [open, setOpen] = useState(false);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const region = useRef<HTMLDivElement>(null);
  const openRef = useRef(open);
  const selectionTimer = useRef(0);
  openRef.current = open;

  function read(target: EventTarget) {
    if (openRef.current) return;
    const { text, context } = readSelection(target);
    const word = cleanSelection(text);
    if (!word) {
      setPick(null);
      return;
    }
    const box = target instanceof Element ? target.getBoundingClientRect() : null;
    const spot = pointer.current || { x: box?.left ?? 16, y: box?.bottom ?? 16 };
    setPick({
      word,
      context,
      x: Math.max(8, Math.min(spot.x, window.innerWidth - 200)),
      y: Math.min(spot.y + 12, window.innerHeight - 48),
    });
  }

  // Hỗ trợ chọn bằng cảm ứng hoặc bàn phím (không phát mouseup).
  useEffect(() => {
    const follow = () => {
      window.clearTimeout(selectionTimer.current);
      selectionTimer.current = window.setTimeout(() => {
        const active = document.activeElement;
        const node = window.getSelection()?.anchorNode;
        const inside = active instanceof HTMLTextAreaElement ? active : node?.parentElement;
        if (inside && region.current?.contains(inside)) read(inside);
      }, 120);
    };
    document.addEventListener("selectionchange", follow);
    document.addEventListener("select", follow, true);
    return () => {
      window.clearTimeout(selectionTimer.current);
      document.removeEventListener("selectionchange", follow);
      document.removeEventListener("select", follow, true);
    };
  }, []);

  useEffect(() => {
    const dismiss = () => {
      if (!openRef.current) {
        window.clearTimeout(selectionTimer.current);
        setPick(null);
        pointer.current = null;
      }
    };
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, []);

  return (
    <div
      ref={region}
      className={styles.region}
      onMouseUp={(event) => {
        pointer.current = { x: event.clientX, y: event.clientY };
        read(event.target);
      }}
      onTouchEnd={(event) => {
        const touch = event.changedTouches[0];
        if (touch) pointer.current = { x: touch.clientX, y: touch.clientY };
      }}
      onKeyUp={(event) => read(event.target)}
    >
      {children}
      {pick
        ? createPortal(
            open ? (
              <div className={styles.layer}>
                <div
                  className={styles.shade}
                  onClick={() => {
                    setOpen(false);
                    setPick(null);
                  }}
                />
                <SavePanel
                  pick={pick}
                  onClose={() => {
                    setOpen(false);
                    setPick(null);
                  }}
                />
              </div>
            ) : (
              <button
                type="button"
                className={styles.chip}
                style={{ left: pick.x, top: pick.y }}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => setOpen(true)}
              >
                <BookmarkPlus size={15} aria-hidden="true" />
                <span>Lưu “{pick.word.length > 20 ? `${pick.word.slice(0, 20)}…` : pick.word}”</span>
              </button>
            ),
            // Native <dialog> vô hiệu hóa phần tử ngoài top-layer, nên portal gắn vào dialog gần nhất nếu có.
            region.current?.closest("dialog") ?? document.body,
          )
        : null}
    </div>
  );
}

export interface SaveWordButtonProps {
  word: string;
  /** Câu chứa từ, dùng để chọn đúng nghĩa khi lưu. */
  context: string;
}

/**
 * Nút lưu một từ đã biết trước (ví dụ từ mới trong gợi ý sửa câu), không cần bôi đen.
 * Mở cùng bảng lưu với WordSaver và LexicalIssuesPanel.
 */
export function SaveWordButton({ word, context }: SaveWordButtonProps) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={anchor}
        type="button"
        className={styles.saveWord}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <BookmarkPlus size={14} aria-hidden="true" />
        <span lang="en">{word}</span>
        <span className="ds-visually-hidden"> — lưu vào sổ tay từ vựng</span>
      </button>
      {open
        ? createPortal(
            <div className={styles.layer}>
              <div className={styles.shade} onClick={() => setOpen(false)} />
              <SavePanel pick={{ word, context, x: 0, y: 0 }} onClose={() => setOpen(false)} />
            </div>,
            anchor.current?.closest("dialog") ?? document.body,
          )
        : null}
    </>
  );
}
