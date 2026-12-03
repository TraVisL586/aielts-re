import { ArrowRight, BookOpen, Pause, Play, Plus, Trash2 } from "lucide-react";
import { Mascot, useMascotPhase } from "../../brand";
import {
  Button,
  EmptyState,
  Field,
  GlassSurface,
  IconButton,
  Input,
  Select,
  StatusBadge,
  WorkspaceScroll,
  useInitialStagger,
} from "../../design-system";
import type { Card, Sense } from "../../services/vocabularyService";
import { CustomSenseForm } from "./CustomSenseForm";
import { VOCABULARY_MASCOT_MAP } from "./mascotPhase";
import styles from "./NotebookView.module.css";
import { cardState, day, matchesSenseQuery, topics } from "./vocabularyPresentation";

const isWordQuery = (text: string) => /^[A-Za-z][A-Za-z -]{2,63}$/.test(text.trim());

export type NotebookFilter = "" | "due" | "paused" | "leech" | "upcoming" | "issue";

export interface NotebookViewProps {
  cards: Card[];
  query: string;
  topic: string;
  cardFilter: string;
  sourceContext: string;
  customOpen: boolean;
  busy: boolean;
  onQueryChange: (value: string) => void;
  onTopicChange: (value: string) => void;
  onFilterChange: (value: string) => void;
  onToggleCustom: () => void;
  onSenseCreated: (sense: Sense) => void;
  onSelectDetail: (senseId: string) => void;
  onManageCard: (card: Card, action: "pause" | "resume") => void;
  onRequestDelete: (card: Card) => void;
  onOpenExplore: (word?: string) => void;
  onClearFilters: () => void;
}

