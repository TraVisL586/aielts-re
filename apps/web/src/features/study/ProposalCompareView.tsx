import { RefreshCw } from "lucide-react";
import { useState, type ReactNode, type RefObject } from "react";
import { Button, ClayButton, Field, GlassSurface, Input, Select, StatusBadge } from "../../design-system";
import type { Activity, Plan } from "../../services/studyService";
import styles from "./ProposalCompare.module.css";
import { computeProposalDiff, formatDate } from "./studyPresentation";
import { StudyPlanPreview } from "./StudyRoadmap";

const REJECT_PRESETS = ["Quá tải", "Thời điểm chưa phù hợp", "Nội dung chưa phù hợp", "Chưa muốn thay đổi"];

export interface ProposalCompareViewProps {
  sectionRef?: RefObject<HTMLDivElement>;
  current: Plan | undefined;
  proposal: Plan;
  ledger: Activity[];
  today: string;
  busy: boolean;
  open?: boolean;
  collapsible?: boolean;
  rejectError?: string;
  onToggleOpen?: () => void;
  onApprove: () => void;
  onDefer?: () => void;
  onReject: (reason: string) => void;
  onRefreshProposal: () => void;
  renderDetails: (a: Activity) => ReactNode;
}

/**
 * So sánh đề xuất kế hoạch mới với kế hoạch đang áp dụng; chỉ áp dụng khi học viên bấm xác nhận.
 * Lý do từ chối là tùy chọn ở UI; nếu backend trả lỗi validation (422) sẽ hiển thị thẳng trên Field.
 */
