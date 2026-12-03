import { ArrowRight, Clock3, ListChecks, Target } from "lucide-react";
import { useState } from "react";
import { Button, ChoiceChip, GlassSurface, StatusBadge, WorkspaceScroll } from "../../design-system";
import type { Activity, Plan, StudySnapshot } from "../../services/studyService";
import { StudySrsStatus } from "./StudySrsStatus";
import { completionLabel, formatDate } from "./studyPresentation";
import styles from "./StudyReviewTab.module.css";

export interface StudyReviewTabProps {
  data: StudySnapshot;
  current: Plan | undefined;
  selectedWeek: string;
  next: Activity | undefined;
  busy: boolean;
  onGoToPlan: () => void;
  onSelectWeek: (week: string) => void;
  onProposeSrs: () => void;
  onSaveReturnContext: () => void;
}

/** Tổng hợp lịch sử hoàn thành, lịch sử quyết định kế hoạch và trạng thái SRS từ vựng. */
export function StudyReviewTab({
  data,
  current,
  selectedWeek,
  next,
  busy,
  onGoToPlan,
  onSelectWeek,
  onProposeSrs,
  onSaveReturnContext,
}: StudyReviewTabProps) {
  const [filter, setFilter] = useState<"all" | "completed" | "in_progress" | "skipped">("all");
  const completedItems = data.ledger.filter((a) => a.status === "completed");
  const visibleLedger = data.ledger.filter((a) => filter === "all" || a.status === filter);
  const decisions = data.plans.filter((p) => p.status === "rejected" || p.status === "superseded");

  return (
    <div className={styles.stack}>
      <GlassSurface as="section" tier="panel" radius="xl" padding="lg" className={styles.summaryCard}>
        <div className={styles.summaryTop}>
          <div className={styles.summaryCopy}>
            <span className={styles.eyebrow}>NHÌN LẠI TIẾN ĐỘ</span>
            <h2>Việc đã thực hiện được tách riêng khỏi đánh giá năng lực</h2>
            <p>Số buổi xong chỉ phản ánh bạn đã làm đủ bước. Trạng thái điểm yếu chỉ đổi khi bài viết sau có căn cứ.</p>
          </div>
          <div>
            {next && next.status === "in_progress" ? (
              <Button
                variant="secondary"
                to={`/study/learn/${next.id}`}
                iconEnd={<ArrowRight size={16} />}
                onClick={onSaveReturnContext}
              >
                Tiếp tục buổi đang học
              </Button>
            ) : (
              <Button variant="secondary" iconEnd={<ArrowRight size={16} />} onClick={onGoToPlan}>
                {current?.needs_review ? "Xem lại kế hoạch tuần" : "Quay lại kế hoạch tuần"}
              </Button>
            )}
          </div>
        </div>

        <div className={styles.metrics}>
          <div className={styles.metricBox}>
            <Target size={18} aria-hidden="true" />
            <strong>{data.goal?.target_band ?? "—"}</strong>
            <span>Mục tiêu bạn đặt (không phải ước lượng band)</span>
          </div>
          <div className={styles.metricBox}>
            <Clock3 size={18} aria-hidden="true" />
            <strong>
              {data.goal?.time_basis === "daily" ? data.goal.daily_minutes : (data.goal?.weekly_minutes ?? "—")} phút
            </strong>
            <span>
              {data.goal?.time_basis === "daily"
                ? `Mỗi ngày học · ${data.goal.study_days?.length ?? 7} ngày/tuần`
                : "Quỹ học mỗi tuần"}
            </span>
          </div>
          <div className={styles.metricBox}>
            <ListChecks size={18} aria-hidden="true" />
            <strong>{completedItems.length}</strong>
            <span>Hoạt động xong · chưa đồng nghĩa cải thiện</span>
          </div>
        </div>
      </GlassSurface>

      <StudySrsStatus
        revision={data.revision}
        week={selectedWeek}
        busy={busy}
        onWeek={onSelectWeek}
        onPropose={onProposeSrs}
      />

      <GlassSurface as="section" tier="panel" radius="xl" padding="lg" className={styles.panel}>
        <div className={styles.sectionToolbar}>
          <div>
            <h2>Việc đã làm và bằng chứng cải thiện</h2>
            <p className={styles.muted}>
              Hoàn thành phản ánh việc thực hiện. Trạng thái điểm yếu chỉ đổi khi có bài kiểm phù hợp.
            </p>
          </div>
          {data.ledger.length > 0 ? (
            <div className={styles.filterChips} role="group" aria-label="Lọc lịch sử hoạt động">
              {(
                [
                  ["all", "Tất cả"],
                  ["completed", "Đã hoàn thành"],
                  ["in_progress", "Đang làm"],
                  ["skipped", "Bỏ qua"],
                ] as const
              ).map(([value, label]) => (
                <ChoiceChip key={value} pressed={filter === value} onClick={() => setFilter(value)}>
                  {label}
                </ChoiceChip>
              ))}
            </div>
          ) : null}
        </div>

        {!visibleLedger.length ? (
          <p className={styles.muted}>
            {data.ledger.length ? "Không có hoạt động nào trong bộ lọc này." : "Chưa có hoạt động được ghi nhận."}
          </p>
        ) : (
          <WorkspaceScroll label="Nhật ký hoạt động" scrollKey="study-review" className={styles.scrollWrap}>
            <div className={styles.reviewList}>
              {visibleLedger.map((a) => (
                <div className={styles.reviewRow} key={a.id}>
                  <div>
                    <strong>{a.title}</strong>
                    <p>
                      {formatDate(a.date)} · {a.minutes} phút ước tính
                    </p>
                  </div>
                  <StatusBadge
                    tone={a.status === "completed" ? "success" : a.status === "skipped" ? "neutral" : "info"}
                  >
                    {a.status === "completed"
                      ? `Hoàn thành · ${completionLabel(a.completion_source).toLowerCase()}`
                      : a.status === "skipped"
                        ? "Đã bỏ qua · không tính sai"
                        : "Đang làm"}
                  </StatusBadge>
                </div>
              ))}
            </div>
          </WorkspaceScroll>
        )}

        {decisions.length > 0 ? (
          <details className={styles.decisionHistory}>
            <summary>Lịch sử quyết định kế hoạch ({decisions.length})</summary>
            <ul>
              {decisions.map((p) => (
                <li key={p.id}>
                  <strong>{p.status === "rejected" ? "Đã từ chối" : "Đã thay thế"}</strong> ·{" "}
                  {p.reason_rejected || "Giữ lịch sử kế hoạch cũ"}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </GlassSurface>
    </div>
  );
}
