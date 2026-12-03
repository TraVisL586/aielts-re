import { BookOpenCheck, Compass, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Mascot, useMascotPhase } from "../../../brand";
import { Button, ClayButton, Field, GlassSurface, Input } from "../../../design-system";
import { loginHref } from "../../auth";
import { DictionaryPanel } from "../DictionaryPanel";
import { VOCABULARY_MASCOT_MAP } from "../mascotPhase";
import styles from "./VocabularyHome.module.css";

export interface GuestHomeProps {
  initialQuery?: string;
  onQuerySubmitted?: (word: string) => void;
}

/** Trang Từ vựng cho khách: được tra từ điển tiếng Anh công khai ngay, đăng nhập để lưu và ôn SM-2. */
export function GuestHome({ initialQuery = "", onQuerySubmitted }: GuestHomeProps) {
  const [draftWord, setDraftWord] = useState(initialQuery);
  const [submittedWord, setSubmittedWord] = useState(initialQuery.trim());
  const mascot = useMascotPhase(VOCABULARY_MASCOT_MAP, submittedWord ? "settled" : "welcome", "guest-home");

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const cleaned = draftWord.trim();
    if (!cleaned) return;
    setSubmittedWord(cleaned);
    onQuerySubmitted?.(cleaned);
  }

  const nextTarget = submittedWord ? `/vocabulary?q=${encodeURIComponent(submittedWord)}` : "/vocabulary";

  return (
    <div className={styles.guestStack}>
      <GlassSurface as="section" tier="card" radius="xl" padding="lg" className={styles.guestHero}>
        <div className={styles.heroBody}>
          <div className={styles.heroCopy}>
            <span className={styles.eyebrow}>TỪ VỰNG NGỮ CẢNH &amp; SM-2</span>
            <h2>Tra từ điển công khai ngay, không cần tài khoản</h2>
            <p>
              Xem định nghĩa tiếng Anh, IPA, câu ví dụ từ nguồn mở Wiktionary. Khi muốn soạn nghĩa tiếng Việt, lưu thẻ
              hoặc ôn tập ngắt quãng SM-2, hãy đăng nhập.
            </p>
          </div>
          <div className={styles.heroMascot}>
            <Mascot state={mascot} size={88} decorative />
          </div>
        </div>

        <form className={styles.lookupForm} onSubmit={handleSubmit} role="search" aria-label="Tra từ điển công khai">
          <div className={styles.lookupField}>
            <Field label="Tra từ tiếng Anh">
              <Input
                aria-label="Tra từ tiếng Anh"
                placeholder="Ví dụ: mitigate, resilient, ubiquitous…"
                value={draftWord}
                onChange={(event) => setDraftWord(event.target.value)}
              />
            </Field>
          </div>
          <div className={styles.lookupSubmit}>
            <ClayButton type="submit" disabled={!draftWord.trim()}>
              Tra từ
            </ClayButton>
          </div>
        </form>

        <div className={styles.heroActions}>
          <Button to={loginHref(nextTarget)}>Đăng nhập để lưu &amp; ôn từ vựng</Button>
        </div>
      </GlassSurface>

      {submittedWord ? (
        <DictionaryPanel key={submittedWord} mode="guest" word={submittedWord} onSaved={async () => {}} />
      ) : null}

      <section className={styles.guestFeatures} aria-label="Cách hoạt động">
        <GlassSurface tier="panel" radius="lg" padding="md" className={styles.featureCard}>
          <Compass size={20} aria-hidden="true" />
          <h3>1. Tra nghĩa theo ngữ cảnh</h3>
          <p>Xem nghĩa tiếng Anh và ví dụ kèm nguồn Wiktionary công khai trước khi quyết định học.</p>
        </GlassSurface>
        <GlassSurface tier="panel" radius="lg" padding="md" className={styles.featureCard}>
          <BookOpenCheck size={20} aria-hidden="true" />
          <h3>2. Lưu điều bạn tự chọn</h3>
          <p>Tài khoản học viên giữ sổ tay riêng và câu ví dụ trích từ chính bài viết của bạn.</p>
        </GlassSurface>
        <GlassSurface tier="panel" radius="lg" padding="md" className={styles.featureCard}>
          <Sparkles size={20} aria-hidden="true" />
          <h3>3. Ôn ngắt quãng SM-2</h3>
          <p>Nhắc lại đúng lúc sắp quên; tiến độ từ vựng luôn tách biệt khỏi ước lượng band IELTS.</p>
        </GlassSurface>
      </section>
    </div>
  );
}
