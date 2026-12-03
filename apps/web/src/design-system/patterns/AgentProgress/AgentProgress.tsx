import { AlertCircle, CheckCircle2, Circle, Loader2, RotateCcw } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { cx } from "../../internal/cx";
import { ProgressBar } from "../../primitives/Progress/ProgressBar";
import styles from "./AgentProgress.module.css";

export type AgentStepStatus = "pending" | "running" | "retrying" | "done" | "error";

export interface AgentStep {
  id: string;
  label: string;
  status: AgentStepStatus;
  /** Ghi chú ngắn cho bước, ví dụ "Lần 2". */
  detail?: string;
}

export interface AgentProgressProps {
  title: string;
  /** Bước thật do server báo; không giả tiến độ bằng timer. */
  steps: ReadonlyArray<AgentStep>;
  /** Ngân sách bước là giới hạn tiêu thụ, không phải phần trăm hoàn thành. */
  budget?: { used: number; limit: number } | null;
  /** Dòng trạng thái chung, ví dụ "Đang kết nối lại…". */
  status?: ReactNode;
  /** Đang chạy thực tế trên server (mặc định suy từ steps khi có bước đang chạy hoặc chưa có bước). */
  active?: boolean;
  /** Ngưỡng ms trước khi hiện dòng ước lượng thời gian chờ (docs/design-system/motion.md: 10s). */
  estimateThresholdMs?: number;
  /** Câu ước lượng trung thực về thời gian xử lý; không phải phần trăm hoàn thành. */
  estimatedWait?: string;
  actions?: ReactNode;
  className?: string;
}

const DEFAULT_WAIT_ESTIMATE = "Hệ thống đang xử lý, thường mất khoảng 20–60 giây.";

const STATUS_TEXT: Record<AgentStepStatus, string> = {
  pending: "Chờ",
  running: "Đang chạy",
  retrying: "Đang thử lại",
  done: "Xong",
  error: "Lỗi",
};

function StepIcon({ status }: { status: AgentStepStatus }) {
  if (status === "done") return <CheckCircle2 size={18} />;
  if (status === "error") return <AlertCircle size={18} />;
  if (status === "retrying") return <RotateCcw size={18} />;
  // Vòng xoay do CSS (AgentProgress.module.css) và quay chậm khi giảm chuyển động; đây là chỉ báo tải, không phải trang trí.
  if (status === "running") return <Loader2 size={18} />;
  return <Circle size={18} />;
}

/** Tiến trình agent trực tiếp (Writing, Speaking, Panel). Mỗi bước luôn có chữ trạng thái, không chỉ màu/icon. */
export function AgentProgress({
  title,
  steps,
  budget,
  status,
  active,
  estimateThresholdMs = 10_000,
  estimatedWait = DEFAULT_WAIT_ESTIMATE,
  actions,
  className,
}: AgentProgressProps) {
  const isRunning =
    active ?? (steps.length === 0 || steps.some((step) => step.status === "running" || step.status === "retrying"));
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    if (!isRunning || estimateThresholdMs <= 0) {
      setElapsedMs(0);
      return undefined;
    }
    const startedAt = Date.now();
    setElapsedMs(0);
    const interval = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isRunning, estimateThresholdMs]);

  const showWaitEstimate = isRunning && estimateThresholdMs > 0 && elapsedMs >= estimateThresholdMs;

  return (
    <section className={cx(styles.progress, className)} aria-label={title}>
      <h2 className={styles.title}>{title}</h2>
      {status ? (
        <p className={styles.status} role="status">
          {status}
        </p>
      ) : null}
      {showWaitEstimate ? (
        <p className={styles.waitNote} role="status">
          Đã chờ {Math.floor(elapsedMs / 1000)} giây · {estimatedWait}
        </p>
      ) : null}
      <ol className={styles.steps}>
        {steps.map((step) => (
          <li key={step.id} className={styles.step} data-status={step.status}>
            <span className={styles.icon} aria-hidden="true">
              <StepIcon status={step.status} />
            </span>
            <span className={styles.label}>{step.label}</span>
            <span className={styles.state}>
              {STATUS_TEXT[step.status]}
              {step.detail ? ` · ${step.detail}` : ""}
            </span>
          </li>
        ))}
      </ol>
      {budget ? (
        <div className={styles.budget}>
          <p>
            Ngân sách bước: {budget.used}/{budget.limit}
          </p>
          <ProgressBar value={budget.used} max={budget.limit} label="Ngân sách bước đã dùng" />
        </div>
      ) : null}
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </section>
  );
}
