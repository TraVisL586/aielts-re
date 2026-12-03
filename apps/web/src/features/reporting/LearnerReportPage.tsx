import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Mascot, useMascotPhase, type MascotState } from "../../brand";
import {
  Button,
  EstimateNotice,
  Field,
  GlassSurface,
  Input,
  PageHeader,
  PendingReviewNotice,
} from "../../design-system";
import { query } from "../../services/reportingService";
import type { Skill, WeeklyReport } from "../../types/reporting";
import { useSession } from "../auth";
import { LearnerHistory } from "./LearnerHistory";
import { LearnerStudyTime, type StudyTime } from "./LearnerStudyTime";
import { LearnerSubmissionSummary, PublishedEvidence } from "./ReportEvidence";
import { PracticeRecommendation, practiceRecommendationKey } from "./PracticeRecommendation";
import { ReportProgress } from "./ReportProgress";
import { ReportChatLauncher } from "./ReportChat";
import {
  Band,
  dateTime,
  LoadNotice,
  mondayInReportZone,
  REPORT_TZ,
  SKILLS,
  useUc10Resource,
  weekMonday,
} from "./shared";
import styles from "./reporting.module.css";

const REPORT_MASCOT_MAP: Partial<Record<"loading" | "error" | "empty" | "pending" | "ready", MascotState>> = {
  loading: "searching",
  error: "error",
  empty: "idle",
  pending: "encourage",
  ready: "static",
};

export function LearnerReportPage() {
  const actorId = useSession().identity?.actorId;
  const [params, setParams] = useSearchParams();
  const submissionId = params.get("submission");
  const revision = params.get("revision") ?? undefined;
  const selectedWeek = params.get("week");
  const week =
    selectedWeek && /^\d{4}-\d{2}-\d{2}$/.test(selectedWeek) && Number.isFinite(Date.parse(selectedWeek))
      ? weekMonday(selectedWeek)
      : mondayInReportZone();
  const [refreshVersion, setRefreshVersion] = useState(0);
  const state = useUc10Resource<WeeklyReport>(
    query("/reports/weekly", {
      learner_id: actorId,
      week_start: week,
      timezone: REPORT_TZ,
    }),
  );
  const studyTime = useUc10Resource<StudyTime>(query("/reports/study-overview", { week_start: week }), refreshVersion);
  const pendingCount = state.data?.processing_status_counts.awaiting_teacher ?? 0;
  const mascotPhase = state.loading
    ? "loading"
    : state.error
      ? "error"
      : pendingCount > 0
        ? "pending"
        : state.data?.empty
          ? "empty"
          : "ready";
  const mascot = useMascotPhase(REPORT_MASCOT_MAP, mascotPhase, `${week}:${mascotPhase}`);

  return (
    <div className={styles.page}>
      <div className={styles.hero}>
        <PageHeader
          title="Báo cáo tiến độ học tập"
          description="Theo dõi thời gian luyện, điểm đã công bố và các tiêu chí cần cải thiện."
        />
        <Mascot state={mascot} size={96} className={styles.heroAce} />
      </div>
      <GlassSurface tier="panel" padding="md" radius="lg" className={styles.controls}>
        <Field label="Tuần báo cáo">
          <Input
            type="date"
            value={week}
            onChange={(event) => {
              if (!event.target.value || !Number.isFinite(Date.parse(event.target.value))) return;
              const next = new URLSearchParams(params);
              next.set("week", weekMonday(event.target.value));
              setParams(next, { replace: true });
            }}
          />
        </Field>
        <Button
          disabled={state.loading}
          onClick={() => {
            state.refresh();
            setRefreshVersion((value) => value + 1);
          }}
        >
          Làm mới báo cáo
        </Button>
        <Button to="/account" variant="ghost">
          Dữ liệu học tập
        </Button>
      </GlassSurface>
      <EstimateNotice />
      <LearnerStudyTime state={studyTime} />
      <LoadNotice {...state} />
      {state.data && <ReportContent key={`${actorId}:${week}`} report={state.data} week={week} />}
      {submissionId && (
        <LearnerSubmissionSummary id={submissionId} revision={revision} refreshVersion={refreshVersion} />
      )}
      <ReportChatLauncher week={week} />
      <LearnerHistory
        key={actorId}
        refreshVersion={refreshVersion}
        anchorReady={!state.loading && !studyTime.loading}
      />
    </div>
  );
}

function ReportContent({ report, week }: { report: WeeklyReport; week: string }) {
  const skills = (Object.keys(SKILLS) as Skill[]).filter((skill) => report.trend[skill]?.length);
  const pending = report.processing_status_counts.awaiting_teacher ?? 0;
  return (
    <>
      <p className={styles.period}>
        {dateTime(report.start_at, report.timezone)} đến trước {dateTime(report.end_at, report.timezone)}
        {" · Cập nhật "}
        {dateTime(report.as_of, report.timezone)}
      </p>
      {report.empty && <p role="status">Chưa ghi nhận dữ liệu trong tuần này.</p>}
      {pending > 0 && <PendingReviewNotice>{pending} bài đang chờ giáo viên duyệt.</PendingReviewNotice>}
      <div className={styles.reportSummary}>
        <div className={styles.stack}>
          <GlassSurface as="section" tier="solid" padding="lg" radius="lg" className={styles.stack}>
            <h2>Kết quả đã công bố</h2>
            <p>{report.submission_count} bài nộp trong tuần.</p>
            {skills.length === 0 ? (
              <p>Chưa có điểm công bố trong tuần này.</p>
            ) : (
              skills.map((skill) => (
                <section key={skill}>
                  <h3>{SKILLS[skill]}</h3>
                  <ul className={styles.publishedList}>
                    {report.trend[skill].map((score) => (
                      <li key={score.assessment_id}>
                        <Link to={query("/reports", { week, submission: score.submission_id })}>
                          Bài {score.submission_id}
                        </Link>
                        <Band value={score.overall_band} source={score.score_source} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))
            )}
          </GlassSurface>
          <GlassSurface as="section" tier="solid" padding="lg" radius="lg" className={styles.stack}>
            <h2>Hoạt động và kế hoạch</h2>
            <ReportProgress report={report} />
          </GlassSurface>
          <GlassSurface as="section" tier="solid" padding="lg" radius="lg" className={styles.stack}>
            <h2>Tiêu chí cần cải thiện</h2>
            {report.insights?.status === "verified" && <p>Nhận xét đã đối chiếu với minh chứng.</p>}
            {report.insights?.status === "fallback" && <p>Nhận xét theo mẫu từ điểm đã công bố.</p>}
            {!report.weaknesses.length && <p>Chưa có đủ minh chứng để đưa nhận xét.</p>}
            {report.weaknesses.map((item) => (
              <article key={item.evidence.ref} id={"uc10-evidence-" + item.evidence.ref}>
                <p>{item.observation}</p>
                <ul aria-label="Bài làm làm căn cứ">
                  {[item.evidence, ...(item.supporting_evidence ?? [])].map((evidence) => (
                    <li key={evidence.ref}>
                      <PublishedEvidence evidence={evidence} />
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </GlassSurface>
        </div>
        <GlassSurface as="section" tier="solid" padding="lg" radius="lg" className={styles.stack}>
          <h2>Đề xuất tuần sau</h2>
          {!report.next_week_recommendations.length && <p>Chưa có đề xuất từ dữ liệu tuần này.</p>}
          {report.next_week_recommendations.map((item) => (
            <PracticeRecommendation key={practiceRecommendationKey(item)} item={item} showEvidenceLink />
          ))}
        </GlassSurface>
      </div>
    </>
  );
}
