import { ArrowLeft, ArrowRight, CheckCircle2, ChevronDown, Pause, Play, Plus, Volume2 } from "lucide-react";
import { Mascot, useMascotPhase } from "../../brand";
import {
  Button,
  ChoiceChip,
  ClayButton,
  EmptyState,
  Field,
  GlassSurface,
  IconButton,
  Input,
  Select,
  SourceAttribution,
  StatusBadge,
  Textarea,
} from "../../design-system";
import type { Card, DictionaryLookup, InstantResult, Sense } from "../../services/vocabularyService";
import { VOCABULARY_MASCOT_MAP } from "./mascotPhase";
import { MeaningPreview } from "./MeaningPreview";
import styles from "./VocabularyDetail.module.css";
import { day, dueLabel, localDay, topics } from "./vocabularyPresentation";

const ISSUE_LABELS: Record<string, string> = {
  spelling: "Chính tả",
  word_form: "Dạng từ",
  collocation: "Cụm từ",
  word_choice: "Chọn từ",
  register: "Văn phong",
  imprecise: "Chưa sát nghĩa",
  cliche: "Sáo mòn",
};

function RelationGraph({ sense }: { sense: Sense }) {
  const [synonym] = sense.synonyms;
  const [antonym] = sense.antonyms;
  if (!synonym && !antonym) return null;
  return (
    <svg
      className={styles.relationGraph}
      viewBox="0 0 660 160"
      role="img"
      aria-label={`Mạng từ liên quan của ${sense.word}`}
    >
      {synonym ? <path d="M180 90 L260 90" className={styles.graphEdge} /> : null}
      {antonym ? <path d="M400 90 L480 90" className={styles.graphEdge} /> : null}
      <rect x="250" y="60" width="160" height="60" rx="14" className={styles.graphCenterRect} />
      <text x="330" y="96" textAnchor="middle" fontSize="16" className={styles.graphText}>
        {sense.word}
      </text>
      {synonym ? (
        <>
          <rect x="10" y="60" width="180" height="60" rx="14" className={styles.graphSynRect} />
          <text x="100" y="40" textAnchor="middle" fontSize="12" className={styles.graphLabel}>
            Gần nghĩa trong ngữ cảnh
          </text>
          <text x="100" y="96" textAnchor="middle" fontSize="14" className={styles.graphText}>
            {synonym}
          </text>
        </>
      ) : null}
      {antonym ? (
        <>
          <rect x="470" y="60" width="180" height="60" rx="14" className={styles.graphAntRect} />
          <text x="560" y="40" textAnchor="middle" fontSize="12" className={styles.graphLabel}>
            Trái nghĩa
          </text>
          <text x="560" y="96" textAnchor="middle" fontSize="14" className={styles.graphText}>
            {antonym}
          </text>
        </>
      ) : null}
    </svg>
  );
}

