import { BookMarked, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Mascot, useMascotPhase } from "../../brand";
import {
  Button,
  ClayButton,
  compliance,
  GlassSurface,
  IconButton,
  SourceAttribution,
  StatusBadge,
} from "../../design-system";
import {
  vocabApi,
  VocabularyError,
  type Card,
  type DictionaryDraft,
  type DictionaryLookup,
  type Sense,
} from "../../services/vocabularyService";
import { loginHref } from "../auth";
import { CustomSenseForm } from "./CustomSenseForm";
import styles from "./DictionaryPanel.module.css";
import { VOCABULARY_MASCOT_MAP, type VocabularyPhase } from "./mascotPhase";
import { MeaningPreview } from "./MeaningPreview";
import { useVocabularyAudio } from "./useVocabularyAudio";
import { dueLabel } from "./vocabularyPresentation";

const WAIT_AFTER_TYPING = 400;

export interface DictionaryPanelProps {
  word: string;
  context?: string;
  mode?: "guest" | "learner";
  primary?: boolean;
  onSaved: (sense: Sense, outcome?: "saved" | "duplicate") => Promise<void>;
  onPreview?: (sense: Sense) => void;
  onContinue?: () => void;
  onAvailableWordChange?: (word: string | null) => void;
}

/**
 * Tra từ điển cho từ ngoài kho đã rà.
 * - Ở chế độ `guest`: chỉ tra đọc công khai (tiếng Anh, phát âm, nguồn), mọi nút lưu chuyển sang /login.
 * - Ở chế độ `learner`: cho phép soạn nháp, chỉnh sửa và lưu idempotent vào sổ tay.
 */
