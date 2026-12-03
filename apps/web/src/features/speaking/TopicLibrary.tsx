import { useEffect, useRef, useState } from "react";
import { Bookmark, History } from "lucide-react";
import {
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  EstimateLabel,
  Field,
  GlassSurface,
  IconButton,
  Input,
  LoadingState,
  SegmentedControl,
  Select,
  SourceAttribution,
  StatusBadge,
  formatBand,
  hasLicense,
  useInitialStagger,
} from "../../design-system";
import {
  speakingApi,
  type Part,
  type Question,
  type Topic,
  type TopicDetail,
  type TopicHistorySummary,
} from "../../services/speakingService";
import { bandStatus, examDate, examDuration, STATUS_LABELS } from "./history";
import { prepareExaminerAudio } from "./examinerAudio";
import styles from "./Speaking.module.css";

const FAVORITES_KEY = "aielts.speaking.favorites.v1";
const PAGE_SIZE = 24;
const PARTS = [
  { value: "1", label: "Part 1" },
  { value: "2", label: "Part 2" },
  { value: "3", label: "Part 3" },
] as const;

function readFavorites(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export type TopicLibraryProps = {
  topics: Topic[];
  loading: boolean;
  error: string;
  onRetry: () => void;
  targetBand: number | null;
  summaries?: TopicHistorySummary[];
  onHistory?: (topic: Topic, part: Part) => void;
};

function TopicSource({ topic }: { topic: Topic }) {
  return (
    <SourceAttribution
      source={topic.source_label || topic.source || topic.title}
      license={topic.license}
      author={topic.author}
    />
  );
}

export function TopicLibrary({
  topics,
  loading,
  error,
  onRetry,
  targetBand,
  summaries,
  onHistory,
  onPractice,
}: TopicLibraryProps & { onPractice: (topic: Topic, question: Question, partQuestions?: Question[]) => void }) {
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("");
  const [part, setPart] = useState<(typeof PARTS)[number]["value"]>("2");
  const [favorites, setFavorites] = useState(readFavorites);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Topic | null>(null);
  const [detail, setDetail] = useState<TopicDetail | null>(null);
  const [detailError, setDetailError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [storageNotice, setStorageNotice] = useState("");
  const [quickTopic, setQuickTopic] = useState<string | null>(null);
  const [quickError, setQuickError] = useState<{ id: string; message: string } | null>(null);
  const quickRequest = useRef<AbortController | null>(null);
  const libraryHeading = useRef<HTMLHeadingElement>(null);
  const pageFocus = useRef(false);
  const currentPart = Number(part) as Part;

  useEffect(() => () => quickRequest.current?.abort(), []);

  async function practiseNow(topic: Topic) {
    if (quickRequest.current) return;
    prepareExaminerAudio();
    const request = new AbortController();
    quickRequest.current = request;
    setQuickTopic(topic.id);
    setQuickError(null);
    try {
      const detail = await speakingApi.topicDetail(topic.id, request.signal);
      if (request.signal.aborted) return;
      if (!detail.source || !hasLicense(detail.license)) {
        throw new Error("Chủ đề chưa có đủ thông tin nguồn và giấy phép.");
      }
      const partQuestions = detail.questions.filter((item) => item.part === currentPart);
      if (!partQuestions.length) throw new Error("Chủ đề chưa có câu hỏi cho phần này.");
      onPractice(topic, partQuestions[0], partQuestions);
    } catch (cause) {
      if (!request.signal.aborted)
        setQuickError({ id: topic.id, message: cause instanceof Error ? cause.message : "Chưa tải được câu hỏi." });
    } finally {
      if (quickRequest.current === request) {
        quickRequest.current = null;
        if (!request.signal.aborted) setQuickTopic(null);
      }
    }
  }

  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    setDetail(null);
    setDetailError("");
    speakingApi.topicDetail(selected.id, controller.signal).then(
      (value) => {
        if (controller.signal.aborted) return;
        if (value.source && hasLicense(value.license)) setDetail(value);
        else setDetailError("Chủ đề chưa có đủ thông tin nguồn và giấy phép.");
      },
      () => {
        if (!controller.signal.aborted) setDetailError("Chưa tải được câu hỏi trong chủ đề.");
      },
    );
    return () => controller.abort();
  }, [selected, attempt]);

  const sources = new Map(
    topics.flatMap((topic) => (topic.source ? [[topic.source, topic.source_label ?? topic.source]] : [])),
  );
  const search = query.trim().toLocaleLowerCase();
  const filtered = topics.filter(
    (topic) =>
      (!source || topic.source === source) &&
      (!favoritesOnly || favorites.includes(topic.id)) &&
      `${topic.title} ${topic.id} ${topic.preview ?? ""} ${topic.source_label ?? ""}`
        .toLocaleLowerCase()
        .includes(search),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const savedCount = topics.filter((topic) => favorites.includes(topic.id)).length;
  useEffect(() => {
    if (pageFocus.current) {
      if (typeof libraryHeading.current?.scrollIntoView === "function") {
        const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
        libraryHeading.current.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
      }
      libraryHeading.current?.focus({ preventScroll: true });
    }
    pageFocus.current = false;
  }, [currentPage]);
  const questionPreview = detail?.questions.filter((question) => question.part === currentPart);
  const partPicker = (label: string) => (
    <SegmentedControl
      label={label}
      options={PARTS}
      value={part}
      onChange={(value) => {
        quickRequest.current?.abort();
        quickRequest.current = null;
        setQuickTopic(null);
        setQuickError(null);
        setPart(value);
      }}
    />
  );

  function toggleFavorite(id: string) {
    const next = favorites.includes(id) ? favorites.filter((value) => value !== id) : [...favorites, id];
    setFavorites(next);
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      setStorageNotice("");
    } catch {
      setStorageNotice("Đề yêu thích được giữ trong tab này.");
    }
  }

  const staggerTopics = useInitialStagger(
    `${source}|${part}|${favoritesOnly}|${currentPage}|${query.trim()}`,
    !loading && !error && filtered.length > 0,
  );

  return (
    <section className={styles.library} aria-labelledby="speaking-topics-heading">
      <GlassSurface tier="panel" padding="md" radius="lg" className={styles.libraryFilterPanel}>
        <div className={styles.toolbar}>
          <h2 id="speaking-topics-heading" ref={libraryHeading} tabIndex={-1}>
            Chọn chủ đề để luyện tập
          </h2>
          {!loading && !error && (
            <p role="status">
              {filtered.length} chủ đề{pages > 1 && ` · Trang ${currentPage} / ${pages}`}
            </p>
          )}
        </div>
        <div className={styles.libraryFilters}>
          <Field label="Tìm chủ đề">
            <Input
              type="search"
              value={query}
              placeholder="Tên, từ khóa hoặc mã đề"
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          </Field>
          <Field label="Nguồn đề">
            <Select
              value={source}
              onChange={(event) => {
                setSource(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả nguồn đề</option>
              {[...sources].map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Button
            variant="secondary"
            aria-pressed={favoritesOnly}
            onClick={() => {
              setFavoritesOnly(!favoritesOnly);
              setPage(1);
            }}
          >
            <Bookmark size={17} aria-hidden="true" />
            Đã lưu ({savedCount})
          </Button>
        </div>
        {partPicker("Phần muốn luyện")}
      </GlassSurface>
      {storageNotice && <p role="status">{storageNotice}</p>}
      {loading ? (
        <LoadingState layout="cards" label="Đang tải ngân hàng đề…" />
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : !filtered.length ? (
        <EmptyState
          title="Chưa tìm thấy chủ đề phù hợp"
          description={favoritesOnly ? "Lưu một chủ đề bằng nút đánh dấu để luyện sau." : "Thử một từ khóa khác."}
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setQuery("");
                setSource("");
                setFavoritesOnly(false);
                setPage(1);
              }}
            >
              Xem tất cả đề
            </Button>
          }
        />
      ) : (
        <div className={`${styles.topicGrid} ${staggerTopics ? "ds-stagger" : ""}`}>
          {filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE).map((topic) => {
            const saved = favorites.includes(topic.id);
            const stats = summaries?.find(
              (item) => item.topic_id === topic.id && item.mode === "practice" && item.part === currentPart,
            );
            return (
              <GlassSurface key={topic.id} as="article" tier="solid" className={styles.topic}>
                <div className={styles.toolbar}>
                  <h3 lang="en">{topic.title}</h3>
                  <IconButton
                    label={`${saved ? "Bỏ lưu đề" : "Lưu đề"} ${topic.title}`}
                    aria-pressed={saved}
                    icon={<Bookmark fill={saved ? "currentColor" : "none"} size={18} />}
                    onClick={() => toggleFavorite(topic.id)}
                  />
                </div>
                {topic.preview && (
                  <p lang="en" className={styles.muted}>
                    {topic.preview}
                  </p>
                )}
                <div className={styles.topicMeta}>
                  <StatusBadge tone="info">
                    Part {part}
                    {topic.part_counts?.[part] !== undefined && ` · ${topic.part_counts[part]} câu`}
                  </StatusBadge>
                  <span className={styles.topicCode}>{topic.id.toUpperCase()}</span>
                </div>
                <TopicSource topic={topic} />
                {stats && (
                  <>
                    <div className={styles.actions}>
                      <EstimateLabel value={stats.latest_band} kind="ai" caption="Band gần nhất" />
                      <span>{STATUS_LABELS[bandStatus(stats.latest_band, targetBand)]}</span>
                    </div>
                    <p>
                      Band cao nhất {formatBand(stats.best_band)} (AI ước lượng) · {stats.attempts} lần ·{" "}
                      {examDate(stats.latest_at)} · {examDuration(stats.latest_duration)}
                    </p>
                  </>
                )}
                {quickError?.id === topic.id && (
                  <p role="alert" className={styles.error}>
                    {quickError.message}
                  </p>
                )}
                <div className={styles.topicActions}>
                  <div className={styles.actions}>
                    <Button variant="ghost" disabled={quickTopic !== null} onClick={() => setSelected(topic)}>
                      Xem câu hỏi
                    </Button>
                    {onHistory && (
                      <Button
                        variant="ghost"
                        disabled={quickTopic !== null}
                        onClick={() => onHistory(topic, currentPart)}
                        aria-label={`Lịch sử ${topic.title} (${stats?.attempts ?? 0})`}
                      >
                        <History size={16} aria-hidden="true" />
                        Lịch sử ({stats?.attempts ?? 0})
                      </Button>
                    )}
                  </div>
                  <Button
                    className={styles.practiceAction}
                    aria-busy={quickTopic === topic.id || undefined}
                    disabled={quickTopic !== null || topic.part_counts?.[part] === 0}
                    onClick={() => void practiseNow(topic)}
                  >
                    {quickTopic === topic.id ? "Đang tải…" : "Luyện tập ngay"}
                  </Button>
                </div>
              </GlassSurface>
            );
          })}
        </div>
      )}
      {pages > 1 && (
        <nav className={styles.pagination} aria-label="Phân trang ngân hàng đề">
          {Array.from({ length: pages }, (_, index) => index + 1).map((number) => (
            <IconButton
              key={number}
              variant="secondary"
              label={`Trang ${number}`}
              icon={number}
              aria-current={number === currentPage ? "page" : undefined}
              onClick={() => {
                if (number === currentPage) return;
                pageFocus.current = true;
                setPage(number);
              }}
            />
          ))}
        </nav>
      )}
      {selected && (
        <Dialog
          open
          title={<span lang="en">{selected.title}</span>}
          onClose={() => setSelected(null)}
          className={styles.wideDialog}
          actions={
            <>
              <Button
                variant="ghost"
                aria-pressed={favorites.includes(selected.id)}
                onClick={() => toggleFavorite(selected.id)}
              >
                {favorites.includes(selected.id) ? "Đã lưu đề" : "Lưu để luyện sau"}
              </Button>
              <Button variant="secondary" onClick={() => setSelected(null)}>
                Quay lại chủ đề
              </Button>
            </>
          }
        >
          <TopicSource topic={selected} />
          {partPicker("Xem câu hỏi theo phần")}
          {detailError ? (
            <ErrorState message={detailError} onRetry={() => setAttempt(attempt + 1)} />
          ) : !questionPreview ? (
            <LoadingState label="Đang tải câu hỏi…" lines={2} />
          ) : !questionPreview.length ? (
            <p>Chủ đề chưa có câu hỏi cho phần này.</p>
          ) : (
            <>
              {questionPreview.length > 1 && (
                <Button
                  className={styles.practiceAction}
                  onClick={() => {
                    setSelected(null);
                    onPractice(selected, questionPreview[0], questionPreview);
                  }}
                >
                  Luyện trọn Part {part} ({questionPreview.length} câu)
                </Button>
              )}
              <ol className={styles.previewQuestions}>
                {questionPreview.map((question) => (
                  <li key={question.id}>
                    <p lang="en">{question.prompt}</p>
                    {question.cues.length > 0 && (
                      <ul lang="en">
                        {question.cues.map((cue) => (
                          <li key={cue}>{cue}</li>
                        ))}
                      </ul>
                    )}
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setSelected(null);
                        onPractice(selected, question, questionPreview);
                      }}
                    >
                      {questionPreview.length > 1 ? "Bắt đầu từ câu này" : "Luyện câu này"}
                    </Button>
                  </li>
                ))}
              </ol>
            </>
          )}
        </Dialog>
      )}
    </section>
  );
}
