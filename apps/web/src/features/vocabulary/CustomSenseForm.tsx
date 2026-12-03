import { useRef, useState } from "react";
import { Mascot, useMascotPhase } from "../../brand";
import { Button, ClayButton, Field, GlassSurface, Input, Select, Textarea } from "../../design-system";
import { vocabApi, type Sense } from "../../services/vocabularyService";
import styles from "./CustomSenseForm.module.css";
import { VOCABULARY_MASCOT_MAP } from "./mascotPhase";

const WORD_PATTERN = "[A-Za-z]+(?:(?: |-)[A-Za-z]+)*";
const VALID_WORD = /^[A-Za-z]+(?:[ -][A-Za-z]+)*$/;

const EMPTY_FIELDS = {
  word: "",
  pos: "noun",
  definition_en: "",
  definition_vi: "",
  example: "",
  collocation: "",
  topic: "Society",
};
type FormField = keyof typeof EMPTY_FIELDS;

export interface CustomSenseFormProps {
  word: string;
  context?: string;
  initialDraft?: Record<string, string>;
  primary?: boolean;
  onCreated: (sense: Sense) => void;
  onCancel: () => void;
}

export function CustomSenseForm({
  word,
  context = "",
  initialDraft,
  primary = true,
  onCreated,
  onCancel,
}: CustomSenseFormProps) {
  const SubmitButton = primary ? ClayButton : Button;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [wordError, setWordError] = useState("");
  const [values, setValues] = useState(() => ({
    ...EMPTY_FIELDS,
    word,
    ...initialDraft,
  }));
  const [hasSuggestion, setHasSuggestion] = useState(Boolean(initialDraft));
  const [note, setNote] = useState("");
  const edited = useRef(new Set<FormField>());
  const form = useRef<HTMLFormElement>(null);
  const mascot = useMascotPhase(VOCABULARY_MASCOT_MAP, busy ? "thinking" : "ready", "custom-sense");

  function change(field: FormField, value: string) {
    edited.current.add(field);
    if (field === "word") setWordError("");
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function suggest() {
    const value = values.word.trim();
    if (!VALID_WORD.test(value)) {
      const msg = "Nhập từ hoặc cụm từ tiếng Anh, chỉ gồm chữ cái, khoảng trắng hoặc dấu gạch nối giữa các từ.";
      setWordError(msg);
      setError(msg);
      form.current?.querySelector<HTMLInputElement>('[name="word"]')?.focus();
      return;
    }
    setBusy(true);
    setError("");
    setWordError("");
    try {
      const result = await vocabApi<{
        draft: Record<string, string>;
        incomplete?: boolean;
        corrected_from?: string;
      }>("/draft", { word: value, context });
      setValues((current) => {
        const next = { ...current };
        for (const field of Object.keys(EMPTY_FIELDS) as FormField[]) {
          if (
            (!current[field].trim() || (!edited.current.has(field) && ["word", "pos", "topic"].includes(field))) &&
            typeof result.draft[field] === "string"
          ) {
            next[field] = result.draft[field];
          }
        }
        return next;
      });
      setHasSuggestion(true);
      setNote(
        [
          result.corrected_from
            ? `Từ điển gợi ý “${result.draft.word}” thay cho “${result.corrected_from}”. Hãy đối chiếu mục từ trước khi lưu.`
            : "",
          result.incomplete ? "AI đang bận nên mới điền phần từ điển. Hãy tự nhập nghĩa tiếng Việt và cụm từ." : "",
        ]
          .filter(Boolean)
          .join(" "),
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <GlassSurface as="section" tier="solid" padding="lg" radius="xl" className={styles.panel}>
      <h2>Soạn một nghĩa của riêng bạn</h2>
      <p className={styles.intro}>
        Dùng định nghĩa và ví dụ tự viết hoặc nguồn được phép. Đây là bản xem trước, chưa vào lịch ôn cho tới khi bạn
        chọn lưu. Nội dung này chưa được chuyên gia rà soát.
      </p>
      <form
        ref={form}
        className={styles.form}
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          setWordError("");
          if (!VALID_WORD.test(values.word.trim())) {
            const msg = "Từ hoặc cụm từ tiếng Anh chỉ gồm chữ cái, khoảng trắng hoặc dấu gạch nối giữa các từ.";
            setWordError(msg);
            setError(msg);
            form.current?.querySelector<HTMLInputElement>('[name="word"]')?.focus();
            return;
          }
          if (!e.currentTarget.reportValidity()) return;
          setBusy(true);
          const data = { ...values, word: values.word.trim() };
          try {
            onCreated(await vocabApi<Sense>("/catalog/custom", data));
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className={styles.row}>
          <Field label="Từ / cụm từ tiếng Anh" error={wordError || undefined} required>
            <Input
              name="word"
              disabled={busy}
              value={values.word}
              onChange={(e) => {
                e.currentTarget.setCustomValidity("");
                change("word", e.target.value);
              }}
              onInvalid={(e) => {
                if (e.currentTarget.validity.patternMismatch) {
                  e.currentTarget.setCustomValidity(
                    "Chỉ dùng chữ cái tiếng Anh, khoảng trắng hoặc dấu gạch nối giữa các từ.",
                  );
                }
              }}
              required
              maxLength={64}
              pattern={WORD_PATTERN}
              lang="en"
            />
          </Field>
          <Field label="Từ loại">
            <Select name="pos" value={values.pos} onChange={(e) => change("pos", e.target.value)} disabled={busy}>
              <option value="noun">Danh từ</option>
              <option value="verb">Động từ</option>
              <option value="adjective">Tính từ</option>
              <option value="adverb">Trạng từ</option>
              <option value="phrase">Cụm từ</option>
            </Select>
          </Field>
        </div>

        <div className={styles.assist}>
          <div className={styles.assistText}>
            <strong>Bạn có thể tự viết hoặc nhờ AI gợi ý</strong>
            <p>
              AI sẽ nhận từ và ngữ cảnh hiện tại để soạn bản nháp. Bạn vẫn chọn nghĩa và kiểm tra cách dùng trước khi
              lưu.
            </p>
          </div>
          <Button type="button" variant="secondary" disabled={busy} onClick={() => void suggest()}>
            {busy ? "Đang xử lý…" : "Nhờ AI gợi ý bản nháp"}
          </Button>
        </div>

        {busy ? (
          <div className={styles.waitingStatus} role="status">
            <Mascot state={mascot} size={56} decorative />
            <span>Đang chuẩn bị bản xem trước, chưa tạo thẻ ôn.</span>
          </div>
        ) : null}

        <Field label="Nghĩa tiếng Anh" required>
          <Input
            name="definition_en"
            disabled={busy}
            value={values.definition_en}
            onChange={(e) => change("definition_en", e.target.value)}
            required
            minLength={5}
            maxLength={512}
            lang="en"
          />
        </Field>
        <Field label="Nghĩa tiếng Việt" required>
          <Input
            name="definition_vi"
            disabled={busy}
            value={values.definition_vi}
            onChange={(e) => change("definition_vi", e.target.value)}
            required
            minLength={2}
            maxLength={512}
          />
        </Field>
        <Field label="Ví dụ chứa nguyên từ / cụm từ trên" required>
          <Textarea
            name="example"
            disabled={busy}
            value={values.example}
            onChange={(e) => change("example", e.target.value)}
            required
            minLength={10}
            maxLength={1000}
            placeholder="Ví dụ: Good public transport can reduce congestion."
            autoResize
            lang="en"
          />
        </Field>
        <div className={styles.row}>
          <Field label="Một cụm kết hợp từ" required>
            <Input
              name="collocation"
              disabled={busy}
              value={values.collocation}
              onChange={(e) => change("collocation", e.target.value)}
              required
              minLength={2}
              maxLength={200}
              placeholder="reduce congestion"
              lang="en"
            />
          </Field>
          <Field label="Chủ đề">
            <Select name="topic" value={values.topic} onChange={(e) => change("topic", e.target.value)} disabled={busy}>
              <option value="Society">Xã hội</option>
              <option value="Environment">Môi trường</option>
              <option value="Education">Giáo dục</option>
              <option value="Technology">Công nghệ</option>
              <option value="Finance">Tài chính</option>
            </Select>
          </Field>
        </div>

        {hasSuggestion ? (
          <p className={styles.statusNote} role="status">
            {note} Đã bổ sung gợi ý vào các mục còn trống; giữ nguyên nội dung bạn đã soạn. Hãy kiểm tra lại nghĩa và ví
            dụ trước khi xem/lưu. Giữ nguyên nghĩa tiếng Anh thì nguồn từ điển mới được ghi nhận.
          </p>
        ) : null}

        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}

        <div className={styles.actions}>
          <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
            Hủy
          </Button>
          <SubmitButton type="submit" disabled={busy}>
            {busy ? "Đang kiểm tra…" : "Tạo bản xem trước"}
          </SubmitButton>
        </div>
      </form>
    </GlassSurface>
  );
}
