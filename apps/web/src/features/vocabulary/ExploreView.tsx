import { ArrowRight, Check, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  Button,
  ChoiceChip,
  EmptyState,
  Field,
  GlassSurface,
  Input,
  Select,
  StatusBadge,
  WorkspaceScroll,
  useInitialStagger,
} from "../../design-system";
import type { Card, Sense } from "../../services/vocabularyService";
import { CoachPanel } from "./CoachPanel";
import { CustomSenseForm } from "./CustomSenseForm";
import { DictionaryPanel } from "./DictionaryPanel";
import styles from "./ExploreView.module.css";
import { useFocusStablePrimary } from "./useFocusStablePrimary";
import { matchesSenseQuery, topics } from "./vocabularyPresentation";

const isWordQuery = (text: string) => /^[A-Za-z][A-Za-z -]{2,63}$/.test(text.trim());

export interface ExploreViewProps {
  query: string;
  topic: string;
  pickedWord: string;
  sourceContext: string;
  senses: Sense[];
  cards: Card[];
  topicWords: { word: string; topic: string }[];
  customOpen: boolean;
  onQueryChange: (value: string) => void;
  onTopicChange: (value: string) => void;
  onPickWord: (word: string) => void;
  onToggleCustom: () => void;
  onSenseCreated: (sense: Sense) => void;
  onSenseSaved: (sense: Sense, outcome?: "saved" | "duplicate") => Promise<void>;
  onCoachFinished: () => Promise<void>;
  onSelectDetail: (senseId: string) => void;
  onContinueToday: () => void;
}

