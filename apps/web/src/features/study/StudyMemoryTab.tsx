import { ArrowRight, BookOpen, FileText, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button, ChoiceChip, EmptyState, GlassSurface, StatusBadge, WorkspaceScroll } from "../../design-system";
import type { Memory, StudySnapshot } from "../../services/studyService";
import styles from "./StudyMemoryTab.module.css";
import { formatDate, MEMORY_STATUS_LABELS } from "./studyPresentation";

export interface StudyMemoryTabProps {
  data: StudySnapshot;
  busy: boolean;
  isDemo: boolean;
  initialFilter?: string;
  onSyncWriting: () => void;
  onOpenSource: (attemptId: string) => void;
  onStartEdit: (memory: Memory) => void;
  onStartDelete: (memory: Memory) => void;
}

/** Hồ sơ điểm yếu có trích dẫn bài làm: cho phép xem bằng chứng, sửa mô tả/ghi chú, báo xem lại hoặc xóa. */
export function StudyMemoryTab({
  data,
  busy,
  isDemo,
  initialFilter = "all",
  onSyncWriting,
  onOpenSource,
  onStartEdit,
  onStartDelete,
}: StudyMemoryTabProps) {
  const [filter, setFilter] = useState(initialFilter);

  const visibleMemories = data.memories.filter((m) => {
    if (filter === "all") return true;
    if (filter === "disputed") return m.disputed;
    return m.status === filter;
  });

  const completedWritingIds = new Set<string>();
  for (const a of data.ledger) {
    if (a.status === "completed" && a.link === "/writing") {
      completedWritingIds.add(a.id);
    }
  }
  for (const s of data.learning_summary || []) {
    if (
      s.status === "completed" &&
      s.completion_source !== "uc06_verified" &&
      s.completion_source !== "uc03_verified"
    ) {
      completedWritingIds.add(s.activity_id);
    }
  }
  const completedWritingCount = completedWritingIds.size;

  return (
    <section className={styles.stack} aria-label="Hồ sơ điểm cần cải thiện">
      {data.pending_sources > 0 ? (
        <GlassSurface tier="panel" radius="xl" padding="md" className={styles.pendingBanner} role="status">
          <BookOpen size={20} aria-hidden="true" />
          <div className={styles.grow}>
            <strong>{data.pending_sources} bài Writing chờ phân tích</strong>
            <p>
              {isDemo
                ? "Dữ liệu mẫu đi qua graph kiểm chứng với model mô phỏng; không gọi API trả phí."
                : "Hệ thống đối chiếu nhận xét và trích dẫn đã chấm để cập nhật hồ sơ điểm cần cải thiện."}
            </p>
          </div>
          <Button variant="secondary" size="sm" disabled={busy} onClick={onSyncWriting}>
            {busy ? "Đang phân tích…" : "Phân tích Writing mới"}
          </Button>
        </GlassSurface>
      ) : null}

      <div className={styles.sectionHeader}>
        <h2>Hiểu điều cần cải thiện</h2>
        <p className={styles.muted}>Chỉ ghi nhận từ bài làm có căn cứ trích dẫn; không suy từ số buổi đã hoàn thành.</p>
      </div>

      {data.memories.length > 0 ? (
        <div className={styles.filterChips} role="group" aria-label="Lọc theo trạng thái điểm cần cải thiện">
          {(
            [
              ["all", `Tất cả (${data.memories.length})`],
              ["active", "Cần tập trung"],
              ["improving", "Đang cải thiện"],
              ["resolved", "Đã cải thiện"],
              ["disputed", "Cần xem lại"],
            ] as const
          ).map(([value, label]) => (
            <ChoiceChip key={value} pressed={filter === value} onClick={() => setFilter(value)}>
              {label}
            </ChoiceChip>
          ))}
        </div>
      ) : null}

      {data.memories.length === 0 ? (
        data.pending_sources > 0 ? (
          <EmptyState
            illustration={<BookOpen size={32} aria-hidden="true" />}
            title={`Có ${data.pending_sources} bài Writing đã lưu đang chờ phân tích`}
            description="Bài làm đã được ghi nhận vào lộ trình nhưng chưa được phân tích để tìm lỗi có trích dẫn."
            action={
              <Button variant="secondary" disabled={busy} iconEnd={<ArrowRight size={16} />} onClick={onSyncWriting}>
                {busy ? "Đang phân tích…" : "Phân tích ngay"}
              </Button>
            }
            secondaryAction={
              <Button variant="ghost" to="/writing">
                Đến phòng Writing
              </Button>
            }
          />
        ) : completedWritingCount > 0 ? (
          <EmptyState
            illustration={<BookOpen size={32} aria-hidden="true" />}
            title={`Chưa phát hiện điểm yếu ưu tiên từ ${completedWritingCount} bài Writing đã làm`}
            description="Các lượt vừa qua chưa ghi nhận lỗi có trích dẫn cần luyện lại (không tự suy đoán điểm yếu)."
            action={
              <Button variant="secondary" to="/writing" iconEnd={<ArrowRight size={16} />}>
                Đến phòng Writing
              </Button>
            }
          />
        ) : (
          <EmptyState
            illustration={<BookOpen size={32} aria-hidden="true" />}
            title="Chưa có điểm yếu được ghi nhận"
            description="Làm một bài Writing và phân tích kết quả để bắt đầu hồ sơ có căn cứ."
            action={
              <Button variant="secondary" to="/writing" iconEnd={<ArrowRight size={16} />}>
                Đến phòng Writing
              </Button>
            }
          />
        )
      ) : visibleMemories.length === 0 ? (
        <EmptyState
          title="Không có mục nào khớp bộ lọc"
          description="Hãy chuyển bộ lọc về Tất cả để xem toàn bộ hồ sơ của bạn."
          action={
            <Button variant="secondary" onClick={() => setFilter("all")}>
              Xem tất cả
            </Button>
          }
        />
      ) : (
        <WorkspaceScroll label="Hồ sơ điểm cần cải thiện" scrollKey="study-memory" className={styles.scrollWrap}>
          <div className={styles.grid}>
            {visibleMemories.map((m) => {
              const latestEvidence = m.evidence[m.evidence.length - 1];
              return (
                <GlassSurface
                  as="article"
                  key={m.id}
                  tier="panel"
                  radius="xl"
                  padding="lg"
                  className={styles.memoryCard}
                >
                  <div className={styles.memoryBadges}>
                    <StatusBadge
                      tone={m.status === "resolved" ? "success" : m.status === "improving" ? "info" : "warning"}
                    >
                      {MEMORY_STATUS_LABELS[m.status] || m.status}
                    </StatusBadge>
                    {m.disputed ? <StatusBadge tone="neutral">Cần xem lại</StatusBadge> : null}
                  </div>

                  <h3>{m.weakness}</h3>
                  <p className={styles.memoryMeta}>
                    {m.count} buổi ghi nhận · lần đầu {formatDate(m.first_seen)} · gần nhất {formatDate(m.last_seen)}
                    {(m.drills_completed ?? 0) > 0 ? ` · đã luyện đúng ${m.drills_completed} bài tập ngắn` : ""}
                  </p>

                  {latestEvidence ? (
                    <div className={styles.latestQuote}>
                      <small>
                        Căn cứ gần nhất ({formatDate(latestEvidence.date)} ·{" "}
                        {latestEvidence.outcome === "correct" ? "Quan sát làm đúng" : "Ghi nhận lỗi"})
                      </small>
                      <blockquote>{latestEvidence.quote}</blockquote>
                      <div>
                        <Button
                          variant="secondary"
                          size="sm"
                          iconStart={<FileText size={15} />}
                          onClick={() => onOpenSource(latestEvidence.attempt_id)}
                        >
                          Xem bài nguồn
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  {m.evidence.length > 1 ? (
                    <details>
                      <summary>Xem đầy đủ lịch sử căn cứ ({m.evidence.length} lần)</summary>
                      <div className={styles.evidenceList}>
                        {m.evidence.map((e, i) => (
                          <div key={i} className={styles.evidenceItem}>
                            <small>
                              {formatDate(e.date)} · {e.outcome === "correct" ? "Quan sát làm đúng" : "Ghi nhận lỗi"}
                            </small>
                            <blockquote>{e.quote}</blockquote>
                            <div>
                              <Button variant="secondary" size="sm" onClick={() => onOpenSource(e.attempt_id)}>
                                Xem bài nguồn
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </details>
                  ) : null}

                  {m.note ? (
                    <p className={styles.learnerNote}>
                      <strong>Ghi chú của bạn (tự nhập):</strong> {m.note}
                    </p>
                  ) : null}

                  <div className={styles.memoryActions}>
                    <Button
                      variant="secondary"
                      size="sm"
                      iconStart={<Pencil size={15} />}
                      onClick={() => onStartEdit(m)}
                    >
                      Sửa / báo chưa phù hợp
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      iconStart={<Trash2 size={15} />}
                      onClick={() => onStartDelete(m)}
                    >
                      Xoá
                    </Button>
                  </div>
                </GlassSurface>
              );
            })}
          </div>
        </WorkspaceScroll>
      )}
    </section>
  );
}
