import { Quote } from "lucide-react";
import type { KeyboardEvent, ReactNode } from "react";
import { cx } from "../../internal/cx";
import { Button } from "../../primitives/Button/Button";
import styles from "./Evidence.module.css";

export interface HighlightSpan {
  id: string;
  /** Offset UTF-16 (khớp String.prototype.slice) trên đúng bản bài đã nộp. */
  start: number;
  end: number;
  /** Nhãn chữ hiển thị cạnh vùng tô sáng, ví dụ "TR 1". */
  label: string;
}

export interface EvidenceHighlightProps {
  /** Bài làm/transcript đúng như đã nộp; không trim, không chuẩn hóa xuống dòng. */
  text: string;
  spans: ReadonlyArray<HighlightSpan>;
  activeId?: string | null;
  onSelect?: (id: string) => void;
  label: string;
  /** Tiền tố id của vùng tô sáng; EvidenceQuote dùng `${idPrefix}-${span.id}` để cuộn tới. */
  idPrefix: string;
  lang?: string;
  className?: string;
}

/** Vùng hợp lệ, sắp theo vị trí; vùng chồng lên vùng trước bị cắt phần trùng để không vỡ văn bản. */
export function normalizeSpans(text: string, spans: ReadonlyArray<HighlightSpan>): HighlightSpan[] {
  const valid = spans
    .filter(
      (s) =>
        Number.isInteger(s.start) && Number.isInteger(s.end) && s.start >= 0 && s.end <= text.length && s.start < s.end,
    )
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const out: HighlightSpan[] = [];
  let cursor = 0;
  for (const span of valid) {
    const start = Math.max(span.start, cursor);
    if (start >= span.end) continue;
    out.push({ ...span, start });
    cursor = span.end;
  }
  return out;
}

/** Bài làm với vùng tô sáng theo dẫn chứng; mỗi vùng có nhãn chữ và bấm được để tới trích dẫn tương ứng. */
export function EvidenceHighlight({
  text,
  spans,
  activeId,
  onSelect,
  label,
  idPrefix,
  lang,
  className,
}: EvidenceHighlightProps) {
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const span of normalizeSpans(text, spans)) {
    if (span.start > cursor) parts.push(text.slice(cursor, span.start));
    const content = text.slice(span.start, span.end);
    // Chính <mark> bấm được (role="button"): <button> luôn là inline-block nên câu dài bị tách khỏi dòng văn.
    const interactive = onSelect
      ? {
          role: "button" as const,
          tabIndex: 0,
          "aria-label": `${span.label}: ${content}`,
          onClick: () => onSelect(span.id),
          onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onSelect(span.id);
            }
          },
        }
      : {};
    parts.push(
      <mark
        key={span.id}
        id={`${idPrefix}-${span.id}`}
        className={styles.mark}
        data-active={span.id === activeId ? "true" : undefined}
        {...interactive}
      >
        {content}
        <span className={styles.tag} aria-hidden={onSelect ? "true" : undefined}>
          {span.label}
        </span>
      </mark>,
    );
    cursor = span.end;
  }
  if (cursor < text.length) parts.push(text.slice(cursor));

  return (
    <div className={cx(styles.text, className)} role="region" aria-label={label} lang={lang}>
      {parts}
    </div>
  );
}

export interface EvidenceQuoteProps {
  id: string;
  /** Nhãn tiêu chí/thứ tự, ví dụ "TR 1". */
  label: string;
  quote: string;
  rationale?: ReactNode;
  active?: boolean;
  onLocate?: () => void;
  lang?: string;
  className?: string;
}

/** Trích nguyên văn đã được verifier xác nhận, kèm lý do và nút tới vị trí trong bài. */
export function EvidenceQuote({ id, label, quote, rationale, active, onLocate, lang, className }: EvidenceQuoteProps) {
  return (
    <figure id={id} className={cx(styles.quote, className)} data-active={active ? "true" : undefined} tabIndex={-1}>
      <figcaption className={styles.quoteLabel}>
        <Quote size={14} aria-hidden="true" />
        {label}
      </figcaption>
      <blockquote className={styles.quoteText} lang={lang}>
        {quote}
      </blockquote>
      {rationale ? <p className={styles.rationale}>{rationale}</p> : null}
      {onLocate ? (
        <Button variant="ghost" size="sm" onClick={onLocate}>
          Xem trong bài
        </Button>
      ) : null}
    </figure>
  );
}
