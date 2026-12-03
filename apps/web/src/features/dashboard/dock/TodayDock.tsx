import { ArrowRight, History, Sparkles } from "lucide-react";
import { Button, ClayButton, compliance, GlassSurface, ProgressBar, Sheet } from "../../../design-system";
import type { SessionStatus } from "../../auth";
import type { HubLearnerViewModel } from "../adapters/hubViewModel";
import styles from "./TodayDock.module.css";

const REGISTER_HREF = `/login?mode=register&next=${encodeURIComponent("/study")}`;

export interface TodayDockProps {
  sessionStatus: SessionStatus;
  displayName?: string;
  viewModel: HubLearnerViewModel | null;
  viewModelStatus: "idle" | "loading" | "ready";
  reduced: boolean;
  continueOpen: boolean;
  onOpenContinue: () => void;
  onCloseContinue: () => void;
}

export function TodayDock({
  sessionStatus,
  displayName,
  viewModel,
  viewModelStatus,
  reduced,
  continueOpen,
  onOpenContinue,
  onCloseContinue,
}: TodayDockProps) {
  const learner = sessionStatus === "learner";
  const teacher = sessionStatus === "teacher";
  const name = displayName?.trim();
  const continueItems = viewModel?.continueItems ?? [];

  const learnerPrimary = viewModel?.primaryAction ?? {
    label: viewModelStatus === "loading" ? "Mở lộ trình hôm nay" : "Lập kế hoạch tuần",
    href: "/study",
    module: "study" as const,
    reason:
      viewModelStatus === "loading"
        ? "Đang kiểm tra kế hoạch và tiến độ hôm nay…"
        : "Thiết lập mục tiêu để AIELTS gợi ý kế hoạch tuần phù hợp.",
  };

  const leadMessage =
    sessionStatus === "loading"
      ? "Đang kiểm tra phiên đăng nhập…"
      : teacher
        ? "Hàng chờ duyệt điểm và báo cáo tuần ở cổng giáo viên."
        : learner
          ? `${name ? `Chào ${name}! ` : ""}${learnerPrimary.reason}`
          : "Khám phá AIELTS: chạm vào một mô hình quanh ACE để thử ngay.";

  return (
    <>
      <div
        className={styles.dockWrap}
        data-reduced={reduced ? "true" : undefined}
        data-signed-in={learner || teacher ? "true" : undefined}
      >
        <GlassSurface tier="chrome" radius="pill" padding="none" className={styles.dock}>
          <span className={styles.dockLead}>
            <Sparkles size={16} aria-hidden="true" className={styles.dockSpark} />
            <span className={styles.dockLeadText}>{leadMessage}</span>
          </span>

          {sessionStatus === "loading" ? null : teacher ? (
            <ClayButton
              to="/teacher"
              className={styles.primaryCta}
              iconEnd={<ArrowRight size={16} aria-hidden="true" />}
            >
              <span className={styles.primaryLabel}>Vào cổng giáo viên</span>
            </ClayButton>
          ) : learner ? (
            <span className={styles.dockActions}>
              {continueItems.length > 0 ? (
                <Button
                  variant="ghost"
                  iconStart={<History size={16} aria-hidden="true" />}
                  aria-expanded={continueOpen}
                  onClick={onOpenContinue}
                >
                  Tiếp tục ({continueItems.length})
                </Button>
              ) : (
                <Button to="/reports" variant="ghost">
                  Báo cáo
                </Button>
              )}
              <ClayButton
                to={learnerPrimary.href}
                className={styles.primaryCta}
                iconEnd={<ArrowRight size={16} aria-hidden="true" />}
              >
                <span className={styles.primaryLabel} title={learnerPrimary.label}>
                  {learnerPrimary.label}
                </span>
              </ClayButton>
            </span>
          ) : (
            <ClayButton
              tone="coral"
              to={REGISTER_HREF}
              className={styles.primaryCta}
              iconEnd={<ArrowRight size={16} aria-hidden="true" />}
            >
              <span className={styles.primaryLabel}>Bắt đầu lộ trình miễn phí</span>
            </ClayButton>
          )}
        </GlassSurface>
        <p className={styles.compliance}>
          {compliance.BRAND_DISCLAIMER} {compliance.AI_SCORE_DISCLAIMER}
        </p>
      </div>

      <Sheet
        open={learner && continueOpen}
        onClose={onCloseContinue}
        side="right"
        title="Tiếp tục phần đang làm"
        description="Các phiên ôn, bài thi thử và buổi học chưa hoàn tất gần đây."
      >
        {continueItems.length > 0 ? (
          <ul className={styles.continueList}>
            {continueItems.map((item) => (
              <li key={item.id}>
                <GlassSurface as="article" tier="card" radius="lg" padding="md" className={styles.continueCard}>
                  <div className={styles.continueTop}>
                    <span className={styles.moduleTag} data-module={item.module}>
                      <span className={styles.moduleDot} aria-hidden="true" />
                      {item.moduleLabel}
                    </span>
                  </div>
                  <h3 className={styles.continueTitle}>{item.title}</h3>
                  <p className={styles.continueCheckpoint}>{item.checkpoint}</p>
                  {item.progressPercent !== null ? (
                    <ProgressBar value={item.progressPercent} label={`Tiến độ ${item.title}`} />
                  ) : null}
                  <div className={styles.continueFooter}>
                    <Button
                      to={item.href}
                      variant="secondary"
                      size="sm"
                      iconEnd={<ArrowRight size={15} aria-hidden="true" />}
                    >
                      Mở tiếp
                    </Button>
                  </div>
                </GlassSurface>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.continueCheckpoint}>Hiện không còn phần nào đang làm dở.</p>
        )}
      </Sheet>
    </>
  );
}
