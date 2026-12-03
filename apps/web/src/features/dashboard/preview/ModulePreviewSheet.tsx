import { ArrowRight } from "lucide-react";
import {
  Button,
  compliance,
  EstimateLabel,
  EstimateNotice,
  formatBand,
  GlassSurface,
  LoadingState,
  PendingReviewNotice,
  ProgressBar,
  SegmentedControl,
  Sheet,
  StatusBadge,
} from "../../../design-system";
import type { SessionStatus } from "../../auth";
import type { HubLearnerViewModel } from "../adapters/hubViewModel";
import type { ModuleId } from "../stage3d/types";
import { GUEST_ACCESS_LABEL, STATIONS } from "../stations";
import styles from "./ModulePreviewSheet.module.css";

export interface ModulePreviewSheetProps {
  moduleId: ModuleId | null;
  sessionStatus: SessionStatus;
  viewModel: HubLearnerViewModel | null;
  viewModelStatus: "idle" | "loading" | "ready";
  onChangeModule: (next: ModuleId) => void;
  onClose: () => void;
}

interface ModuleMeta {
  title: string;
  tagline: string;
  href: string;
}

function getModuleMeta(moduleId: ModuleId): ModuleMeta {
  if (moduleId === "reports") {
    return {
      title: "Báo cáo tiến độ",
      tagline: "Điểm đã công bố, minh chứng tiêu chí và đề xuất tuần tiếp theo.",
      href: "/reports",
    };
  }
  const station = STATIONS.find((item) => item.id === moduleId);
  return {
    title: station?.title ?? "Module",
    tagline: station?.description ?? "",
    href: station?.href ?? "/",
  };
}

const STUDY_REPORTS_OPTIONS = [
  { value: "study" as const, label: "Lộ trình học" },
  { value: "reports" as const, label: "Báo cáo" },
];

export function ModulePreviewSheet({
  moduleId,
  sessionStatus,
  viewModel,
  viewModelStatus,
  onChangeModule,
  onClose,
}: ModulePreviewSheetProps) {
  const meta = moduleId ? getModuleMeta(moduleId) : null;
  const learner = sessionStatus === "learner";
  const teacher = sessionStatus === "teacher";
  const isStudyOrReports = moduleId === "study" || moduleId === "reports";

  const description =
    moduleId && !learner && !teacher && moduleId !== "reports"
      ? `${meta?.tagline ?? ""} ${GUEST_ACCESS_LABEL[STATIONS.find((s) => s.id === moduleId)?.guestAccess ?? "open"]}.`
      : meta?.tagline;

  return (
    <Sheet open={moduleId !== null} onClose={onClose} side="right" title={meta?.title ?? ""} description={description}>
      {moduleId ? (
        <div className={styles.body}>
          {learner && isStudyOrReports ? (
            <SegmentedControl
              label="Chuyển giữa Lộ trình học và Báo cáo"
              options={STUDY_REPORTS_OPTIONS}
              value={moduleId}
              onChange={(value) => onChangeModule(value)}
              className={styles.switcher}
            />
          ) : null}

          {learner ? (
            <LearnerPreviewBody
              moduleId={moduleId}
              viewModel={viewModel}
              loading={viewModelStatus === "loading" && !viewModel}
            />
          ) : teacher ? (
            <TeacherPreviewBody moduleId={moduleId} />
          ) : (
            <GuestPreviewBody moduleId={moduleId} />
          )}
        </div>
      ) : null}
    </Sheet>
  );
}

