import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Download } from "lucide-react";
import {
  Button,
  ConfirmDialog,
  CriterionScore,
  EmptyState,
  ErrorState,
  EstimateLabel,
  EvidenceHighlight,
  EvidenceQuote,
  GlassSurface,
  LoadingState,
  ResultHeader,
  compliance,
  formatBand,
  type HighlightSpan,
} from "../../design-system";
import {
  speakingApi,
  type Assessment,
  type ExaminerReview,
  type HistoryFilter,
  type HistoryPage,
} from "../../services/speakingService";
import { useSession } from "../auth";
import { WordSaver } from "../vocabulary";
import { AudioPlayer } from "./AudioPlayer";
import { FluencyPanel } from "./FluencyPanel";
import { ReportingHandoff } from "./ReportingHandoff";
import { getRoomRecordingByRunId } from "./RoomRecordings";
import { bandStatus, examDate, examDuration, STATUS_LABELS } from "./history";
import styles from "./Speaking.module.css";

const NAMES = {
  FC: "Fluency and Coherence",
  LR: "Lexical Resource",
  GRA: "Grammatical Range and Accuracy",
  PR: "Pronunciation",
};
const MODES = { mock: "Thi thử", practice: "Ôn tập", recording: "Bản ghi Speaking", room: "Phòng luyện nói" };
const PAGE_SIZE = 30;

