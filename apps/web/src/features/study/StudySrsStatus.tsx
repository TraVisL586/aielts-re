import { BookOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button, StatusBadge } from "../../design-system";
import { studyApi } from "../../services/studyService";
import { formatDate } from "./studyPresentation";
import styles from "./StudySrsStatus.module.css";

export interface SrsStatus {
  total_cards: number;
  active_cards: number;
  paused_cards: number;
  due_cards: number;
  next_due_date: string | null;
  due_not_in_plan: number;
  plan_needs_review: boolean;
  sessions: {
    id: string;
    title: string;
    date: string;
    week: string;
    status: string;
    card_count: number | null;
  }[];
}

export interface StudySrsStatusProps {
  revision: number;
  week: string;
  busy: boolean;
  onWeek: (week: string) => void;
  onPropose: () => void;
}

/** Tóm tắt lịch SRS từ vựng trong bối cảnh lộ trình tuần, liên kết sang /vocabulary và /study/learn/:id. */
export function StudySrsStatus({ revision, week, busy, onWeek, onPropose }: StudySrsStatusProps) {
  const [data, setData] = useState<SrsStatus | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let alive = true;
    void studyApi<SrsStatus>("/srs-status")
      .then((value) => {
        if (alive) {
          setData(value);
          setError("");
        }
      })
      .catch(() => {
        if (alive) {
          setData(null);
          setError("Chưa đọc được lịch SRS. Bạn vẫn có thể học Writing.");
        }
      });
    return () => {
      alive = false;
    };
  }, [revision, retry]);

  if (!data) {
    return (
      <div className={`${styles.root} ${styles.statusRow}`} role="status">
        <span>{error || "Đang kiểm tra lịch ôn từ vựng…"}</span>
        {error ? (
          <Button variant="secondary" size="sm" onClick={() => setRetry((n) => n + 1)}>
            Thử lại lịch SRS
          </Button>
        ) : null}
      </div>
    );
  }

  const here = data.sessions.filter((s) => s.week === week);
  const pending = data.sessions.filter((s) => ["planned", "in_progress"].includes(s.status));
  const summary = data.due_cards
    ? `${data.due_cards} thẻ đến hạn hôm nay`
    : !data.total_cards
      ? "Chưa có thẻ trong sổ tay"
      : !data.active_cards
        ? "Các thẻ đang tạm dừng"
        : data.next_due_date
          ? `Lần ôn tới ${formatDate(data.next_due_date)}`
          : "Chưa có thẻ đến hạn";

  return (
    <details className={styles.root}>
      <summary className={styles.summary}>
        <BookOpen size={17} aria-hidden="true" />
        <strong>Từ vựng · SRS</strong>
        <StatusBadge tone={data.due_cards ? "info" : "neutral"}>{summary}</StatusBadge>
        {here.length > 0 ? <span className={styles.summaryText}>· {here.length} buổi trong tuần đang xem</span> : null}
      </summary>
      <div className={styles.body}>
        {!data.total_cards ? (
          <p>
            Sổ tay chưa có thẻ để ôn SRS. <Link to="/vocabulary">Thêm từ vào sổ tay</Link>, rồi chuẩn bị và xem đề xuất
            mới để xếp lịch.
          </p>
        ) : (
          <>
            <p>
              {data.active_cards} thẻ đang học
              {data.paused_cards ? ` · ${data.paused_cards} thẻ tạm dừng` : ""}. Ngày ôn được cập nhật theo kết quả mỗi
              phiên; các buổi bên dưới thuộc kế hoạch đã áp dụng.
            </p>
            {!pending.length ? (
              <p>
                Chưa có buổi SRS sắp tới trong bản đang áp dụng. Chuẩn bị đề xuất mới để đọc lịch thẻ hiện tại và kiểm
                tra quỹ thời gian.
              </p>
            ) : null}
            {data.due_not_in_plan > 0 ? (
              <p>
                {data.due_not_in_plan} thẻ đến hạn chưa có nhóm trong lịch sắp tới. Đề xuất mới vẫn cần đủ thời gian và
                giữ ưu tiên điểm yếu; không tự đổi bản đang học.
              </p>
            ) : null}
            {data.sessions.length > 0 ? (
              <ul className={styles.sessionList}>
                {data.sessions.map((s) => (
                  <li key={s.id} className={styles.sessionRow}>
                    <div className={styles.sessionMeta}>
                      <strong>
                        {formatDate(s.date)} · {s.card_count === null ? "Nhóm chọn khi bắt đầu" : `${s.card_count} thẻ`}
                      </strong>
                      <span>
                        {s.status === "completed"
                          ? "Đã hoàn thành"
                          : s.status === "in_progress"
                            ? "Đang ôn"
                            : s.status === "skipped"
                              ? "Đã bỏ qua"
                              : "Theo kế hoạch"}
                      </span>
                    </div>
                    <div className={styles.sessionActions}>
                      {s.week !== week ? (
                        <Button variant="secondary" size="sm" onClick={() => onWeek(s.week)}>
                          Xem tuần này
                        </Button>
                      ) : null}
                      <Button variant="secondary" size="sm" to={`/study/learn/${s.id}`}>
                        {s.status === "completed"
                          ? "Xem kết quả"
                          : s.status === "in_progress"
                            ? "Tiếp tục ôn"
                            : "Mở buổi ôn"}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
            {data.due_not_in_plan > 0 || !pending.length || data.plan_needs_review ? (
              <div>
                <Button variant="secondary" size="sm" disabled={busy} onClick={onPropose}>
                  Chuẩn bị đề xuất có lịch SRS
                </Button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </details>
  );
}