export function DictionaryPanel({
  word,
  context = "",
  mode = "learner",
  primary = false,
  onSaved,
  onPreview,
  onContinue,
  onAvailableWordChange,
}: DictionaryPanelProps) {
  const NextAction = primary ? ClayButton : Button;
  const [lookup, setLookup] = useState<DictionaryLookup | null>(null);
  const [chosen, setChosen] = useState<DictionaryDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [savedDue, setSavedDue] = useState("");
  const [duplicate, setDuplicate] = useState(false);
  const revision = useRef(0);
  const saveRequest = useRef<string | null>(null);
  const audioPlayback = useVocabularyAudio(word, "en-GB", setError);

  const isGuest = mode === "guest";

  useEffect(() => {
    let current = true;
    revision.current += 1;
    setLookup(null);
    setChosen(null);
    setError("");
    setEditing(false);
    setSaved(false);
    setDuplicate(false);
    setSavedDue("");
    setBusy(false);
    saveRequest.current = null;
    onAvailableWordChange?.(null);
    const timer = window.setTimeout(() => {
      vocabApi<DictionaryLookup>("/dictionary?q=" + encodeURIComponent(word), undefined, {
        silentUnauthorized: true,
      })
        .then((result) => {
          if (!current) return;
          setLookup(result);
          onAvailableWordChange?.(result.entries.length ? word : null);
        })
        .catch((err: Error) => {
          if (current) setError(err.message);
        });
    }, WAIT_AFTER_TYPING);
    return () => {
      current = false;
      revision.current += 1;
      window.clearTimeout(timer);
    };
  }, [word, context, onAvailableWordChange]);

  async function act(operation: () => Promise<void>) {
    if (busy) return;
    const version = revision.current;
    setBusy(true);
    setError("");
    try {
      await operation();
    } catch (err) {
      if (version === revision.current) setError((err as Error).message);
    } finally {
      if (version === revision.current) setBusy(false);
    }
  }

  const choose = (index: number) =>
    act(async () => {
      const version = revision.current;
      saveRequest.current = null;
      const result = await vocabApi<DictionaryDraft>("/draft", {
        word: lookup?.word,
        sense: index,
        ...(context ? { context } : {}),
      });
      if (version === revision.current) setChosen(result);
    });

  const save = () =>
    act(async () => {
      const version = revision.current;
      const sense = await vocabApi<Sense>("/catalog/custom", chosen?.draft);
      if (version !== revision.current) return;
      saveRequest.current ??= crypto.randomUUID();
      let card: Card | undefined;
      let alreadySaved = false;
      try {
        card = await vocabApi<Card>("/add", {
          sense_id: sense.sense_id,
          request_id: saveRequest.current,
          ...(context ? { source_context: context } : {}),
        });
      } catch (err) {
        if (!(err instanceof VocabularyError) || err.code !== "DUPLICATE_CARD") throw err;
        alreadySaved = true;
      }
      if (version !== revision.current) return;
      setSaved(true);
      setDuplicate(alreadySaved);
      setSavedDue(card?.due_date || "");
      saveRequest.current = null;
      setChosen(null);
      try {
        await onSaved(sense, alreadySaved ? "duplicate" : "saved");
      } catch {
        if (version === revision.current) {
          setError("Nghĩa đã được lưu. Chưa cập nhật được danh sách; hãy tải lại sổ tay để đối chiếu.");
        }
      }
    });

  const audio = lookup?.audio_uk || lookup?.audio_us;
  const phase: VocabularyPhase =
    audioPlayback.status === "playing"
      ? "listening"
      : !lookup && !error
        ? "searching"
        : busy && !chosen
          ? "thinking"
          : saved
            ? duplicate
              ? "ready"
              : "saved"
            : error
              ? "error"
              : "ready";
  const mascot = useMascotPhase(VOCABULARY_MASCOT_MAP, phase, `${word}:${saved ? 1 : 0}:${duplicate ? 1 : 0}`);

  return (
    <GlassSurface as="section" tier="solid" padding="lg" radius="xl" className={styles.dictionary} aria-label="Từ điển">
      <div className={styles.header}>
        <h3 className={styles.title}>
          <BookMarked size={18} aria-hidden="true" />
          <span>Từ điển: {lookup?.word || word}</span>
          {lookup?.ipa ? <small className={styles.ipa}>{lookup.ipa}</small> : null}
        </h3>
        {audio ? (
          <IconButton
            label="Nghe bản thu từ điển"
            icon={<Volume2 size={18} />}
            variant="secondary"
            size="sm"
            disabled={audioPlayback.status === "loading"}
            onClick={() => void audioPlayback.speak(lookup?.word || word)}
          />
        ) : null}
      </div>

      {audioPlayback.status === "playing" ? (
        <div className={styles.waitingStatus} role="status">
          <Mascot state={mascot} size={56} decorative />
          <span>Đang phát cách đọc của từ.</span>
        </div>
      ) : null}

      {!lookup && !error ? (
        <div className={styles.waitingStatus} role="status">
          <Mascot state={mascot} size={56} decorative />
          <span>Đang tra từ điển…</span>
        </div>
      ) : null}

      {lookup?.corrected_from ? (
        <p className={styles.status} role="status">
          Không có “{lookup.corrected_from}”. Đang hiện kết quả cho “{lookup.word}”.
        </p>
      ) : null}

      {!lookup?.corrected_from && lookup?.lemma_suggestion ? (
        <p className={styles.status} role="status">
          Đang hiện dạng gốc “{lookup.word}” cho từ bạn tra.
        </p>
      ) : null}

      {lookup && !lookup.entries.length ? (
        <p className={styles.status}>
          {isGuest
            ? "Từ điển công khai chưa có mục từ này."
            : "Từ điển chưa có từ này hoặc chưa kết nối được. Bạn có thể tự soạn nghĩa."}
        </p>
      ) : null}

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      {saved ? (
        <div className={styles.notice} role="status">
          <Mascot state={mascot} size={56} decorative />
          <span>
            {duplicate ? "Nghĩa này đã có trong sổ tay; không tạo thêm thẻ." : "Nghĩa đã được lưu vào sổ tay."}
            {savedDue ? ` Lần ôn đầu: ${dueLabel(savedDue)}.` : ""} Bạn có thể tiếp tục khám phá hoặc mở Ôn hôm nay.
          </span>
        </div>
      ) : null}

      {saved && !chosen && onContinue ? (
        <div>
          <NextAction onClick={onContinue}>Về ôn hôm nay</NextAction>
        </div>
      ) : null}

      {chosen && editing ? (
        <CustomSenseForm
          word={chosen.draft.word}
          context={context}
          initialDraft={chosen.draft}
          primary={primary}
          onCancel={() => setEditing(false)}
          onCreated={(sense) => {
            setEditing(false);
            setChosen(null);
            onPreview?.(sense);
          }}
        />
      ) : chosen ? (
        <div className={styles.choice}>
          {context ? (
            <blockquote className={styles.context}>
              <small>NGỮ CẢNH CỦA BẠN</small>
              <p>{context}</p>
            </blockquote>
          ) : null}
          <MeaningPreview
            {...chosen.draft}
            definition_vi={chosen.draft.definition_vi || "AI đang bận nên chưa có nghĩa tiếng Việt."}
            collocations={chosen.draft.collocation ? [chosen.draft.collocation] : []}
          />
          <small className={styles.unreviewed}>
            Nghĩa tiếng Việt do AI soạn, chưa được rà soát. ({compliance.AI_DRAFT_UNREVIEWED})
          </small>
          <div className={styles.actions}>
            {chosen.incomplete && onPreview ? (
              <NextAction disabled={busy} onClick={() => setEditing(true)}>
                Bổ sung hoặc sửa nghĩa
              </NextAction>
            ) : null}
            {!chosen.incomplete ? (
              <NextAction disabled={busy} onClick={() => void save()}>
                {busy ? "Đang lưu…" : "Lưu nghĩa này"}
              </NextAction>
            ) : null}
            {!chosen.incomplete && onPreview ? (
              <Button variant="secondary" disabled={busy} onClick={() => setEditing(true)}>
                Bổ sung hoặc sửa nghĩa
              </Button>
            ) : null}
            <Button variant="ghost" disabled={busy} onClick={() => setChosen(null)}>
              Chọn nghĩa khác
            </Button>
          </div>
        </div>
      ) : lookup?.entries.length ? (
        <ol className={styles.entries}>
          {lookup.entries.map((entry, index) => (
            <li key={`${entry.pos}-${entry.definition_en}`} className={styles.entry}>
              <div className={styles.entryText}>
                <div>
                  <StatusBadge tone="neutral">{entry.pos}</StatusBadge>
                </div>
                <p className={styles.entryDef} lang="en">
                  {entry.definition_en}
                </p>
                {entry.example ? (
                  <p className={styles.entryExample} lang="en">
                    {entry.example}
                  </p>
                ) : null}
              </div>
              {isGuest ? (
                <Button
                  variant="secondary"
                  size="sm"
                  to={loginHref(`/vocabulary?q=${encodeURIComponent(lookup.word)}`)}
                >
                  Đăng nhập để lưu
                </Button>
              ) : (
                <Button variant="secondary" size="sm" disabled={busy} onClick={() => void choose(index)}>
                  {busy ? "Đang soạn…" : "Học nghĩa này"}
                </Button>
              )}
            </li>
          ))}
        </ol>
      ) : null}

      {busy && !chosen ? (
        <div role="status" className={styles.waitingStatus}>
          <Mascot state={mascot} size={56} decorative />
          <span>Đang chuẩn bị nghĩa và ví dụ để bạn xem trước…</span>
        </div>
      ) : null}

      <SourceAttribution source="Wiktionary" license={lookup?.source?.license} href={lookup?.source?.url} />
    </GlassSurface>
  );
}
