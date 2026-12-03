import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Dialog, Field, PendingReviewNotice, Textarea } from "../../design-system";
import { ApiError } from "../../services/http";
import {
  getPanelRereviewStatus,
  query,
  reportingMessage,
  requestPanelRereview,
  requestUc10,
} from "../../services/reportingService";
import type { PanelRereviewStatus } from "../../types/reporting";
import { useSession } from "../auth";
import styles from "./Panel.module.css";

export function PanelReportLink({ runId }: { runId: string }) {
  const account = useSession();
  const actor = account.status === "learner" ? account.identity?.actorId : undefined;
  const [match, setMatch] = useState<{ actor: string; run: string; submission: string } | null>(null);
  useEffect(() => {
    if (!actor) return;
    const controller = new AbortController();
    let timer: number | undefined;
    let remaining = 5;
    async function load(owner: string) {
      try {
        const result = await requestUc10<{ submission_id: string }>(
          query("/reports/panel-submission", { run_id: runId }),
          {
            signal: controller.signal,
          },
        );
        if (!controller.signal.aborted && result?.submission_id) {
          setMatch({ actor: owner, run: runId, submission: result.submission_id });
        }
      } catch (error) {
        if (
          !controller.signal.aborted &&
          error instanceof ApiError &&
          (error.status === 404 || error.retryable) &&
          remaining-- > 0
        )
          timer = window.setTimeout(() => void load(owner), 1500);
      }
    }
    void load(actor);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [actor, runId]);

  if (!actor) return null;
  const submission = match?.actor === actor && match.run === runId ? match.submission : undefined;
  return <Button to={query("/reports", { submission })}>{submission ? "Xem bài trong báo cáo" : "Xem báo cáo"}</Button>;
}

export function PanelReviewActions({
  runId,
  teacherResult,
  refreshResult,
}: {
  runId: string;
  teacherResult: boolean;
  refreshResult: (signal: AbortSignal) => Promise<void>;
}) {
  const account = useSession();
  const owner = account.status === "learner" ? account.identity?.actorId : undefined;
  return owner ? (
    <ReviewRequest
      key={owner + ":" + runId}
      runId={runId}
      teacherResult={teacherResult}
      refreshResult={refreshResult}
    />
  ) : null;
}

function ReviewRequest({
  runId,
  teacherResult,
  refreshResult,
}: {
  runId: string;
  teacherResult: boolean;
  refreshResult: (signal: AbortSignal) => Promise<void>;
}) {
  const [status, setStatus] = useState<PanelRereviewStatus | null>(null);
  const [version, setVersion] = useState(0);
  const [lookupError, setLookupError] = useState("");
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  const replay = useRef<{ reason: string; key: string } | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  useEffect(() => {
    if (teacherResult) return;
    const controller = new AbortController();
    const { signal } = controller;
    let remaining = 12;
    let timer: number | undefined;
    async function load() {
      try {
        const next = await getPanelRereviewStatus(runId, signal);
        if (signal.aborted) return;
        setStatus(next);
        setLookupError("");
        if (next === "adjusted") await refreshResult(signal);
        if (next === "pending_review" && remaining-- > 0) timer = window.setTimeout(() => void load(), 3000);
      } catch (problem) {
        if (signal.aborted) return;
        if (problem instanceof ApiError && (problem.status === 404 || problem.retryable) && remaining-- > 0)
          timer = window.setTimeout(() => void load(), 3000);
        else setLookupError(reportingMessage(problem));
      }
    }
    void load();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [runId, teacherResult, refreshResult, version]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = reason.trim();
    if (!message || active.current || status !== "not_requested") return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError("");
    if (replay.current?.reason !== message) replay.current = { reason: message, key: crypto.randomUUID() };
    try {
      await requestPanelRereview(runId, message, replay.current.key, controller.signal);
      if (controller.signal.aborted) return;
      setStatus("pending_review");
      setOpen(false);
      setVersion((value) => value + 1);
    } catch (problem) {
      if (!controller.signal.aborted) setError(reportingMessage(problem));
    } finally {
      if (active.current === controller) active.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  const reviewText = teacherResult
    ? "Giáo viên đã điều chỉnh điểm"
    : status === "kept_ai"
      ? "Đã xử lý · Giữ nguyên điểm AI"
      : status === "adjusted"
        ? "Đã có quyết định điều chỉnh điểm"
        : "";

  return (
    <div className={styles.controls}>
      <PanelReportLink runId={runId} />
      {!teacherResult && status === "not_requested" && (
        <Button
          onClick={() => {
            setError("");
            setOpen(true);
          }}
        >
          Gửi giáo viên duyệt lại
        </Button>
      )}
      {!teacherResult && status === "pending_review" && (
        <PendingReviewNotice>Đã gửi yêu cầu · Đang chờ duyệt lại</PendingReviewNotice>
      )}
      {reviewText && <p role="status">{reviewText}</p>}
      {(lookupError || (!teacherResult && (status === "pending_review" || status === "adjusted"))) && (
        <Button variant="ghost" onClick={() => setVersion((value) => value + 1)}>
          Kiểm tra trạng thái duyệt lại
        </Button>
      )}
      {lookupError && <p role="alert">{lookupError}</p>}
      <Dialog
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title="Gửi giáo viên duyệt lại"
        description="Điểm đã công bố vẫn hiển thị trong lúc giáo viên xem xét."
      >
        <form onSubmit={send} aria-busy={busy}>
          <Field label="Lý do duyệt lại" required>
            <Textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              readOnly={busy}
              maxLength={4000}
              rows={4}
            />
          </Field>
          {error && <p role="alert">{error}</p>}
          <div className={styles.controls}>
            <Button variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={busy || !reason.trim()}>
              {busy ? "Đang gửi…" : "Xác nhận gửi"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