export function ProposalCompareView({
  sectionRef,
  current,
  proposal,
  ledger,
  today,
  busy,
  open = true,
  collapsible = false,
  rejectError = "",
  onToggleOpen,
  onApprove,
  onDefer,
  onReject,
  onRefreshProposal,
  renderDetails,
}: ProposalCompareViewProps) {
  const [presetReason, setPresetReason] = useState("");
  const [customReason, setCustomReason] = useState("");
  const diff = computeProposalDiff(current, proposal, ledger);
  const expanded = !collapsible || !current || open;
  const isProposed = proposal.status === "proposed";

  const finalReason = customReason.trim() || presetReason;

  return (
    <GlassSurface
      ref={sectionRef}
      as="section"
      tier="card"
      radius="xl"
      padding="lg"
      className={styles.proposal}
      data-stale={proposal.needs_review ? "true" : undefined}
      aria-label="Đề xuất kế hoạch mới"
    >
      {collapsible && current && onToggleOpen ? (
        <button type="button" className={styles.proposalToggle} aria-expanded={open} onClick={onToggleOpen}>
          <span>{proposal.needs_review ? "Đề xuất cần cập nhật" : "Có đề xuất mới · chưa áp dụng"}</span>
          <small>{open ? "Thu gọn" : "Xem và quyết định"}</small>
        </button>
      ) : null}

      {expanded ? (
        <div className={styles.proposalBody}>
          <div className={styles.proposalHead}>
            <span className={styles.eyebrow}>
              {!isProposed
                ? "ĐỀ XUẤT ĐÃ QUYẾT ĐỊNH · CHỈ XEM"
                : proposal.needs_review
                  ? "ĐỀ XUẤT CẦN CẬP NHẬT"
                  : "ĐỀ XUẤT MỚI · CHƯA ÁP DỤNG"}
            </span>
            <h2>Xem trước thay đổi trước khi áp dụng</h2>
            <p>{proposal.reason}</p>
          </div>

          {!isProposed ? (
            <div className={styles.readOnlyMeta} role="status">
              <StatusBadge tone={proposal.status === "applied" ? "success" : "neutral"}>
                {proposal.status === "applied"
                  ? "Đã áp dụng"
                  : proposal.status === "rejected"
                    ? "Đã từ chối"
                    : "Đã thay thế"}
              </StatusBadge>
              {proposal.decided_at ? <span>Quyết định ngày {formatDate(proposal.decided_at.slice(0, 10))}</span> : null}
              {proposal.reason_rejected ? <span>· Lý do: {proposal.reason_rejected}</span> : null}
            </div>
          ) : null}

          {isProposed && proposal.needs_review ? (
            <div className={styles.warningBox} role="alert">
              <p>
                Đề xuất này đã lỗi thời vì mục tiêu, hồ sơ hoặc ngày hiện tại đã thay đổi. Không thể áp dụng trực tiếp
                bản cũ; hãy cập nhật lại đề xuất mới.
              </p>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                iconStart={<RefreshCw size={16} aria-hidden="true" />}
                onClick={onRefreshProposal}
              >
                Cập nhật lại đề xuất
              </Button>
            </div>
          ) : null}

          <div className={styles.diffGrid} role="group" aria-label="Tác động của đề xuất">
            <div className={styles.diffStat}>
              <strong>{diff.totalActivities} buổi</strong>
              <span>
                Tổng cộng {diff.totalNewMinutes} phút · {diff.weekCount} tuần
              </span>
            </div>
            <div className={styles.diffStat}>
              <strong>{diff.preservedProgressCount} buổi giữ nguyên</strong>
              <span>Đã hoàn thành hoặc đang làm không bị ghi đè</span>
            </div>
            {current ? (
              <div className={styles.diffStat}>
                <strong>
                  +{diff.added.length} thêm · {diff.movedOrResized.length} đổi lịch · −{diff.removed.length} thay
                </strong>
                <span>Giữ nguyên {diff.unchangedCount} buổi chưa làm</span>
              </div>
            ) : (
              <div className={styles.diffStat}>
                <strong>Khởi đầu lộ trình</strong>
                <span>Chưa có kế hoạch đang áp dụng trước đó</span>
              </div>
            )}
            <div className={styles.diffStat}>
              <strong>Ưu tiên: {diff.priorityRatioText}</strong>
              <span>
                {proposal.priorities.length ? "Nhắm các điểm cần cải thiện ưu tiên" : "Kế hoạch khởi đầu / củng cố"}
              </span>
            </div>
          </div>

          {current && (diff.added.length > 0 || diff.movedOrResized.length > 0 || diff.removed.length > 0) ? (
            <details className={styles.detailsBlock}>
              <summary>Xem danh sách thay đổi so với bản hiện tại</summary>
              <div className={styles.diffLists}>
                {diff.added.length > 0 ? (
                  <div>
                    <strong>Thêm mới ({diff.added.length})</strong>
                    <ul>
                      {diff.added.slice(0, 6).map((a) => (
                        <li key={a.id}>
                          {a.title} ({formatDate(a.date)} · {a.minutes} phút)
                        </li>
                      ))}
                      {diff.added.length > 6 ? <li>… và {diff.added.length - 6} buổi khác</li> : null}
                    </ul>
                  </div>
                ) : null}
                {diff.movedOrResized.length > 0 ? (
                  <div>
                    <strong>Dời ngày / đổi thời lượng ({diff.movedOrResized.length})</strong>
                    <ul>
                      {diff.movedOrResized.slice(0, 6).map((item) => (
                        <li key={item.activity.id}>
                          {item.activity.title}: {formatDate(item.prevDate)} ({item.prevMinutes}p) →{" "}
                          {formatDate(item.activity.date)} ({item.activity.minutes}p)
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {diff.removed.length > 0 ? (
                  <div>
                    <strong>Bỏ hoặc thay thế ({diff.removed.length})</strong>
                    <ul>
                      {diff.removed.slice(0, 6).map((a) => (
                        <li key={a.id}>
                          {a.title} ({formatDate(a.date)} · {a.minutes} phút)
                        </li>
                      ))}
                      {diff.removed.length > 6 ? <li>… và {diff.removed.length - 6} buổi khác</li> : null}
                    </ul>
                  </div>
                ) : null}
              </div>
            </details>
          ) : null}

          <details className={styles.detailsBlock}>
            <summary>Xem lộ trình đề xuất từng tuần</summary>
            <StudyPlanPreview key={proposal.id} plan={proposal} today={today} renderDetails={renderDetails} />
          </details>

          {isProposed ? (
            <>
              <div className={styles.actions}>
                <ClayButton tone="primary" disabled={busy || proposal.needs_review} loading={busy} onClick={onApprove}>
                  Áp dụng kế hoạch này
                </ClayButton>
                {onDefer ? (
                  <Button variant="secondary" disabled={busy} onClick={onDefer}>
                    Để sau
                  </Button>
                ) : (
                  <Button variant="secondary" to="/study">
                    Đóng (chưa quyết định)
                  </Button>
                )}
              </div>

              <form
                className={styles.rejectForm}
                onSubmit={(event) => {
                  event.preventDefault();
                  onReject(finalReason);
                }}
              >
                <div className={styles.rejectField}>
                  <Field label="Lý do từ chối (tùy chọn)" error={rejectError || undefined}>
                    <Select
                      aria-label="Lý do từ chối (tùy chọn)"
                      value={presetReason}
                      onChange={(event) => setPresetReason(event.target.value)}
                    >
                      <option value="">Không chọn lý do / để trống</option>
                      {REJECT_PRESETS.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <div className={styles.rejectField}>
                  <Field label="Hoặc ghi chú thêm (tùy chọn)">
                    <Input
                      aria-label="Ghi chú lý do từ chối"
                      placeholder="Ví dụ: tuần tới bận ôn thi môn khác"
                      value={customReason}
                      maxLength={300}
                      onChange={(event) => setCustomReason(event.target.value)}
                    />
                  </Field>
                </div>
                <Button type="submit" variant="secondary" disabled={busy}>
                  Từ chối đề xuất
                </Button>
              </form>
            </>
          ) : (
            <div className={styles.actions}>
              <Button variant="secondary" to="/study">
                Về lộ trình
              </Button>
            </div>
          )}
        </div>
      ) : null}
    </GlassSurface>
  );
}
