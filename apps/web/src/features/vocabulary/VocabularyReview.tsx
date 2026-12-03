import { ArrowRight, Check, Lightbulb, Volume2, X } from "lucide-react";
import { useEffect, useRef, useState, type RefObject } from "react";
import { Mascot, useMascotPhase } from "../../brand";
import {
  Button,
  Chip,
  ClayButton,
  EmptyState,
  Field,
  GlassSurface,
  Input,
  ProgressBar,
  Select,
  StatusBadge,
  useMotion,
} from "../../design-system";
import type { Feedback, Session } from "../../services/vocabularyService";
import { VOCABULARY_MASCOT_MAP, type VocabularyPhase } from "./mascotPhase";
import { Highlight } from "./MeaningPreview";
import styles from "./VocabularyReview.module.css";
import { day, labels, modeNames, topics } from "./vocabularyPresentation";

export interface VocabularyReviewProps {
  session: Session;
  feedback: Feedback | null;
  answer: string;
  clarification: string;
  busy: boolean;
  retry: boolean;
  audioStatus: string;
  accent: string;
  input: RefObject<HTMLInputElement>;
  onAnswer: (value: string) => void;
  onSubmit: (action?: string, mode?: string) => void;
  onStop: () => void;
  onNext: () => void;
  onSummary: () => void;
  onReport: (feedback: Feedback) => void;
  onSpeak: (word: string) => void;
  onAccent: (accent: string) => void;
}