/** Danh sách thẻ trong sổ tay với tìm kiếm, lọc trạng thái và thao tác nhanh từng thẻ. */
export function NotebookView({
  cards,
  query,
  topic,
  cardFilter,
  sourceContext,
  customOpen,
  busy,
  onQueryChange,
  onTopicChange,
  onFilterChange,
  onToggleCustom,
  onSenseCreated,
  onSelectDetail,
  onManageCard,
  onRequestDelete,
  onOpenExplore,
  onClearFilters,
}: NotebookViewProps) {
  const visibleCards = cards.filter((card) => {
    if (!matchesSenseQuery(card.sense, query)) return false;
    if (topic && card.sense.topic !== topic) return false;
    if (!cardFilter) return true;
    if (cardFilter === "leech") return Boolean(card.is_leech);
    if (cardFilter === "issue") return Boolean(card.issue_type);
    return cardState(card) === cardFilter;
  });

  const hasFilters = Boolean(query.trim() || topic || cardFilter);
  const staggerList = useInitialStagger(`${query.trim()}|${topic}|${cardFilter}`, visibleCards.length > 0);
  const emptyMascot = useMascotPhase(
    VOCABULARY_MASCOT_MAP,
    visibleCards.length === 0 ? "welcome" : "ready",
    hasFilters ? "empty-filtered" : "empty-new",
  );

  return (
    <GlassSurface
      as="section"
      tier="panel"
      radius="xl"
      padding="lg"
      className={styles.panel}
      aria-label="Sổ tay của tôi"
    >
      <div className={styles.sectionHeading}>
        <div>
          <span className={styles.eyebrow}>ĐIỀU BẠN MUỐN NHỚ</span>
          <h2>Sổ tay của tôi</h2>
          <p className={styles.muted}>Xem cách dùng, ghi chú và lịch ôn của từng nghĩa.</p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          iconStart={<Plus size={16} />}
          aria-expanded={customOpen}
          onClick={onToggleCustom}
        >
          Tự soạn nghĩa
        </Button>
      </div>

      <div className={styles.filters}>
        <Field label="Tìm từ hoặc nghĩa">
          <Input
            aria-label="Tìm từ hoặc nghĩa"
            placeholder="Tìm một từ hoặc nghĩa tiếng Việt…"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
          />
        </Field>
        <Field label="Chủ đề">
          <Select aria-label="Lọc chủ đề" value={topic} onChange={(event) => onTopicChange(event.target.value)}>
            <option value="">Tất cả chủ đề</option>
            {Object.entries(topics).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Trạng thái">
          <Select
            aria-label="Lọc trạng thái"
            value={cardFilter}
            onChange={(event) => onFilterChange(event.target.value)}
          >
            <option value="">Mọi trạng thái</option>
            <option value="due">Đến hạn</option>
            <option value="leech">Hay nhầm</option>
            <option value="issue">Từ lỗi bài viết</option>
            <option value="upcoming">Chưa đến hạn</option>
            <option value="paused">Đang tạm ngưng</option>
          </Select>
        </Field>
      </div>

      {customOpen ? (
        <CustomSenseForm
          word={query.length <= 64 ? query : ""}
          context={sourceContext}
          onCancel={onToggleCustom}
          onCreated={onSenseCreated}
        />
      ) : null}

      {visibleCards.length > 0 ? (
        <WorkspaceScroll label="Danh sách thẻ trong sổ tay" scrollKey="vocab-notebook" className={styles.listWrap}>
          <div className={`${styles.list} ${staggerList ? "ds-stagger" : ""}`}>
            {visibleCards.map((card) => {
              const state = cardState(card);
              return (
                <div key={card.card_id} className={styles.row}>
                  <button type="button" className={styles.rowMain} onClick={() => onSelectDetail(card.sense_id)}>
                    <span className={styles.wordIcon} aria-hidden="true">
                      <BookOpen size={18} />
                    </span>
                    <span className={styles.grow}>
                      <strong className={styles.wordTitle} lang="en">
                        {card.sense.word} <small>{card.sense.pos}</small>
                      </strong>
                      <span className={styles.meaning}>{card.sense.definition_vi}</span>
                    </span>
                  </button>
                  <div className={styles.rowMeta}>
                    {card.is_leech ? <StatusBadge tone="warning">Hay nhầm</StatusBadge> : null}
                    <StatusBadge tone={state === "due" ? "info" : state === "paused" ? "neutral" : "success"}>
                      {state === "paused" ? "Đang tạm ngưng" : state === "due" ? "Đến hạn" : `Ôn ${day(card.due_date)}`}
                    </StatusBadge>
                    <IconButton
                      label={card.paused ? `Bật lại ${card.sense.word}` : `Tạm ngưng ${card.sense.word}`}
                      icon={card.paused ? <Play size={16} /> : <Pause size={16} />}
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => onManageCard(card, card.paused ? "resume" : "pause")}
                    />
                    <IconButton
                      label={`Xóa thẻ ${card.sense.word}`}
                      icon={<Trash2 size={16} />}
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => onRequestDelete(card)}
                    />
                    <IconButton
                      label={`Chi tiết ${card.sense.word}`}
                      icon={<ArrowRight size={16} />}
                      variant="secondary"
                      size="sm"
                      onClick={() => onSelectDetail(card.sense_id)}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </WorkspaceScroll>
      ) : (
        <EmptyState
          illustration={<Mascot state={emptyMascot} size={88} decorative />}
          title={hasFilters ? "Chưa tìm thấy thẻ phù hợp" : "Sổ tay đang chờ nghĩa đầu tiên"}
          description="Chỉ nghĩa bạn chọn lưu mới vào lịch ôn."
          action={
            hasFilters ? (
              <Button variant="secondary" onClick={onClearFilters}>
                Xóa bộ lọc
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => onOpenExplore()}>
                Khám phá từ
              </Button>
            )
          }
          secondaryAction={
            isWordQuery(query) ? (
              <Button variant="ghost" onClick={() => onOpenExplore(query.trim())}>
                Tra “{query.trim()}” trong từ điển
              </Button>
            ) : hasFilters ? (
              <Button variant="ghost" onClick={() => onOpenExplore()}>
                Khám phá từ
              </Button>
            ) : undefined
          }
        />
      )}
    </GlassSurface>
  );
}
