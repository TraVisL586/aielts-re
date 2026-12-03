import styles from "./reporting.module.css";
import { useCallback, useEffect, useState } from "react";
import { reportingMessage, requestUc10 } from "../../services/reportingService";
import type { ScoreSource } from "../../types/reporting";
import { useSession } from "../auth";
import { Button, EstimateLabel, LoadingState } from "../../design-system";

export const REPORT_TZ = "Asia/Ho_Chi_Minh";
export const LEARNER_HISTORY_ID = "uc10-learner-history";
export const LEARNER_HISTORY_HASH = `#${LEARNER_HISTORY_ID}`;
export const SKILLS = { writing: "Writing", speaking: "Speaking", reading: "Reading", listening: "Listening" } as const;
export const REVIEW_STATES = {
  pending_review: "Cần duyệt",
  resume_pending: "Đã lưu quyết định, đang chờ xử lý",
  published_teacher: "Đã công bố",
  awaiting_reassessment: "Chờ chấm lại",
  kept_ai: "Giữ nguyên điểm AI",
} as const;
export const REASONS: Record<string, string> = {
  moderator_escalation: "Moderator chuyển duyệt",
  score_delta: "Chênh lệch điểm",
  learner_request: "Học viên yêu cầu xem xét",
  speaking_text_review: "Phiên Speaking dạng text",
  speaking_audio_review: "Phiên Speaking có đánh giá phát âm",
  direct_writing_review: "Writing do học viên gửi trực tiếp",
};
export const ACTIONS: Record<string, string> = {
  approve: "Duyệt",
  edit: "Sửa điểm",
  reject: "Từ chối",
  publish: "Công bố",
  publish_ai: "Công bố điểm AI",
  awaiting_reassessment: "Chờ chấm lại",
  kept_ai: "Giữ nguyên điểm AI",
  view: "Xem bài",
  view_audit: "Xem nhật ký",
  view_queue: "Xem hàng đợi",
  view_weekly_report: "Xem báo cáo tuần",
  view_teacher_weekly_report: "Xem báo cáo tuần của giáo viên",
  view_teacher_daily_submissions: "Xem bài nộp theo ngày",
  submit_writing_review: "Gửi bài Writing cho giáo viên",
};

export function dateTime(value: string, timezone = REPORT_TZ) {
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: timezone }).format(
    new Date(value),
  );
}

export function mondayInReportZone() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: REPORT_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (name: string) => Number(parts.find((part) => part.type === name)?.value);
  const date = new Date(Date.UTC(part("year"), part("month") - 1, part("day")));
  return weekMonday(date.toISOString().slice(0, 10));
}

export function weekMonday(value: string) {
  const date = new Date(value + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

type Load<T> = { path: string; data: T | null; loading: boolean; error: string };

export function useUc10Resource<T>(path: string, refreshVersion = 0) {
  const actorId = useSession().identity?.actorId;
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<Load<T>>({ path, data: null, loading: true, error: "" });
  const refresh = useCallback(() => setVersion((version) => version + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setState((previous) => ({ path, data: previous.path === path ? previous.data : null, loading: true, error: "" }));
    requestUc10<T>(path, { signal: controller.signal }).then(
      (data) => {
        if (!controller.signal.aborted) setState({ path, data, loading: false, error: "" });
      },
      (error) => {
        if (!controller.signal.aborted) {
          setState({ path, data: null, loading: false, error: reportingMessage(error) });
        }
      },
    );
    return () => controller.abort();
  }, [actorId, path, version, refreshVersion]);

  return { ...(state.path === path ? state : { data: null, loading: true, error: "" }), refresh };
}

export function LoadNotice({ loading, error, refresh }: { loading: boolean; error: string; refresh: () => void }) {
  if (loading) return <LoadingState layout="detail" label="Đang tải dữ liệu…" delayMs={0} />;
  if (error)
    return (
      <div className={styles["uc10-error"]}>
        <p role="alert">{error}</p>
        <Button onClick={refresh}>Thử tải lại</Button>
      </div>
    );
  return null;
}

export function PageControls({
  cursor,
  next,
  loading,
  change,
}: {
  cursor: string;
  next: string | null;
  loading: boolean;
  change: (cursor: string) => void;
}) {
  return (
    <div className={styles["uc10-controls"]}>
      {cursor !== "0" && (
        <Button disabled={loading} onClick={() => change("0")}>
          Trang đầu
        </Button>
      )}
      {next && (
        <Button disabled={loading} onClick={() => change(next)}>
          Trang tiếp
        </Button>
      )}
    </div>
  );
}

export function Band({
  value,
  source = "ai_estimate",
  caption,
}: {
  value: number;
  source?: ScoreSource;
  caption?: string;
}) {
  return (
    <EstimateLabel
      size="sm"
      value={value}
      kind={source === "teacher_approved" ? "teacher-approved" : "ai"}
      caption={caption}
    />
  );
}