export function VocabularyReview({
  session,
  feedback,
  answer,
  clarification,
  busy,
  retry,
  audioStatus,
  accent,
  input,
  onAnswer,
  onSubmit,
  onStop,
  onNext,
  onSummary,
  onReport,
  onSpeak,
  onAccent,
}: VocabularyReviewProps) {
  const ch = session.challenge;
  const { reduced } = useMotion();
  const nextButton = useRef<HTMLButtonElement>(null);
  const revealButton = useRef<HTMLButtonElement>(null);
  const selfAssessment = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const [keyboardInset, setKeyboardInset] = useState(0);

  const mascotPhase: VocabularyPhase = feedback
    ? feedback.grade < 3
      ? "encourage"
      : feedback.label === "correct"
        ? "correct"
        : "encourage"
    : busy
      ? ch?.mode === "sentence"
        ? "thinking"
        : "searching"
      : "ready";
  const mascot = useMascotPhase(
    VOCABULARY_MASCOT_MAP,
    mascotPhase,
    feedback?.event_id ?? (busy ? `busy:${ch?.challenge_id ?? ""}` : undefined),
  );

  useEffect(() => {
    if (feedback) nextButton.current?.focus({ preventScroll: true });
    else if (ch?.mode === "recognition") {
      if (ch.revealed) selfAssessment.current?.focus({ preventScroll: true });
      else revealButton.current?.focus({ preventScroll: true });
    }
  }, [feedback?.event_id, ch?.challenge_id, ch?.revealed, feedback, ch?.mode]);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const syncViewport = () => {
      const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      setKeyboardInset(inset > 80 ? inset : 0);
      if (inset > 80 && document.activeElement === input.current) {
        actionsRef.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      }
    };
    syncViewport();
    vv.addEventListener("resize", syncViewport);
    vv.addEventListener("scroll", syncViewport);
    return () => {
      vv.removeEventListener("resize", syncViewport);
      vv.removeEventListener("scroll", syncViewport);
    };
  }, [input, ch?.challenge_id]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || busy || retry || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (
        target &&
        (["INPUT", "TEXTAREA", "SELECT", "OPTION"].includes(target.tagName) ||
          target.isContentEditable ||
          target.closest("dialog, [role='dialog']"))
      ) {
        return;
      }
      if (feedback) {
        if (event.key === "Enter") {
          if (target?.closest("a, summary") || (target?.tagName === "BUTTON" && target !== nextButton.current)) {
            return;
          }
          event.preventDefault();
          onNext();
        }
        return;
      }
      if (!ch) return;
      const lower = event.key.toLowerCase();
      if (lower === "h" && !ch.hinted && ch.mode !== "recognition") {
        event.preventDefault();
        onSubmit("hint");
        return;
      }
      if (lower === "r" && ch.mode === "audio") {
        event.preventDefault();
        onSpeak(ch.speech_text || "");
        return;
      }
      if (ch.mode === "recognition") {
        if (!ch.revealed && (event.key === " " || event.key === "Enter")) {
          if (target?.closest("a, summary") || (target?.tagName === "BUTTON" && target !== revealButton.current)) {
            return;
          }
          event.preventDefault();
          onSubmit("reveal");
        } else if (ch.revealed && event.key === "1") {
          event.preventDefault();
          onSubmit("forgot");
        } else if (ch.revealed && event.key === "2") {
          event.preventDefault();
          onSubmit("remembered");
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    busy,
    retry,
    feedback,
    ch?.challenge_id,
    ch?.mode,
    ch?.revealed,
    ch?.hinted,
    ch?.speech_text,
    ch,
    onNext,
    onSubmit,
    onSpeak,
  ]);

  const collocations = feedback ? (feedback.collocations || []).filter(Boolean) : [];
  const feedbackWordLower = feedback?.word.toLowerCase() || "";
  const familyAndForms = feedback
    ? Array.from(new Set([...(feedback.family || []), ...(feedback.forms || [])])).filter(
        (item) => item && item.toLowerCase() !== feedbackWordLower,
      )
    : [];

  return (
    <div className={styles.wrap} style={keyboardInset ? { paddingBottom: `${keyboardInset + 16}px` } : undefined}>
      <div className={styles.top}>
        <span className={styles.counter}>
          Câu {feedback ? session.cursor : Math.min(session.cursor + 1, session.total)}/{session.total} · Đã lưu{" "}
          {session.results.length} lượt
        </span>
        {session.status === "active" ? (
          <Button variant="ghost" size="sm" iconEnd={<X size={16} />} disabled={busy} onClick={onStop}>
            Kết thúc sớm
          </Button>
        ) : null}
      </div>

      <ProgressBar value={session.cursor} max={Math.max(1, session.total)} label="Tiến độ buổi ôn" />

      {feedback ? (
        <GlassSurface
          as="section"
          tier="solid"
          padding="lg"
          radius="xl"
          className={styles.question}
          aria-label="Phản hồi câu trả lời"
        >
          <div className={styles.feedbackHeader}>
            <Mascot state={mascot} size={56} decorative />
            <div className={styles.feedbackMeta}>
              <div>
                <StatusBadge tone={feedback.grade < 3 ? "warning" : "success"}>
                  {labels[feedback.label] || feedback.label}
                </StatusBadge>
              </div>
              <p className={styles.muted}>
                {!feedback.automatic
                  ? "Đây là kết quả bạn tự đánh giá."
                  : feedback.label === "assisted"
                    ? "Bạn đã dùng gợi ý trong lượt này."
                    : "Kết quả của lượt vừa làm"}
              </p>
            </div>
          </div>

          <h2 className={styles.prompt} lang="en">
            {feedback.expected}
          </h2>
          <p role="status">{feedback.message}</p>
          <p className={styles.definition}>
            {feedback.definition_vi}
            {feedback.pos ? <span className={styles.muted}> · {feedback.pos}</span> : null}
          </p>
          <div className={styles.example} lang="en">
            <Highlight text={feedback.example} target={feedback.target} />
          </div>

          {collocations.length > 0 || familyAndForms.length > 0 ? (
            <div className={styles.postMeta} role="region" aria-label="Mở rộng sau khi trả lời">
              {collocations.length > 0 ? (
                <div className={styles.postGroup}>
                  <small>Cụm từ đi kèm</small>
                  <div className={styles.chips} lang="en">
                    {collocations.map((item) => (
                      <Chip key={item} tone="info">
                        {item}
                      </Chip>
                    ))}
                  </div>
                </div>
              ) : null}
              {familyAndForms.length > 0 ? (
                <div className={styles.postGroup}>
                  <small>Họ từ &amp; biến thể</small>
                  <div className={styles.chips} lang="en">
                    {familyAndForms.map((item) => (
                      <Chip key={item} tone="neutral">
                        {item}
                      </Chip>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className={styles.savedSchedule}>
            <Check size={17} aria-hidden="true" />
            <span>Đã lưu · Ôn lại ngày {day(feedback.due_date)}</span>
          </div>

          {feedback.is_leech ? (
            <p className={styles.leechNote} role="status">
              Thẻ này đã nhầm {feedback.fail_count ?? 3} lần liên tiếp — hãy xem kỹ ví dụ bên trên trước khi chuyển câu
              tiếp theo.
            </p>
          ) : null}

          <div>
            <ClayButton ref={nextButton} onClick={onNext} iconEnd={<ArrowRight size={16} aria-hidden="true" />}>
              {session.status === "active" ? "Câu tiếp theo" : "Xem tổng kết"}
            </ClayButton>
          </div>
          <p className={styles.shortcut}>Phím tắt: Enter — câu tiếp theo</p>

          <details className={styles.reportMore}>
            <summary>Báo đáp án có vấn đề</summary>
            <div className={styles.reportBody}>
              <p className={styles.muted}>Vấn đề được lưu để nhóm rà soát; kết quả đã lưu không tự thay đổi.</p>
              <Button variant="ghost" size="sm" onClick={() => onReport(feedback)} disabled={!feedback.sense_id}>
                Báo vấn đề
              </Button>
            </div>
          </details>
        </GlassSurface>
      ) : ch ? (
        <GlassSurface as="section" tier="solid" padding="lg" radius="xl" className={styles.question} aria-busy={busy}>
          <div className={styles.questionTop}>
            <div className={styles.badges}>
              <StatusBadge tone="info">
                {topics[ch.topic] || ch.topic} · {modeNames[ch.mode]}
              </StatusBadge>
              {ch.context_source === "learner_writing" ? (
                <StatusBadge tone="ai">Ngữ cảnh từ bài viết của bạn</StatusBadge>
              ) : null}
              {ch.is_leech ? <StatusBadge tone="warning">Hay nhầm</StatusBadge> : null}
            </div>
            <details className={styles.options}>
              <summary>Tùy chọn buổi ôn</summary>
              <div className={styles.optionsBody}>
                <Field label="Đổi dạng bài">
                  <Select
                    aria-label="Đổi dạng bài"
                    size="sm"
                    value={ch.mode}
                    disabled={busy || retry}
                    onChange={(e) => onSubmit("switch", e.target.value)}
                  >
                    {Object.entries(modeNames).map(([value, name]) => (
                      <option key={value} value={value}>
                        {name}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            </details>
          </div>

          <h2 className={styles.prompt}>{ch.prompt}</h2>
          {ch.cue ? <p className={styles.muted}>Trong cụm: {ch.cue}</p> : null}
          {clarification ? (
            <div className={styles.hint} role="status">
              <Lightbulb size={16} aria-hidden="true" />
              <span>{clarification}</span>
            </div>
          ) : null}

          {ch.mode === "audio" ? (
            <div className={styles.audioBox}>
              <div className={styles.audioControls}>
                <Button
                  variant="secondary"
                  iconStart={<Volume2 size={18} />}
                  disabled={audioStatus === "loading"}
                  onClick={() => onSpeak(ch.speech_text || "")}
                >
                  {audioStatus === "loading"
                    ? "Đang mở âm thanh…"
                    : audioStatus === "playing"
                      ? "Nghe lại từ"
                      : "Nghe từ cần viết"}
                </Button>
                <Select
                  aria-label="Giọng đọc bài nghe"
                  size="sm"
                  value={accent}
                  onChange={(e) => onAccent(e.target.value)}
                >
                  <option value="en-GB">UK</option>
                  <option value="en-US">US</option>
                </Select>
              </div>
              <p className={styles.muted} role="status">
                {audioStatus === "unavailable"
                  ? "Chưa phát được. Bạn có thể thử lại hoặc đổi dạng bài, không tính sai."
                  : "Không nghe được? Hãy đổi dạng bài ở trên; câu này không bị tính sai."}
              </p>
            </div>
          ) : null}

          {ch.mode === "recognition" ? (
            <>
              <div className={styles.flipScene}>
                <div
                  className={styles.flipCard}
                  data-flipped={ch.revealed ? "true" : "false"}
                  data-reduced={reduced ? "true" : undefined}
                >
                  <div
                    className={styles.flipFace}
                    hidden={reduced && ch.revealed}
                    aria-hidden={ch.revealed || undefined}
                  >
                    <p className={styles.muted}>
                      Hãy nhớ nghĩa và cách dùng trước khi lật thẻ. Kết quả này là tự đánh giá.
                    </p>
                    <div>
                      <ClayButton
                        ref={revealButton}
                        disabled={busy || retry || ch.revealed}
                        onClick={() => onSubmit("reveal")}
                      >
                        Lật thẻ xem nghĩa
                      </ClayButton>
                    </div>
                  </div>
                  {ch.revealed ? (
                    <div className={`${styles.flipFace} ${styles.flipBack}`}>
                      <p className={styles.definition}>{ch.solution}</p>
                      <div
                        ref={selfAssessment}
                        className={styles.actions}
                        role="group"
                        aria-label="Tự đánh giá mức nhớ"
                        tabIndex={-1}
                      >
                        <Button variant="secondary" disabled={busy || retry} onClick={() => onSubmit("forgot")}>
                          Chưa nhớ
                        </Button>
                        <ClayButton disabled={busy || retry} onClick={() => onSubmit("remembered")}>
                          Tôi đã nhớ
                        </ClayButton>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
              {retry ? (
                <div>
                  <Button variant="secondary" disabled={busy} onClick={() => onSubmit("retry")}>
                    Thử gửi lại
                  </Button>
                </div>
              ) : null}
            </>
          ) : (
            <form
              className={styles.form}
              onSubmit={(e) => {
                e.preventDefault();
                onSubmit(retry ? "retry" : "answer");
              }}
            >
              <Field label="Câu trả lời của bạn">
                <Input
                  ref={input}
                  maxLength={2000}
                  aria-label="Câu trả lời của bạn"
                  placeholder={ch.mode === "sentence" ? "Viết một câu tiếng Anh…" : "Gõ từ tiếng Anh…"}
                  value={answer}
                  onChange={(e) => onAnswer(e.target.value)}
                  onFocus={() => {
                    const vv = window.visualViewport;
                    if (vv && vv.height < window.innerHeight - 80) {
                      window.setTimeout(() => {
                        actionsRef.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
                      }, 60);
                    }
                  }}
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  disabled={busy || retry}
                  lang="en"
                />
              </Field>
              {ch.hinted ? (
                <div className={styles.hint} role="status">
                  <Lightbulb size={16} aria-hidden="true" />
                  <span>{ch.hint}</span>
                </div>
              ) : null}
              <div ref={actionsRef} className={styles.actions}>
                <Button
                  type="button"
                  variant="ghost"
                  iconStart={<Lightbulb size={16} />}
                  disabled={busy || retry || ch.hinted}
                  onClick={() => onSubmit("hint")}
                >
                  Gợi ý
                </Button>
                <Button type="button" variant="secondary" disabled={busy || retry} onClick={() => onSubmit("forgot")}>
                  Không nhớ
                </Button>
                <ClayButton
                  type="submit"
                  loading={busy}
                  disabled={busy || (!retry && !answer.trim())}
                  iconEnd={<ArrowRight size={16} aria-hidden="true" />}
                >
                  {busy
                    ? ch.mode === "sentence"
                      ? "Đang kiểm tra cách dùng…"
                      : "Đang lưu…"
                    : retry
                      ? "Thử gửi lại"
                      : "Kiểm tra"}
                </ClayButton>
              </div>
            </form>
          )}

          {busy ? (
            <div className={styles.waitingStatus} role="status">
              <Mascot state={mascot} size={56} decorative />
              <span>
                {ch.mode === "sentence"
                  ? "Đang kiểm tra nghĩa và cách dùng trong câu. Lịch chưa được xác nhận."
                  : "Đang đối chiếu và lưu kết quả…"}
              </span>
            </div>
          ) : null}

          <p className={styles.helpRow}>
            <span>Chỉ kết quả đã lưu mới được tính.</span>
            <Button type="button" variant="ghost" size="sm" disabled={busy || retry} onClick={() => onSubmit("skip")}>
              Bỏ qua câu này, không tính
            </Button>
          </p>
          <p className={styles.shortcut}>
            {ch.mode === "recognition"
              ? ch.revealed
                ? "Phím tắt: 1 — Chưa nhớ · 2 — Tôi đã nhớ"
                : "Phím tắt: Space / Enter — Lật thẻ"
              : ch.mode === "audio"
                ? "Phím tắt: H — Gợi ý · R — Nghe lại"
                : "Phím tắt: H — Gợi ý · Enter — Kiểm tra"}
          </p>
        </GlassSurface>
      ) : (
        <EmptyState
          title="Buổi ôn đã kết thúc"
          description="Xem lại kết quả đã lưu và lịch ôn tiếp theo của từng thẻ."
          action={
            <ClayButton onClick={onSummary} iconEnd={<ArrowRight size={16} aria-hidden="true" />}>
              Xem tổng kết
            </ClayButton>
          }
        />
      )}
    </div>
  );
}