function SensePicker({ sense, senses, onPick }: { sense: Sense; senses: Sense[]; onPick: (id: string) => void }) {
  const sameWord = senses.filter((s) => s.word === sense.word);
  const entries = [...new Set(sameWord.map((s) => s.entry_id))];
  const related = sameWord.filter((s) => s.entry_id === sense.entry_id);
  return (
    <>
      {entries.length > 1 ? (
        <div className={styles.tabs} role="group" aria-label="Các mục từ khác nhau">
          {entries.map((entry) => {
            const first = sameWord.find((s) => s.entry_id === entry)!;
            return (
              <ChoiceChip key={entry} pressed={entry === sense.entry_id} onClick={() => onPick(first.sense_id)}>
                {sense.word}: {first.definition_vi}
              </ChoiceChip>
            );
          })}
        </div>
      ) : null}
      {related.length > 1 ? (
        <ul className={styles.senseList} aria-label="Các nét nghĩa của mục từ này">
          {related.map((s) => (
            <li key={s.sense_id}>
              <button
                type="button"
                className={styles.senseBtn}
                aria-current={s.sense_id === sense.sense_id ? "true" : undefined}
                onClick={() => onPick(s.sense_id)}
              >
                <span>{s.definition_vi}</span>
                <StatusBadge tone="neutral">{topics[s.topic] || s.topic}</StatusBadge>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

export interface VocabularyDetailProps {
  sense: Sense | undefined;
  senses: Sense[];
  saved: Card | undefined;
  justSaved: Card | null;
  sourceContext: string;
  safeReturn: string | null;
  fromSummary: boolean;
  sessionId?: string;
  homeView: string;
  dictionary: DictionaryLookup | null;
  audioStatus: string;
  accent: string;
  busy: boolean;
  savingPending: boolean;
  instant: boolean;
  instantAnswer: string;
  instantResult: InstantResult | null;
  note: string;
  onGo: (next: string, id?: string, sid?: string, from?: string) => void;
  onGoHomeToday: () => void;
  onSpeak: (word: string) => void;
  onAccentChange: (accent: string) => void;
  onSave: () => void;
  onToggleInstant: () => void;
  onInstantAnswerChange: (value: string) => void;
  onInstantCheck: () => void;
  onNoteChange: (value: string) => void;
  onManage: (card: Card, action: string) => void;
  onRequestDelete: (card: Card) => void;
  onOpenReport: (senseId: string) => void;
  onNotice: (text: string) => void;
}

export function VocabularyDetail({
  sense,
  senses,
  saved,
  justSaved,
  sourceContext,
  safeReturn,
  fromSummary,
  sessionId,
  homeView,
  dictionary,
  audioStatus,
  accent,
  busy,
  savingPending,
  instant,
  instantAnswer,
  instantResult,
  note,
  onGo,
  onGoHomeToday,
  onSpeak,
  onAccentChange,
  onSave,
  onToggleInstant,
  onInstantAnswerChange,
  onInstantCheck,
  onNoteChange,
  onManage,
  onRequestDelete,
  onOpenReport,
  onNotice,
}: VocabularyDetailProps) {
  const saveMascot = useMascotPhase(
    VOCABULARY_MASCOT_MAP,
    justSaved?.sense_id === sense?.sense_id ? "saved" : "ready",
    justSaved?.card_id,
  );

  if (!sense) {
    return (
      <EmptyState
        title="Chưa tìm thấy nghĩa này"
        description="Có thể nghĩa này chưa nằm trong kho hiện tại hoặc đã được xóa khỏi sổ tay."
        action={
          <Button variant="secondary" onClick={() => onGo("home")}>
            Về sổ tay
          </Button>
        }
      />
    );
  }

  return (
    <>
      <div className={styles.topActions}>
        {fromSummary ? (
          <Button
            variant="ghost"
            size="sm"
            iconStart={<ArrowLeft size={16} />}
            onClick={() => onGo("summary", undefined, sessionId)}
          >
            Về tổng kết
          </Button>
        ) : (
          <Button variant="ghost" size="sm" iconStart={<ArrowLeft size={16} />} onClick={() => onGo("home")}>
            {homeView === "today" ? "Về ôn hôm nay" : "Về sổ tay"}
          </Button>
        )}
        {safeReturn ? (
          <Button variant="secondary" size="sm" to={safeReturn}>
            Quay về bài làm
          </Button>
        ) : null}
      </div>

      <div className={styles.grid}>
        <GlassSurface as="section" tier="solid" padding="lg" radius="xl" className={styles.card}>
          <SensePicker
            sense={sense}
            senses={senses}
            onPick={(id) => onGo("detail", id, sessionId, fromSummary ? "summary" : undefined)}
          />
          <div className={styles.meta}>
            <StatusBadge tone="info">{topics[sense.topic] || sense.topic}</StatusBadge>
            {saved?.is_leech ? <StatusBadge tone="warning">Hay nhầm</StatusBadge> : null}
            {saved?.issue_type ? (
              <StatusBadge tone="neutral">
                Lỗi Writing: {ISSUE_LABELS[saved.issue_type] || saved.issue_type}
              </StatusBadge>
            ) : null}
          </div>
          <MeaningPreview
            {...sense}
            tools={
              <>
                <IconButton
                  label="Nghe từ"
                  icon={<Volume2 size={20} />}
                  variant="secondary"
                  size="sm"
                  disabled={audioStatus === "loading"}
                  onClick={() => onSpeak(sense.word)}
                />
                <Select
                  aria-label="Giọng đọc"
                  size="sm"
                  value={accent}
                  onChange={(e) => onAccentChange(e.target.value)}
                >
                  <option value="en-GB">UK</option>
                  <option value="en-US">US</option>
                </Select>
              </>
            }
          />
          {sourceContext ? (
            <blockquote className={styles.context}>
              <small>NGỮ CẢNH TỪ BÀI LÀM</small>
              <p>{sourceContext}</p>
              <span>
                {sense.suggested
                  ? "Nghĩa này được gợi ý theo câu của bạn. Bạn vẫn có thể chọn nghĩa khác."
                  : "Hệ thống chưa chắc nghĩa nào khớp. Hãy đối chiếu với câu của bạn trước khi lưu."}
              </span>
            </blockquote>
          ) : saved?.source_context ? (
            <blockquote className={styles.context}>
              <small>CÂU NGUỒN CỦA THẺ</small>
              <p>{saved.source_context}</p>
            </blockquote>
          ) : null}

          <details className={styles.more}>
            <summary>
              Khám phá cách dùng và từ liên quan <ChevronDown size={16} aria-hidden="true" />
            </summary>
            <div className={styles.moreBody}>
              <p>
                CEFR: {sense.cefr || "chưa có nguồn xác minh"} · IPA:{" "}
                {sense.ipa_uk || sense.ipa_us || dictionary?.ipa || "chưa có nguồn xác minh"}.
              </p>
              <SourceAttribution
                source="Wiktionary"
                license={sense.attribution?.license}
                href={sense.attribution?.url}
              />
              <p>Nút nghe ưu tiên bản thu từ điển; từ chưa có bản thu sẽ dùng giọng đọc của thiết bị.</p>
              {dictionary && dictionary.entries.length > 0 ? (
                <div className={styles.dictExtra}>
                  <strong>Trong từ điển</strong>
                  <ul>
                    {dictionary.entries.slice(0, 3).map((entry) => (
                      <li key={entry.definition_en}>
                        <small>{entry.pos}</small> {entry.definition_en}
                      </li>
                    ))}
                  </ul>
                  <SourceAttribution
                    source="Wiktionary"
                    license={dictionary.source?.license}
                    href={dictionary.source?.url}
                  />
                </div>
              ) : null}
              {sense.family.length > 0 ? (
                <p>Họ từ: {sense.family.join(", ")}. Từ cùng họ không tự thay thế nhau trong câu.</p>
              ) : null}
              <RelationGraph sense={sense} />
              {sense.synonyms.length + sense.antonyms.length > 0 ? (
                <>
                  <dl className={styles.relationList}>
                    {[
                      ["Đồng nghĩa gần", sense.synonyms],
                      ["Trái nghĩa", sense.antonyms],
                    ]
                      .filter(([, words]) => words.length > 0)
                      .map(([title, words]) => (
                        <div key={String(title)}>
                          <dt>{title}</dt>
                          <dd>
                            {(words as string[]).map((w) => (
                              <Button
                                key={w}
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  const item = senses.find((x) => x.word === w);
                                  if (item) onGo("detail", item.sense_id);
                                  else onNotice("Chưa có mục giải thích riêng cho từ này.");
                                }}
                              >
                                {w}
                              </Button>
                            ))}
                          </dd>
                        </div>
                      ))}
                  </dl>
                  <p>Quan hệ từ phụ thuộc ngữ cảnh; không mặc định mọi từ liên quan là đáp án tương đương.</p>
                </>
              ) : null}
              <p className={styles.muted}>Nguồn: {sense.source}</p>
              <div>
                <Button variant="ghost" size="sm" onClick={() => onOpenReport(sense.sense_id)}>
                  Báo nghĩa hoặc ví dụ không phù hợp
                </Button>
              </div>
            </div>
          </details>
        </GlassSurface>

        <GlassSurface as="aside" tier="panel" padding="lg" radius="xl" className={styles.savePanel}>
          <Mascot state={saveMascot} size={56} decorative />
          <h2>{saved ? "Một nghĩa đã thuộc sổ tay" : "Chọn điều bạn muốn nhớ"}</h2>
          <p className={styles.muted}>
            {saved
              ? `Lịch tiếp theo: ${day(saved.due_date)}. ${saved.paused ? "Thẻ đang tạm ngưng." : ""}`
              : "Chỉ nghĩa đang xem được lưu. Các nghĩa khác không tự vào lịch ôn."}
          </p>
          {saved?.is_leech ? (
            <p className={styles.leechNote} role="status">
              Thẻ hay nhầm ({saved.fail_count ?? 3} lần chưa khớp): thử đọc kỹ ví dụ và đặt một câu ngắn trước khi ôn
              lại.
            </p>
          ) : null}

          {saved ? (
            <>
              <p className={styles.savedSchedule} role="status">
                <CheckCircle2 size={17} aria-hidden="true" />
                <span>Đã lưu nghĩa này</span>
              </p>
              {safeReturn ? (
                <ClayButton to={safeReturn} iconEnd={<ArrowRight size={16} aria-hidden="true" />}>
                  Tiếp tục bài làm
                </ClayButton>
              ) : (
                <ClayButton onClick={onGoHomeToday} iconEnd={<ArrowRight size={16} aria-hidden="true" />}>
                  Về ôn hôm nay
                </ClayButton>
              )}
              <details className={styles.more}>
                <summary>Ghi chú và quản lý thẻ</summary>
                <div className={styles.manage}>
                  <Field label="Ghi chú của bạn">
                    <Textarea value={note} onChange={(e) => onNoteChange(e.target.value)} maxLength={2000} autoResize />
                  </Field>
                  <Button
                    variant="secondary"
                    disabled={busy || note === saved.note}
                    onClick={() => onManage(saved, "note")}
                  >
                    Lưu ghi chú
                  </Button>
                  <Button
                    variant="secondary"
                    iconStart={saved.paused ? <Play size={15} /> : <Pause size={15} />}
                    disabled={busy}
                    onClick={() => onManage(saved, saved.paused ? "resume" : "pause")}
                  >
                    {saved.paused ? "Khôi phục lịch ôn" : "Tạm ngưng ôn nghĩa này"}
                  </Button>
                  <Button variant="danger" disabled={busy} onClick={() => onRequestDelete(saved)}>
                    Xóa khỏi sổ tay
                  </Button>
                </div>
              </details>
            </>
          ) : (
            <>
              <ClayButton
                loading={savingPending}
                disabled={busy}
                iconStart={<Plus size={17} aria-hidden="true" />}
                onClick={onSave}
              >
                {savingPending ? "Đang lưu…" : "Lưu nghĩa này"}
              </ClayButton>
              <Button variant="ghost" size="sm" onClick={onToggleInstant}>
                Thử nhớ nhanh · tùy chọn
              </Button>
              {instant ? (
                <div className={styles.instant}>
                  {instantResult ? (
                    <p role="status">
                      {instantResult.message} Từ cần nhớ: <strong lang="en">{instantResult.expected}</strong>.
                    </p>
                  ) : (
                    <>
                      <p>Không nhìn lại từ phía trên: gõ từ ứng với nghĩa “{sense.definition_vi}”.</p>
                      <Field label="Đáp án kiểm tra nhanh">
                        <Input
                          value={instantAnswer}
                          onChange={(e) => onInstantAnswerChange(e.target.value)}
                          lang="en"
                        />
                      </Field>
                      <Button variant="secondary" disabled={busy || !instantAnswer.trim()} onClick={onInstantCheck}>
                        Thử trả lời
                      </Button>
                    </>
                  )}
                </div>
              ) : null}
              <small className={styles.muted}>
                {instantResult?.applies_on_save
                  ? `Nếu lưu nghĩa này, lần ôn đầu dự kiến: ${dueLabel(instantResult.projected_due)}. Chưa lưu thì kết quả không tạo thẻ.`
                  : `Kiểm tra nhanh có thể bỏ qua. Lần ôn đầu nếu lưu: ${dueLabel(localDay())}.`}
              </small>
            </>
          )}
        </GlassSurface>
      </div>
    </>
  );
}
