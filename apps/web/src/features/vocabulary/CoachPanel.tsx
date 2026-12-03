import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Mascot, useMascotPhase } from "../../brand";
import { Button, ClayButton, compliance, GlassSurface } from "../../design-system";
import { vocabApi, type CoachRun } from "../../services/vocabularyService";
import styles from "./CoachPanel.module.css";
import { VOCABULARY_MASCOT_MAP, type VocabularyPhase } from "./mascotPhase";

export interface CoachIssuePoint {
  type: string;
  original: string;
  target: string;
  sentence: string;
}

export interface CoachPanelProps {
  query?: string;
  context?: string;
  topic?: string;
  issues?: CoachIssuePoint[];
  primary?: boolean;
  onFinished: () => Promise<void>;
}

/** Chỉ khi học viên tích chọn và xác nhận, coach mới được tạo thẻ ôn. */
export function CoachPanel({
  query = "",
  context = "",
  topic = "",
  issues,
  primary = false,
  onFinished,
}: CoachPanelProps) {
  const CoachAction = primary ? ClayButton : Button;
  const [run, setRun] = useState<CoachRun | null>(null);
  const [chosen, setChosen] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const fromWork = Boolean(issues?.length || (context && query));
  const issueKey = JSON.stringify(issues || []);
  const sourceKey = fromWork ? `${query}\n${context}\n${issueKey}` : topic;
  const selected = (run?.proposals || []).filter((p) => chosen[p.sense_id]).length;

  useEffect(() => {
    const current = ++generation.current;
    setRun(null);
    setChosen({});
    setError("");
    setBusy(false);
    if (!fromWork) {
      vocabApi<{ run?: CoachRun | null }>("/coach/runs/pending")
        .then((data) => {
          if (current === generation.current && data?.run) setRun(data.run);
        })
        .catch(() => undefined);
    }
    return () => {
      generation.current += 1;
    };
  }, [fromWork, sourceKey]);

  async function act(operation: () => Promise<CoachRun>) {
    if (busy) return;
    const current = generation.current;
    setBusy(true);
    setError("");
    try {
      const result = await operation();
      if (current === generation.current) setRun(result);
    } catch (err) {
      if (current === generation.current) setError((err as Error).message);
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  const start = () =>
    act(() => {
      setRun(null);
      setChosen({});
      return vocabApi<CoachRun>(
        "/coach/runs",
        issues?.length
          ? { goal: "lexis", issues: issues.slice(0, 20) }
          : fromWork
            ? {
                goal: "lexis",
                corrections: [{ original: context, suggestion: query, category: "lexis" }],
              }
            : { goal: "topic", topic },
      );
    });

  const confirm = (rejectAll = false) =>
    act(async () => {
      const decisions = Object.fromEntries(
        (run?.proposals || []).map((p) => [p.sense_id, !rejectAll && chosen[p.sense_id] ? "approve" : "reject"]),
      );
      const result = await vocabApi<CoachRun>(`/coach/runs/${run?.run_id}/resume`, {
        decisions,
        ...(run?.approval_id ? { approval_id: run.approval_id } : {}),
      });
      try {
        await onFinished();
      } catch {
        setError("Lựa chọn đã được xử lý. Chưa tải lại được sổ tay; hãy tải lại dữ liệu để đối chiếu.");
      }
      return result;
    });

  const phase: VocabularyPhase = busy
    ? run?.status === "waiting_approval"
      ? "searching"
      : "thinking"
    : run?.status === "completed" && run.saved?.length
      ? "saved"
      : error || run?.status === "partial"
        ? "error"
        : "ready";
  const mascot = useMascotPhase(VOCABULARY_MASCOT_MAP, phase, run?.run_id);

  return (
    <GlassSurface
      as="section"
      tier="panel"
      padding="md"
      radius="xl"
      className={styles.coach}
      aria-label="Coach từ vựng"
      aria-busy={busy}
    >
      <div className={styles.head}>
        <Mascot state={mascot} size={64} decorative />
        <div className={styles.grow}>
          <strong>Nhờ coach chọn từ</strong>
          <p>
            {fromWork
              ? "Chọn vài nghĩa hữu ích từ bài làm của bạn."
              : "Chọn vài nghĩa hữu ích theo chủ đề bạn đang xem."}{" "}
            Bạn xem và quyết định lưu.
          </p>
          <details className={styles.privacy}>
            <summary>AI sử dụng nội dung nào?</summary>
            <p>
              {issues && issues.length > 20 ? "Lượt này xét tối đa 20 lỗi đầu tiên. " : ""}
              Yêu cầu và ngữ cảnh liên quan được gửi tới dịch vụ AI của ứng dụng. Thẻ chỉ được tạo sau khi bạn chọn lưu;
              bản nháp AI cần được kiểm tra lại ({compliance.AI_DRAFT_UNREVIEWED}).
            </p>
          </details>
        </div>
        {run?.status !== "waiting_approval" ? (
          <CoachAction disabled={busy} onClick={() => void start()}>
            {busy ? "Coach đang chọn…" : "Gợi ý cho tôi"}
          </CoachAction>
        ) : null}
      </div>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      {run?.status === "waiting_approval" ? (
        <div className={styles.proposals}>
          {run.proposals?.map((p) => (
            <label key={p.sense_id} className={styles.proposal}>
              <input
                type="checkbox"
                checked={Boolean(chosen[p.sense_id])}
                disabled={busy || p.already_saved}
                onChange={(e) => setChosen({ ...chosen, [p.sense_id]: e.target.checked })}
              />
              <span className={styles.proposalBody}>
                <span>
                  <strong lang="en">{p.word}</strong> · {p.definition_vi}
                  {!p.reviewed ? <em> · bản nháp AI, chưa được rà soát</em> : null}
                  {p.already_saved ? <em> · đã có trong sổ tay</em> : null}
                </span>
                <small>{p.reason}</small>
              </span>
            </label>
          ))}
          <p className={styles.muted} role="status">
            Đã chọn {selected} nghĩa. Nghĩa không chọn sẽ được bỏ qua.
          </p>
          <div className={styles.actions}>
            {selected > 0 ? (
              <CoachAction disabled={busy} onClick={() => void confirm()}>
                {busy ? "Đang lưu…" : `Lưu ${selected} nghĩa đã chọn`}
              </CoachAction>
            ) : null}
            <Button variant="ghost" disabled={busy} onClick={() => void confirm(true)}>
              {busy && !selected ? "Đang xử lý…" : "Bỏ qua đề xuất"}
            </Button>
          </div>
        </div>
      ) : null}

      {run?.status === "completed" ? (
        <p className={styles.notice} role="status">
          <Check size={16} aria-hidden="true" />
          <span>
            {run.message} {run.message !== run.summary ? run.summary : ""}
          </span>
        </p>
      ) : null}

      {run?.status === "partial" ? (
        <p className={styles.error} role="alert">
          {run.message} {run.message !== run.summary ? run.summary : ""}
        </p>
      ) : null}
    </GlassSurface>
  );
}