function LearnerPreviewBody({
  moduleId,
  viewModel,
  loading,
}: {
  moduleId: ModuleId;
  viewModel: HubLearnerViewModel | null;
  loading: boolean;
}) {
  if (loading) {
    return <LoadingState label="Đang tải tóm tắt từ dữ liệu thật…" lines={4} />;
  }

  const preview = viewModel?.preview;

  if (moduleId === "vocabulary") {
    const vocab = preview?.vocabulary;
    return (
      <>
        <div className={styles.section}>
          {!vocab || !vocab.available ? (
            <GlassSurface tier="panel" padding="md" radius="lg">
              <p className={styles.muted}>
                Chưa kết nối được kho từ vựng lúc này. Bạn vẫn có thể mở trang Từ vựng để tra cứu và ôn tập.
              </p>
            </GlassSurface>
          ) : (
            <>
              <div className={styles.metricGrid}>
                {vocab.due !== null ? (
                  <GlassSurface tier="card" padding="md" radius="lg" className={styles.metricBox}>
                    <span className={styles.metricValue}>{vocab.due} thẻ</span>
                    <span className={styles.metricLabel}>
                      Đến hạn hôm nay{vocab.overdue && vocab.overdue > 0 ? ` (${vocab.overdue} quá hạn)` : ""}
                    </span>
                  </GlassSurface>
                ) : null}
                {vocab.total !== null ? (
                  <GlassSurface tier="card" padding="md" radius="lg" className={styles.metricBox}>
                    <span className={styles.metricValue}>{vocab.total} thẻ</span>
                    <span className={styles.metricLabel}>Tổng thẻ đang lưu</span>
                  </GlassSurface>
                ) : null}
                {vocab.retentionPercent !== null ? (
                  <GlassSurface tier="card" padding="md" radius="lg" className={styles.metricBox}>
                    <span className={styles.metricValue}>{vocab.retentionPercent}%</span>
                    <span className={styles.metricLabel}>Tỉ lệ ghi nhớ</span>
                  </GlassSurface>
                ) : null}
                {vocab.streakDays !== null ? (
                  <GlassSurface tier="card" padding="md" radius="lg" className={styles.metricBox}>
                    <span className={styles.metricValue}>{vocab.streakDays} ngày</span>
                    <span className={styles.metricLabel}>Chuỗi ôn tập</span>
                  </GlassSurface>
                ) : null}
              </div>

              {vocab.activeSession ? (
                <GlassSurface tier="panel" padding="md" radius="lg" className={styles.section}>
                  <h3 className={styles.cardTitle}>Buổi ôn đang dở</h3>
                  {vocab.activeSession.total > 0 ? (
                    <>
                      <p className={styles.muted}>
                        Đã hoàn thành {vocab.activeSession.completed}/{vocab.activeSession.total} lượt.
                      </p>
                      <ProgressBar
                        value={vocab.activeSession.completed}
                        max={vocab.activeSession.total}
                        label="Tiến độ buổi ôn từ vựng"
                      />
                    </>
                  ) : null}
                  <div>
                    <Button to={vocab.activeSession.href} size="sm">
                      Tiếp tục buổi ôn
                    </Button>
                  </div>
                </GlassSurface>
              ) : null}
            </>
          )}
          <p className={styles.notice}>{compliance.SM2_DECOUPLE_NOTICE}</p>
        </div>

        <div className={styles.footer}>
          <Button
            to="/vocabulary"
            size="lg"
            className={styles.primaryAction}
            iconEnd={<ArrowRight size={17} aria-hidden="true" />}
          >
            Mở kho từ vựng
          </Button>
        </div>
      </>
    );
  }

  if (moduleId === "writing") {
    const writing = preview?.writing;
    const latest = writing?.latestSubmission;
    const isPendingReview = latest?.processingStatus === "awaiting_teacher";
    const isRegradeRequired = latest?.processingStatus === "regrade_required";
    const isProcessing = latest?.processingStatus === "queued" || latest?.processingStatus === "running";
    const isIncomplete = latest?.processingStatus === "failed" || latest?.processingStatus === "interrupted";
    const hasLatestBand = Boolean(
      latest && !isPendingReview && !isRegradeRequired && !isIncomplete && latest.overallBand !== null,
    );
    const hasWeakestBand = writing?.weakestWriting?.band != null;

    return (
      <>
        <div className={styles.section}>
          {!writing || !writing.available ? (
            <GlassSurface tier="panel" padding="md" radius="lg">
              <p className={styles.muted}>
                Chưa tải được tiến độ Writing lúc này. Bạn vẫn có thể chọn đề và luyện viết ngay.
              </p>
            </GlassSurface>
          ) : (
            <>
              {writing.nextActivity ? (
                <GlassSurface tier="panel" padding="md" radius="lg" className={styles.section}>
                  <div className={styles.rowBetween}>
                    <h3 className={styles.cardTitle}>{writing.nextActivity.title}</h3>
                    <StatusBadge tone={writing.nextActivity.inProgress ? "warning" : "info"}>
                      {writing.nextActivity.inProgress ? "Đang làm dở" : "Trong kế hoạch"}
                    </StatusBadge>
                  </div>
                  {writing.nextActivity.minutes > 0 ? (
                    <p className={styles.muted}>Thời lượng dự kiến: {writing.nextActivity.minutes} phút.</p>
                  ) : null}
                  <div>
                    <Button to={writing.nextActivity.href} size="sm">
                      {writing.nextActivity.inProgress ? "Tiếp tục buổi viết" : "Bắt đầu buổi viết"}
                    </Button>
                  </div>
                </GlassSurface>
              ) : null}

              {latest ? (
                <GlassSurface tier="card" padding="md" radius="lg" className={styles.section}>
                  <div className={styles.rowBetween}>
                    <h3 className={styles.cardTitle}>{latest.title}</h3>
                    {isProcessing ? <StatusBadge tone="info">Đang chấm bài</StatusBadge> : null}
                    {isRegradeRequired ? <StatusBadge tone="warning">Chờ chấm lại</StatusBadge> : null}
                    {isIncomplete ? <StatusBadge tone="warning">Chưa hoàn tất</StatusBadge> : null}
                  </div>
                  {isPendingReview ? (
                    <PendingReviewNotice />
                  ) : hasLatestBand && latest.overallBand !== null ? (
                    <div className={styles.bandRow}>
                      <EstimateLabel
                        value={latest.overallBand}
                        kind={latest.scoreSource === "teacher_approved" ? "teacher-approved" : "ai"}
                        caption="Writing gần nhất"
                      />
                    </div>
                  ) : null}
                  <div>
                    <Button to={latest.href} variant="ghost" size="sm">
                      Xem trong báo cáo
                    </Button>
                  </div>
                </GlassSurface>
              ) : null}

              {writing.weakestWriting ? (
                <GlassSurface tier="panel" padding="md" radius="lg" className={styles.section}>
                  <div className={styles.rowBetween}>
                    <h3 className={styles.cardTitle}>Tiêu chí cần ưu tiên: {writing.weakestWriting.criterion}</h3>
                    {writing.weakestWriting.band !== null ? (
                      <EstimateLabel
                        value={writing.weakestWriting.band}
                        kind={writing.weakestWriting.scoreSource === "teacher_approved" ? "teacher-approved" : "ai"}
                        size="sm"
                        caption={writing.weakestWriting.criterion}
                      />
                    ) : null}
                  </div>
                  <p className={styles.muted}>{writing.weakestWriting.observation}</p>
                </GlassSurface>
              ) : null}

              {hasLatestBand || hasWeakestBand ? <EstimateNotice variant="compact" /> : null}

              {!writing.nextActivity && !latest && !writing.weakestWriting ? (
                <GlassSurface tier="panel" padding="md" radius="lg">
                  <p className={styles.muted}>
                    Chưa có bài Writing gần đây. Chọn một đề Task 1 hoặc Task 2 để bắt đầu.
                  </p>
                </GlassSurface>
              ) : null}
            </>
          )}
        </div>

        <div className={styles.footer}>
          <Button
            to="/writing"
            size="lg"
            className={styles.primaryAction}
            iconEnd={<ArrowRight size={17} aria-hidden="true" />}
          >
            Mở phòng luyện Writing
          </Button>
        </div>
      </>
    );
  }

  if (moduleId === "speaking") {
    const speaking = preview?.speaking;
    return (
      <>
        <div className={styles.section}>
          {!speaking || !speaking.available ? (
            <GlassSurface tier="panel" padding="md" radius="lg">
              <p className={styles.muted}>
                Chưa tải được trạng thái Speaking lúc này. Bạn vẫn có thể mở phòng luyện nói.
              </p>
            </GlassSurface>
          ) : (
            <>
              {speaking.activeMock ? (
                <GlassSurface tier="card" padding="md" radius="lg" className={styles.section}>
                  <div className={styles.rowBetween}>
                    <h3 className={styles.cardTitle}>Bài thi thử đang dở · Part {speaking.activeMock.part}</h3>
                    <StatusBadge tone="warning">Đang mở</StatusBadge>
                  </div>
                  <p className={styles.muted}>Đã ghi nhận {speaking.activeMock.turnsCount} lượt trả lời.</p>
                  <ProgressBar
                    value={Math.min(95, Math.round((speaking.activeMock.turnsCount / 9) * 100))}
                    label="Tiến độ bài thi thử Speaking"
                  />
                  <div>
                    <Button to={speaking.activeMock.href} size="sm">
                      Tiếp tục thi thử
                    </Button>
                  </div>
                </GlassSurface>
              ) : null}

              {speaking.latestAttempt ? (
                <GlassSurface tier="panel" padding="md" radius="lg" className={styles.section}>
                  <h3 className={styles.cardTitle}>{speaking.latestAttempt.topicTitle || "Lượt Speaking gần nhất"}</h3>
                  {speaking.latestAttempt.overall !== null ? (
                    <>
                      <div className={styles.bandRow}>
                        <EstimateLabel value={speaking.latestAttempt.overall} kind="ai" caption="Speaking gần nhất" />
                      </div>
                      <EstimateNotice variant="compact" />
                    </>
                  ) : (
                    <p className={styles.muted}>Phiên gần nhất đang chờ kết quả chấm.</p>
                  )}
                </GlassSurface>
              ) : null}

              {speaking.nextActivity ? (
                <GlassSurface tier="panel" padding="md" radius="lg" className={styles.section}>
                  <h3 className={styles.cardTitle}>Buổi trong lộ trình: {speaking.nextActivity.title}</h3>
                  <div>
                    <Button to={speaking.nextActivity.href} size="sm">
                      Mở buổi Speaking theo lộ trình
                    </Button>
                  </div>
                </GlassSurface>
              ) : null}

              {!speaking.activeMock && !speaking.latestAttempt && !speaking.nextActivity ? (
                <GlassSurface tier="panel" padding="md" radius="lg">
                  <p className={styles.muted}>
                    Chưa có lượt Speaking gần đây. Bạn có thể luyện từng Part hoặc thi thử đủ 3 phần.
                  </p>
                </GlassSurface>
              ) : null}
            </>
          )}
        </div>

        <div className={styles.footer}>
          <Button
            to="/speaking"
            size="lg"
            className={styles.primaryAction}
            iconEnd={<ArrowRight size={17} aria-hidden="true" />}
          >
            Mở phòng Speaking
          </Button>
        </div>
      </>
    );
  }

  if (moduleId === "study") {
    const study = preview?.study;
    return (
      <>
        <div className={styles.section}>
          {!study || !study.available ? (
            <GlassSurface tier="panel" padding="md" radius="lg">
              <p className={styles.muted}>Chưa tải được dữ liệu lộ trình học lúc này.</p>
            </GlassSurface>
          ) : (
            <>
              {study.proposal ? (
                <GlassSurface tier="card" padding="md" radius="lg" className={styles.section}>
                  <div className={styles.rowBetween}>
                    <h3 className={styles.cardTitle}>
                      {study.proposal.needsReview ? "Đề xuất kế hoạch cần cập nhật" : "Có đề xuất kế hoạch mới"}
                    </h3>
                    <StatusBadge tone="warning">Chờ duyệt</StatusBadge>
                  </div>
                  <p className={styles.muted}>Xem đối chiếu thay đổi trước khi áp dụng vào lịch tuần.</p>
                  <div>
                    <Button to={study.proposal.href} size="sm">
                      Xem đề xuất
                    </Button>
                  </div>
                </GlassSurface>
              ) : null}

              {study.hasAppliedPlan ? (
                <GlassSurface tier="panel" padding="md" radius="lg" className={styles.section}>
                  <div className={styles.rowBetween}>
                    <h3 className={styles.cardTitle}>Kế hoạch tuần đang áp dụng</h3>
                    {study.targetBand !== null ? (
                      <StatusBadge tone="info">Mục tiêu bạn đặt: {formatBand(study.targetBand)}</StatusBadge>
                    ) : null}
                  </div>
                  {study.weeklyProgressPercent !== null && study.totalActivities !== null ? (
                    <>
                      <p className={styles.muted}>
                        Hoàn thành {study.completedActivities ?? 0}/{study.totalActivities} buổi (
                        {study.weeklyProgressPercent}%).
                      </p>
                      <ProgressBar value={study.weeklyProgressPercent} label="Tiến độ kế hoạch tuần" />
                    </>
                  ) : null}
                  {study.nextActivity ? (
                    <div className={styles.section}>
                      <p className={styles.muted}>
                        Bước tiếp theo: <strong>{study.nextActivity.title}</strong>
                        {study.nextActivity.minutes > 0 ? ` · ${study.nextActivity.minutes} phút` : ""}
                      </p>
                      <div>
                        <Button to={study.nextActivity.href} size="sm">
                          {study.nextActivity.inProgress ? "Tiếp tục buổi học" : "Bắt đầu buổi học"}
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </GlassSurface>
              ) : (
                <GlassSurface tier="panel" padding="md" radius="lg">
                  <p className={styles.muted}>
                    {study.hasGoal
                      ? "Đã lưu mục tiêu học tập. Mở Lộ trình học để tạo và áp dụng kế hoạch tuần."
                      : "Chưa có mục tiêu và kế hoạch tuần. Hãy thiết lập mục tiêu band để bắt đầu."}
                  </p>
                </GlassSurface>
              )}
            </>
          )}
        </div>

        <div className={styles.footer}>
          <Button
            to="/study"
            size="lg"
            className={styles.primaryAction}
            iconEnd={<ArrowRight size={17} aria-hidden="true" />}
          >
            Mở lộ trình học
          </Button>
        </div>
      </>
    );
  }

  // reports
  const reports = preview?.reports;
  const hasMeanBand = Boolean(reports?.meanBands.writing || reports?.meanBands.speaking);
  const hasWeakestBand = reports?.weakestObservation?.band != null;
  return (
    <>
      <div className={styles.section}>
        {!reports || !reports.available ? (
          <GlassSurface tier="panel" padding="md" radius="lg">
            <p className={styles.muted}>Chưa tải được báo cáo tiến độ lúc này.</p>
          </GlassSurface>
        ) : (
          <>
            {reports.awaitingTeacherCount > 0 ? (
              <PendingReviewNotice>{reports.awaitingTeacherCount} bài đang chờ giáo viên duyệt.</PendingReviewNotice>
            ) : null}

            {reports.empty ? (
              <GlassSurface tier="panel" padding="md" radius="lg">
                <p className={styles.muted}>Chưa có bài nộp nào được ghi nhận trong tuần này.</p>
              </GlassSurface>
            ) : (
              <>
                <div className={styles.metricGrid}>
                  {reports.submissionCount !== null ? (
                    <GlassSurface tier="card" padding="md" radius="lg" className={styles.metricBox}>
                      <span className={styles.metricValue}>{reports.submissionCount} bài</span>
                      <span className={styles.metricLabel}>Bài nộp trong tuần</span>
                    </GlassSurface>
                  ) : null}
                  {reports.teacherReviewedCount > 0 ? (
                    <GlassSurface tier="card" padding="md" radius="lg" className={styles.metricBox}>
                      <span className={styles.metricValue}>{reports.teacherReviewedCount} bài</span>
                      <span className={styles.metricLabel}>Giáo viên đã duyệt</span>
                    </GlassSurface>
                  ) : null}
                </div>

                {hasMeanBand && reports.meanBands ? (
                  <GlassSurface tier="panel" padding="md" radius="lg" className={styles.section}>
                    <h3 className={styles.cardTitle}>Điểm trung bình tuần đã công bố</h3>
                    <div className={styles.bandRow}>
                      {reports.meanBands.writing ? (
                        <EstimateLabel
                          value={reports.meanBands.writing.value}
                          kind={reports.meanBands.writing.kind}
                          size="sm"
                          caption="Writing"
                        />
                      ) : null}
                      {reports.meanBands.speaking ? (
                        <EstimateLabel
                          value={reports.meanBands.speaking.value}
                          kind={reports.meanBands.speaking.kind}
                          size="sm"
                          caption="Speaking"
                        />
                      ) : null}
                    </div>
                  </GlassSurface>
                ) : null}

                {reports.weakestObservation ? (
                  <GlassSurface tier="panel" padding="md" radius="lg" className={styles.section}>
                    <div className={styles.rowBetween}>
                      <h3 className={styles.cardTitle}>
                        {reports.weakestObservation.skill === "writing" ? "Writing" : "Speaking"} ·{" "}
                        {reports.weakestObservation.criterion}
                      </h3>
                      {reports.weakestObservation.band !== null ? (
                        <EstimateLabel
                          value={reports.weakestObservation.band}
                          kind={
                            reports.weakestObservation.scoreSource === "teacher_approved" ? "teacher-approved" : "ai"
                          }
                          size="sm"
                        />
                      ) : null}
                    </div>
                    <p className={styles.muted}>{reports.weakestObservation.observation}</p>
                  </GlassSurface>
                ) : null}

                {hasMeanBand || hasWeakestBand ? <EstimateNotice variant="compact" /> : null}
              </>
            )}
          </>
        )}
      </div>

      <div className={styles.footer}>
        <Button
          to="/reports"
          size="lg"
          className={styles.primaryAction}
          iconEnd={<ArrowRight size={17} aria-hidden="true" />}
        >
          Mở báo cáo chi tiết
        </Button>
      </div>
    </>
  );
}

function GuestPreviewBody({ moduleId }: { moduleId: ModuleId }) {
  if (moduleId === "writing") {
    return (
      <>
        <GlassSurface tier="panel" padding="md" radius="lg" className={styles.section}>
          <h3 className={styles.cardTitle}>Dùng thử chấm bài với đề có sẵn</h3>
          <p className={styles.muted}>
            Chọn đề Task 1 hoặc Task 2, viết bài và nhận phân tích theo 4 tiêu chí. Số từ và trích dẫn dẫn chứng được hệ
            thống kiểm chứng độc lập.
          </p>
          <p className={styles.notice}>{compliance.GUEST_RESULT_NOT_SAVED}</p>
        </GlassSurface>
        <div className={styles.footer}>
          <Button
            to="/writing"
            size="lg"
            className={styles.primaryAction}
            iconEnd={<ArrowRight size={17} aria-hidden="true" />}
          >
            Chọn đề Writing dùng thử
          </Button>
        </div>
      </>
    );
  }

  if (moduleId === "speaking") {
    return (
      <>
        <GlassSurface tier="panel" padding="md" radius="lg" className={styles.section}>
          <h3 className={styles.cardTitle}>Luyện nói từng câu với giám khảo AI</h3>
          <p className={styles.muted}>
            Khách có thể ôn từng câu theo chủ đề trong chế độ Ôn tập (có hạn mức lượt dùng thử trên mỗi thiết bị). Đăng
            nhập để mở phòng thi thử 3 Part và lưu bản ghi.
          </p>
          <p className={styles.notice}>{compliance.GUEST_RESULT_NOT_SAVED}</p>
        </GlassSurface>
        <div className={styles.footer}>
          <Button
            to="/speaking?mode=review"
            size="lg"
            className={styles.primaryAction}
            iconEnd={<ArrowRight size={17} aria-hidden="true" />}
          >
            Luyện Speaking dùng thử
          </Button>
        </div>
      </>
    );
  }

  if (moduleId === "vocabulary") {
    return (
      <>
        <GlassSurface tier="panel" padding="md" radius="lg" className={styles.section}>
          <h3 className={styles.cardTitle}>Tra từ điển theo ngữ cảnh</h3>
          <p className={styles.muted}>
            Tra nghĩa tiếng Anh, phiên âm và ví dụ ngay không cần tài khoản. Đăng nhập để lưu thẻ vào sổ tay và ôn ngắt
            quãng SM-2.
          </p>
          <p className={styles.notice}>{compliance.SM2_DECOUPLE_NOTICE}</p>
        </GlassSurface>
        <div className={styles.footer}>
          <Button
            to="/vocabulary"
            size="lg"
            className={styles.primaryAction}
            iconEnd={<ArrowRight size={17} aria-hidden="true" />}
          >
            Tra từ ngay
          </Button>
        </div>
      </>
    );
  }

  // study / reports (requires learner account)
  const registerHref = `/login?mode=register&next=${encodeURIComponent("/study?section=goal")}`;
  const loginNextHref = `/login?next=${encodeURIComponent("/study")}`;
  return (
    <>
      <GlassSurface tier="panel" padding="md" radius="lg" className={styles.section}>
        <h3 className={styles.cardTitle}>Lộ trình học và báo cáo cá nhân</h3>
        <p className={styles.muted}>
          Đặt mục tiêu band, lưu bộ nhớ điểm yếu, nhận kế hoạch tuần thích ứng và theo dõi báo cáo tiến độ.
        </p>
        <p className={styles.notice}>Tính năng này cần tài khoản học viên để lưu lịch sử và kế hoạch của bạn.</p>
      </GlassSurface>
      <div className={styles.footer}>
        <Button
          to={registerHref}
          size="lg"
          className={styles.primaryAction}
          iconEnd={<ArrowRight size={17} aria-hidden="true" />}
        >
          Đăng ký miễn phí để lập lộ trình
        </Button>
        <Button to={loginNextHref} variant="ghost">
          Đã có tài khoản? Đăng nhập
        </Button>
      </div>
    </>
  );
}

function TeacherPreviewBody({ moduleId }: { moduleId: ModuleId }) {
  const href = moduleId === "study" || moduleId === "reports" ? "/teacher" : `/${moduleId}`;
  return (
    <>
      <GlassSurface tier="panel" padding="md" radius="lg" className={styles.section}>
        <p className={styles.muted}>
          Bạn đang đăng nhập bằng tài khoản giáo viên. Hàng chờ duyệt điểm, bài hội đồng và báo cáo lớp nằm ở cổng giáo
          viên.
        </p>
      </GlassSurface>
      <div className={styles.footer}>
        <Button
          to={href}
          size="lg"
          className={styles.primaryAction}
          iconEnd={<ArrowRight size={17} aria-hidden="true" />}
        >
          {moduleId === "study" || moduleId === "reports"
            ? "Vào cổng giáo viên"
            : `Mở ${getModuleMeta(moduleId).title}`}
        </Button>
      </div>
    </>
  );
}