/** Khám phá nghĩa theo ngữ cảnh, tra từ điển, nhờ AI Coach đề xuất hoặc tự soạn thẻ mới. */
export function ExploreView({
  query,
  topic,
  pickedWord,
  sourceContext,
  senses,
  cards,
  topicWords,
  customOpen,
  onQueryChange,
  onTopicChange,
  onPickWord,
  onToggleCustom,
  onSenseCreated,
  onSenseSaved,
  onCoachFinished,
  onSelectDetail,
  onContinueToday,
}: ExploreViewProps) {
  const dictionarySection = useRef<HTMLDivElement>(null);
  const [availableWord, setAvailableWord] = useState<string | null>(null);

  useEffect(() => {
    if (pickedWord) {
      dictionarySection.current?.scrollIntoView?.({ block: "start", behavior: "auto" });
    }
  }, [pickedWord]);

  const visibleSenses = senses.filter((s) => matchesSenseQuery(s, query) && (!topic || s.topic === topic));
  const staggerGrid = useInitialStagger(`${query.trim()}|${topic}`, visibleSenses.length > 0);
  const exactInBank = senses.some((s) => s.word.toLowerCase() === query.trim().toLowerCase());
  const dictionaryWord = pickedWord || (isWordQuery(query) && !exactInBank ? query.trim() : "");
  const { primary: coachIsPrimary, focusProps: coachFocusProps } = useFocusStablePrimary(
    availableWord !== dictionaryWord,
  );
  const suggestedWords = topicWords
    .filter((w) => !topic || w.topic === topic)
    .filter((w) => !senses.some((s) => s.word === w.word))
    .slice(0, 24);

  return (
    <GlassSurface
      as="section"
      tier="panel"
      radius="xl"
      padding="lg"
      className={styles.panel}
      aria-label="Khám phá từ vựng"
    >
      <div className={styles.sectionHeading}>
        <div>
          <span className={styles.eyebrow}>THÊM ĐIỀU HỮU ÍCH</span>
          <h2>Tìm một nghĩa đáng học</h2>
          <p className={styles.muted}>Tra từ bạn gặp trong bài làm hoặc chọn một chủ đề để bắt đầu.</p>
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
            onChange={(event) => {
              onQueryChange(event.target.value);
              onPickWord("");
            }}
          />
        </Field>
        <Field label="Chủ đề">
          <Select
            aria-label="Lọc chủ đề"
            value={topic}
            onChange={(event) => {
              onTopicChange(event.target.value);
              onPickWord("");
            }}
          >
            <option value="">Tất cả chủ đề</option>
            {Object.entries(topics).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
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

      {sourceContext ? (
        <blockquote className={styles.context}>
          <small>NGỮ CẢNH TỪ BÀI LÀM</small>
          <p lang="en">{sourceContext}</p>
          <span>Chọn nghĩa khớp với câu này. Chưa nghĩa nào được tự động lưu.</span>
        </blockquote>
      ) : null}

      <div {...coachFocusProps}>
        <CoachPanel
          query={query}
          context={sourceContext}
          topic={topic}
          primary={!customOpen && coachIsPrimary}
          onFinished={onCoachFinished}
        />
      </div>

      {dictionaryWord ? (
        <div ref={dictionarySection} className={styles.dictionaryAnchor}>
          <DictionaryPanel
            key={dictionaryWord}
            mode="learner"
            primary={!customOpen && !coachIsPrimary}
            word={dictionaryWord}
            context={sourceContext}
            onPreview={onSenseCreated}
            onContinue={onContinueToday}
            onSaved={onSenseSaved}
            onAvailableWordChange={setAvailableWord}
          />
        </div>
      ) : null}

      <div className={styles.sectionHeading}>
        <h3>{query ? "Nghĩa có trong kho" : topic ? `Từ về ${topics[topic] || topic}` : "Một vài nghĩa để bắt đầu"}</h3>
        <span className={styles.muted}>{visibleSenses.length} nghĩa</span>
      </div>

      {visibleSenses.length > 0 ? (
        <WorkspaceScroll label="Nghĩa trong kho từ" scrollKey="vocab-explore" className={styles.gridWrap}>
          <div className={`${styles.grid} ${staggerGrid ? "ds-stagger" : ""}`}>
            {visibleSenses.map((sense) => {
              const isSaved = cards.some((card) => card.sense_id === sense.sense_id);
              return (
                <button
                  key={sense.sense_id}
                  type="button"
                  className={styles.senseTile}
                  onClick={() => onSelectDetail(sense.sense_id)}
                >
                  <div className={styles.tileTop}>
                    <StatusBadge tone="neutral">{topics[sense.topic] || sense.topic}</StatusBadge>
                    {sense.suggested ? <StatusBadge tone="ai">Gợi ý theo câu</StatusBadge> : null}
                  </div>
                  <h3 lang="en">
                    {sense.word} <small>{sense.pos}</small>
                  </h3>
                  <p>{sense.definition_vi}</p>
                  <span className={styles.tileFoot}>
                    {isSaved ? (
                      <>
                        <Check size={14} aria-hidden="true" /> Đã lưu
                      </>
                    ) : (
                      <>
                        Xem nghĩa <ArrowRight size={14} aria-hidden="true" />
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </WorkspaceScroll>
      ) : (
        <EmptyState
          title="Chưa có từ này trong kho đã rà soát"
          description="Bạn có thể tra từ điển ở trên hoặc tự soạn nghĩa."
          action={
            <Button variant="secondary" iconStart={<Plus size={14} />} onClick={onToggleCustom}>
              Tự soạn nghĩa
            </Button>
          }
        />
      )}

      {suggestedWords.length > 0 ? (
        <div className={styles.topicWords}>
          <h3>Khám phá thêm theo chủ đề</h3>
          <p className={styles.muted}>Chọn một từ để tra nghĩa. Danh sách do Nhóm 11 chọn.</p>
          <div className={styles.chipList}>
            {suggestedWords.map((w) => (
              <ChoiceChip
                key={w.word}
                pressed={pickedWord === w.word}
                onClick={() => {
                  onPickWord(w.word);
                  onQueryChange(w.word);
                }}
              >
                {w.word}
              </ChoiceChip>
            ))}
          </div>
        </div>
      ) : null}

      <details className={styles.more}>
        <summary>Về nguồn nội dung</summary>
        <p>
          Kho mẫu có {senses.filter((s) => s.license !== "learner-authored").length} nét nghĩa do nhóm biên soạn. Kết
          quả từ điển ghi nguồn riêng; nghĩa tiếng Việt do AI soạn cần được kiểm tra lại. CEFR và IPA chỉ hiển thị khi
          có dữ liệu.
        </p>
      </details>
    </GlassSurface>
  );
}