function exportResult(result: Assessment) {
  const sections = [
    "Kết quả luyện Speaking",
    compliance.AI_SCORE_DISCLAIMER,
    compliance.BRAND_DISCLAIMER,
    `Band tổng (AI ước lượng): ${formatBand(result.overall)}`,
    ...(result.mode === "text" ? [compliance.SPEAKING_TEXT_OVERALL_NOTE] : []),
    ...reviews(result).map(
      (review) =>
        `Giám khảo ${review.role} · AI ước lượng ${formatBand(review.overall)}\n${review.criteria
          .map(
            (item) =>
              `${item.criterion}: ${item.band === null ? "Chưa đánh giá" : `AI ước lượng ${formatBand(item.band)}`} · ${item.feedback}`,
          )
          .join("\n")}`,
    ),
    ...result.criteria.map(
      (item) =>
        `${NAMES[item.criterion]} · ${item.band === null ? "Chưa đánh giá" : `AI ước lượng ${formatBand(item.band)}`}\n${item.feedback}${item.evidence ? `\n“${item.evidence.quote}”` : ""}`,
    ),
    `Bước tiếp theo: ${result.next_step}`,
    ...result.turns.map(
      (turn) => `Câu ${turn.id}\n${turn.question}\n${turn.transcript || "Hết giờ · Chưa ghi nhận câu trả lời"}`,
    ),
  ];
  const url = URL.createObjectURL(new Blob([sections.join("\n\n")], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "aielts-speaking.txt";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function reviews(result: Assessment) {
  const panel = result.panel;
  if (!panel) return [];
  return [...panel.examiners, ...(panel.moderator ? [panel.moderator] : [])];
}

function ReviewDetail({ review }: { review: ExaminerReview }) {
  return (
    <details className={styles.details}>
      <summary>{review.role === "moderator" ? "Điều phối viên" : `Giám khảo ${review.role}`}</summary>
      <EstimateLabel kind="ai" value={review.overall} caption="Band giám khảo" />
      <p>{review.next_step}</p>
      <div className={styles.criteria}>
        {review.criteria.map((item) => (
          <CriterionScore
            key={item.criterion}
            name={NAMES[item.criterion]}
            code={item.criterion}
            band={item.band}
            kind="ai"
            comment={item.feedback}
          >
            {item.evidence && <blockquote lang="en">“{item.evidence.quote}”</blockquote>}
          </CriterionScore>
        ))}
      </div>
    </details>
  );
}

function transcriptSpans(result: Assessment, turn: Assessment["turns"][number]) {
  return result.criteria.flatMap((item): HighlightSpan[] => {
    const evidence = item.evidence;
    if (!evidence || evidence.turn_id !== turn.id) return [];
    // Offsets from Python count code points. The DOM uses UTF-16 code units.
    const codePoints = Array.from(turn.transcript);
    const quote = codePoints.slice(evidence.start, evidence.end).join("");
    if (quote !== evidence.quote) return [];
    const start = codePoints.slice(0, evidence.start).join("").length;
    return [{ id: item.criterion, start, end: start + quote.length, label: item.criterion }];
  });
}

function ArchivedCopy({ runId, token }: { runId: string; token: string }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [error, setError] = useState("");
  async function discard() {
    setBusy(true);
    setError("");
    try {
      await speakingApi.discardResult(runId, token);
      setDeleted(true);
      setConfirm(false);
    } catch {
      setError("Chưa xóa được bản lưu tạm. Hãy thử lại.");
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  }
  return (
    <GlassSurface tier="solid">
      <details className={styles.details}>
        <summary>Bản lưu tạm của kết quả</summary>
        {deleted ? (
          <p role="status">Đã xóa bản lưu tạm.</p>
        ) : (
          <Button variant="danger" onClick={() => setConfirm(true)}>
            Xóa bản lưu chuyển báo cáo
          </Button>
        )}
        {error && <p role="alert">{error}</p>}
      </details>
      <ConfirmDialog
        open={confirm}
        onCancel={() => setConfirm(false)}
        onConfirm={() => void discard()}
        busy={busy}
        title="Xóa bản lưu tạm?"
        consequence="Bản lưu tạm sẽ bị xóa. Kết quả trong lịch sử Speaking vẫn xem lại được."
        confirmLabel="Xóa bản lưu"
      />
    </GlassSurface>
  );
}

export type RoomSessionMetrics = {
  avgResponseSeconds?: number;
  turnsCount?: number;
  examinerStyle?: "exam" | "coach";
  criterionFocus?: "all" | "FC" | "LR" | "GRA";
};

function latencyHint(seconds: number): string {
  if (seconds < 2) return "Phản xạ nhanh";
  if (seconds <= 4) return "Nhịp suy nghĩ tự nhiên";
  return "Phản xạ chậm · cần giảm ngập ngừng FC";
}

export function SpeakingResult({
  result,
  onBack,
  guest = false,
  nextActions,
  sessionAudio,
  roomMetrics,
}: {
  result: Assessment;
  onBack: () => void;
  guest?: boolean;
  nextActions?: ReactNode;
  sessionAudio?: Blob | null;
  roomMetrics?: RoomSessionMetrics | null;
}) {
  const { status, identity } = useSession();
  const id = useId();
  const header = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<{ turnId: number; criterion: string }>();
  const [storedAudio, setStoredAudio] = useState<Blob | null>(null);
  const [storedMetrics, setStoredMetrics] = useState<RoomSessionMetrics | null>(null);
  const resolvedSessionAudio = sessionAudio ?? storedAudio;
  const resolvedMetrics = roomMetrics ?? storedMetrics;

  useEffect(() => {
    header.current?.focus();
  }, [result.run_id]);

  useEffect(() => {
    if ((sessionAudio && roomMetrics) || result.attempt?.mode !== "room" || !identity?.actorId) {
      setStoredAudio(null);
      setStoredMetrics(null);
      return;
    }
    let alive = true;
    void getRoomRecordingByRunId(identity.actorId, result.run_id).then((found) => {
      if (!alive) return;
      if (!sessionAudio) setStoredAudio(found?.audio ?? null);
      if (!roomMetrics && found) {
        setStoredMetrics({
          avgResponseSeconds: found.avgResponseSeconds,
          turnsCount: found.turnsCount,
          examinerStyle: found.examinerStyle,
          criterionFocus: found.criterionFocus,
        });
      }
    });
    return () => {
      alive = false;
    };
  }, [identity?.actorId, result.attempt?.mode, result.run_id, roomMetrics, sessionAudio]);

  function locateEvidence(turnId: number, criterion: string) {
    const turn = document.getElementById(`${id}-turn-${turnId}`);
    if (!(turn instanceof HTMLDetailsElement)) return;
    setSelected({ turnId, criterion });
    turn.open = true;
    turn.querySelector("summary")?.focus();
  }

  return (
    <div className={styles.stack}>
      <GlassSurface tier="solid" padding="lg" className={styles.stack}>
        <div ref={header} tabIndex={-1} role="region" aria-label="Kết quả Speaking">
          <ResultHeader
            title="Kết quả Speaking"
            band={result.overall}
            kind="ai"
            meta={result.mode === "text" ? compliance.SPEAKING_TEXT_OVERALL_NOTE : "Chấm từ bản ghi âm và transcript"}
            actions={
              <Button variant="secondary" onClick={onBack}>
                Quay lại
              </Button>
            }
          />
        </div>
        {guest && <p role="note">{compliance.GUEST_RESULT_NOT_SAVED}</p>}
        {result.attempt && (
          <p>
            {result.attempt.topic_title} · {examDate(result.attempt.started_at)} ·{" "}
            {examDuration(result.attempt.duration_seconds)}
            {result.attempt.target_band !== null && ` · Mục tiêu lúc làm bài ${formatBand(result.attempt.target_band)}`}
          </p>
        )}
        {result.warnings.length > 0 && (
          <ul className={styles.warnings} aria-label="Lưu ý khi đọc kết quả">
            {result.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        )}
        {(resolvedSessionAudio || resolvedMetrics?.avgResponseSeconds !== undefined) && (
          <GlassSurface tier="panel" padding="md" className={styles.stack} aria-label="Bản ghi toàn bộ phiên luyện nói">
            <h3>Bản ghi toàn bộ phiên luyện nói (từ đầu đến cuối)</h3>
            {resolvedMetrics &&
              (resolvedMetrics.avgResponseSeconds !== undefined || resolvedMetrics.turnsCount !== undefined) && (
                <div className={styles.roomMetricsBar} aria-label="Chỉ số phản xạ phỏng vấn">
                  {resolvedMetrics.avgResponseSeconds !== undefined && (
                    <span>
                      <strong>Độ trễ phản hồi TB:</strong> {resolvedMetrics.avgResponseSeconds.toFixed(1)}s (
                      {latencyHint(resolvedMetrics.avgResponseSeconds)})
                    </span>
                  )}
                  {resolvedMetrics.turnsCount !== undefined && (
                    <span>
                      <strong>Số lượt trả lời:</strong> {resolvedMetrics.turnsCount} lượt
                    </span>
                  )}
                  {resolvedMetrics.examinerStyle && (
                    <span>
                      <strong>Giám khảo:</strong>{" "}
                      {resolvedMetrics.examinerStyle === "coach" ? "Gia sư IELTS 1–1" : "Sát phòng thi"}
                    </span>
                  )}
                </div>
              )}
            {resolvedSessionAudio && <AudioPlayer audio={resolvedSessionAudio} disabled={false} />}
          </GlassSurface>
        )}
        <div className={`${styles.criteria} ds-reveal-criteria`}>
          {result.criteria.map((item) => (
            <CriterionScore
              key={item.criterion}
              code={item.criterion}
              name={NAMES[item.criterion]}
              kind="ai"
              band={item.band}
              comment={
                result.mode === "text" && item.criterion === "PR" && item.band === null
                  ? compliance.PRONUNCIATION_NOT_ASSESSED
                  : item.feedback
              }
              descriptorRefs={item.descriptor_ref ? [item.descriptor_ref] : undefined}
            >
              {item.evidence && (
                <EvidenceQuote
                  id={`${id}-quote-${item.criterion}`}
                  lang="en"
                  label={`Dẫn chứng ${item.criterion}`}
                  quote={item.evidence.quote}
                  active={selected?.criterion === item.criterion}
                  onLocate={() => locateEvidence(item.evidence!.turn_id, item.criterion)}
                />
              )}
              {item.audio_evidence && (
                <p>
                  {item.audio_evidence.start_seconds.toFixed(1)}–{item.audio_evidence.end_seconds.toFixed(1)} giây ·{" "}
                  {item.audio_evidence.observation}
                </p>
              )}
              {item.source_url?.startsWith("https://") && (
                <a href={item.source_url} target="_blank" rel="noreferrer">
                  Xem tiêu chí
                </a>
              )}
            </CriterionScore>
          ))}
        </div>
        <div className={styles.next}>
          <h3>Bước tiếp theo</h3>
          <p>{result.next_step}</p>
        </div>
        <div className={styles.actions}>
          <Button variant="secondary" onClick={() => exportResult(result)}>
            <Download size={16} aria-hidden="true" /> Tải phản hồi
          </Button>
          {nextActions}
        </div>
      </GlassSurface>
      <GlassSurface tier="solid" className={styles.stack}>
        <h2>Transcript và dẫn chứng</h2>
        {result.turns.map((turn) => {
          const active = selected?.turnId === turn.id ? selected.criterion : undefined;
          const spans = transcriptSpans(result, turn);
          const transcript = turn.transcript ? (
            <EvidenceHighlight
              text={turn.transcript}
              spans={active ? spans.filter((span) => span.id === active) : spans}
              activeId={active}
              lang="en"
              label={`Transcript câu ${turn.id}`}
              idPrefix={`${id}-turn-${turn.id}`}
            />
          ) : (
            <p>Hết giờ · Chưa ghi nhận câu trả lời</p>
          );
          return (
            <details
              key={turn.id}
              id={`${id}-turn-${turn.id}`}
              className={styles.details}
              open={result.turns.length === 1 || undefined}
            >
              <summary>
                {turn.part ? `Part ${turn.part} · ` : ""}Câu {turn.id}
                {turn.question && (
                  <>
                    {" "}
                    · <span lang="en">{turn.question}</span>
                  </>
                )}
              </summary>
              {status === "learner" ? <WordSaver>{transcript}</WordSaver> : transcript}
              {turn.audio?.fluency && <FluencyPanel metrics={turn.audio.fluency} />}
            </details>
          );
        })}
      </GlassSurface>
      {result.panel && (
        <GlassSurface tier="solid" className={styles.stack}>
          <h2>Hội đồng giám khảo</h2>
          <p>
            {result.panel.source === "moderator" ? "Kết quả từ điều phối viên" : "Kết quả tổng hợp từ hai giám khảo"}
          </p>
          {reviews(result).map((review) => (
            <ReviewDetail key={review.role} review={review} />
          ))}
        </GlassSurface>
      )}
      {!guest && status === "learner" && result.attempt && (
        <ReportingHandoff key={result.run_id} runId={result.run_id} />
      )}
      {status === "learner" && result.result_token && (
        <ArchivedCopy key={result.run_id} runId={result.run_id} token={result.result_token} />
      )}
    </div>
  );
}

export function HistoryView({ filter, targetBand }: { filter: HistoryFilter; targetBand: number | null }) {
  const [data, setData] = useState<HistoryPage | null>(null);
  const [result, setResult] = useState<Assessment | null>(null);
  const [offset, setOffset] = useState(0);
  const [request, setRequest] = useState(0);
  const [loading, setLoading] = useState(true);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    speakingApi
      .history({ ...filter, limit: PAGE_SIZE, offset }, controller.signal)
      .then(
        (value) => {
          if (!controller.signal.aborted) setData(value);
        },
        () => {
          if (!controller.signal.aborted) setError("Chưa lấy được lịch sử luyện nói.");
        },
      )
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [filter, offset, request]);

  async function open(id: string) {
    setError("");
    setOpeningId(id);
    try {
      setResult(await speakingApi.historyResult(id));
    } catch {
      setError("Chưa mở được kết quả của bài này.");
    } finally {
      setOpeningId(null);
    }
  }

  if (result) return <SpeakingResult result={result} onBack={() => setResult(null)} />;
  if (loading) return <LoadingState layout="list" label="Đang tải lịch sử…" />;
  return (
    <div className={styles.stack}>
      {error && <ErrorState message={error} onRetry={() => setRequest((value) => value + 1)} />}
      {data?.entries.length ? (
        <>
          <p>
            {data.total} bài đã lưu{targetBand !== null && ` · Band mục tiêu hiện tại ${formatBand(targetBand)}`}
          </p>
          <ul className={styles.history}>
            {data.entries.map((item) => (
              <li key={item.run_id}>
                <div>
                  <h3 lang="en">{item.topic_title}</h3>
                  <p>
                    {MODES[item.mode]}
                    {item.part ? ` · Part ${item.part}` : ""} · {examDate(item.started_at)} ·{" "}
                    {examDuration(item.duration_seconds)}
                  </p>
                  {item.grading_mode && (
                    <p>
                      {item.grading_mode === "panel" ? "2 giám khảo" : "1 giám khảo"}
                      {item.target_band !== null && ` · Mục tiêu lúc làm bài ${formatBand(item.target_band)}`}
                    </p>
                  )}
                  <p>{item.overall === null ? "Chưa chấm" : STATUS_LABELS[bandStatus(item.overall, targetBand)]}</p>
                </div>
                {item.overall !== null && (
                  <>
                    <EstimateLabel value={item.overall} kind="ai" caption="Band tổng" />
                    <Button
                      variant="secondary"
                      disabled={openingId !== null}
                      aria-busy={openingId === item.run_id || undefined}
                      onClick={() => void open(item.run_id)}
                      aria-label={`Xem kết quả ${item.topic_title}`}
                    >
                      {openingId === item.run_id ? "Đang mở…" : "Xem kết quả"}
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
          {data.total > PAGE_SIZE && (
            <nav className={styles.toolbar} aria-label="Phân trang lịch sử">
              <p>
                {offset + 1}–{offset + data.entries.length} / {data.total} bài
              </p>
              <div className={styles.actions}>
                <Button
                  variant="ghost"
                  disabled={offset === 0}
                  onClick={() => setOffset((value) => Math.max(0, value - PAGE_SIZE))}
                >
                  Trang trước
                </Button>
                <Button
                  variant="ghost"
                  disabled={offset + PAGE_SIZE >= data.total}
                  onClick={() => setOffset((value) => value + PAGE_SIZE)}
                >
                  Trang sau
                </Button>
              </div>
            </nav>
          )}
        </>
      ) : (
        !error && (
          <EmptyState
            title={filter.mode === "mock" ? "Chưa có bài thi thử đã hoàn thành" : "Chưa có bài Speaking"}
            description="Bài đã lưu sẽ xuất hiện ở đây."
          />
        )
      )}
    </div>
  );
}
