import { useEffect, useRef, useState } from "react";
import { Button, ConfirmDialog, PendingReviewNotice } from "../../../design-system";
import { query, reportingMessage, requestUc10 } from "../../../services/reportingService";
import { useSession } from "../../auth";
import styles from "./WritingRoom.module.css";

type Receipt = { submission_id: string; status: "pending_review" };

export function WritingTeacherSubmission({
  prompt,
  essay,
  elapsedSeconds,
  disabled,
}: {
  prompt: string;
  essay: string;
  elapsedSeconds: number;
  disabled?: boolean;
}) {
  const session = useSession();
  const actor = session.status === "learner" ? session.identity?.actorId : undefined;
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<{ actor: string; draft: string; receipt: Receipt } | null>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    setBusy(false);
    setConfirm(false);
    setError("");
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [actor]);

  const draft = JSON.stringify({ task_type: "task2", prompt, essay });
  const receipt = sent?.actor === actor && sent?.draft === draft ? sent.receipt : null;
  if (!actor) return null;

  async function submit(owner: string) {
    if (active.current || disabled || receipt) return;
    setConfirm(false);
    setError("");
    setBusy(true);
    const controller = new AbortController();
    active.current = controller;
    try {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(draft));
      controller.signal.throwIfAborted();
      const key = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
      const result = await requestUc10<Receipt>("/submissions/writing-review", {
        method: "POST",
        signal: controller.signal,
        headers: { "Idempotency-Key": key },
        body: {
          task_type: "task2",
          prompt,
          essay,
          time_spent_seconds: Math.min(86400, Math.max(0, Math.floor(elapsedSeconds))),
        },
      });
      if (!result?.submission_id || result.status !== "pending_review") throw new Error("Invalid receipt");
      if (!controller.signal.aborted) setSent({ actor: owner, draft, receipt: result });
    } catch (problem) {
      if (!controller.signal.aborted) setError(reportingMessage(problem));
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <div className={styles.teacherSubmission}>
      {receipt ? (
        <>
          <PendingReviewNotice>Đã gửi giáo viên duyệt.</PendingReviewNotice>
          <Button to={query("/reports", { submission: receipt.submission_id })}>Xem bài đã gửi</Button>
        </>
      ) : (
        <Button disabled={disabled || busy || !prompt.trim() || !essay.trim()} onClick={() => setConfirm(true)}>
          {busy ? "Đang gửi…" : "Gửi giáo viên duyệt"}
        </Button>
      )}
      {error && <p role="alert">{error}</p>}
      <ConfirmDialog
        open={confirm}
        title="Gửi bài trực tiếp cho giáo viên?"
        consequence="Bản đề và bài viết hiện tại sẽ vào hàng đợi giáo viên. Lượt gửi này không kích hoạt chấm AI."
        confirmLabel="Xác nhận gửi bài"
        tone="neutral"
        onCancel={() => setConfirm(false)}
        onConfirm={() => void submit(actor)}
      />
    </div>
  );
}
