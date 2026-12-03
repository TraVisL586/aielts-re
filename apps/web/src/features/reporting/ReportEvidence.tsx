import { Button, Chip, GlassSurface, PendingReviewNotice, ResultFlags } from "../../design-system";
import { useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { query } from "../../services/reportingService";
import type { LearnerSubmissionDetail, ReportEvidence } from "../../types/reporting";
import type { WritingCorrection } from "../../types/writing";
import { Band, dateTime, LEARNER_HISTORY_HASH, LoadNotice, SKILLS, useUc10Resource } from "./shared";
import styles from "./reporting.module.css";

export function PublishedEvidence({ evidence, teacher = false }: { evidence: ReportEvidence; teacher?: boolean }) {
  const [params] = useSearchParams();
  const week = params.get("week") ?? undefined;
  const label = "Bài " + evidence.submission_id;
  const destination = teacher
    ? evidence.review_id && `/teacher/review/${encodeURIComponent(evidence.review_id)}`
    : query("/reports", { week, submission: evidence.submission_id });
  return (
    <>
      [{evidence.ref}] {SKILLS[evidence.skill]} · {evidence.criterion} ·{" "}
      {destination ? <Link to={destination}>{label}</Link> : label}
      {" · "}
      <Band value={evidence.band} source={evidence.score_source} />
      {evidence.skill === "speaking" && evidence.task_type?.startsWith("text_") && " · Chưa đánh giá phát âm"}
    </>
  );
}

const resultStatus: Record<string, string> = {
  pending_review: "Chờ duyệt",
  awaiting_reassessment: "Chờ chấm lại",
  processing: "Đang xử lý",
  failed: "Chấm lỗi",
  interrupted: "Gián đoạn",
};

const writingCriteria = {
  TA: "Task Achievement · Hoàn thành yêu cầu đề",
  TR: "Task Response · Đáp ứng yêu cầu đề",
  CC: "Coherence and Cohesion · Mạch lạc và liên kết",
  LR: "Lexical Resource · Vốn từ vựng",
  GRA: "Grammatical Range and Accuracy · Phạm vi và độ chính xác ngữ pháp",
} as const;

const writingFlagLabels = {
  possible_off_topic: "Cần xem lại mức độ liên quan đến đề",
  plagiarism_not_checked: "Chưa đối chiếu với kho bài tham khảo",
};

const correctionLabels: Record<WritingCorrection["category"], string> = {
  grammar: "Ngữ pháp · GRA",
  lexis: "Từ vựng · LR",
  cohesion: "Liên kết · CC",
  task: "Đáp ứng đề · TA/TR",
};

function WritingHistoryCorrections({ corrections }: { corrections: LearnerSubmissionDetail["corrections"] }) {
  return (
    <section className={styles.stack} aria-labelledby="uc10-writing-corrections">
      <h3 id="uc10-writing-corrections">Gợi ý sửa câu</h3>
      {corrections?.length ? (
        <ol className={styles.stack}>
          {corrections.map((correction, index) => (
            <li key={index} className={styles.criterionFeedback}>
              <Chip tone="info">{correctionLabels[correction.category]}</Chip>
              <dl className={styles.submissionCriteria}>
                <div>
                  <dt>Câu gốc</dt>
                  <dd lang="en">{correction.original}</dd>
                </div>
                <div>
                  <dt>Gợi ý</dt>
                  <dd lang="en">{correction.suggestion}</dd>
                </div>
                <div>
                  <dt>Lý do</dt>
                  <dd>{correction.reason}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ol>
      ) : (
        <p>
          {corrections ? "Chưa có gợi ý sửa câu đã xác minh." : "Lần chấm này chưa có dữ liệu gợi ý sửa câu đã lưu."}
        </p>
      )}
    </section>
  );
}

export function LearnerSubmissionSummary({
  id,
  revision,
  refreshVersion,
}: {
  id: string;
  revision?: string;
  refreshVersion: number;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  const [params] = useSearchParams();
  const week = params.get("week") ?? undefined;
  const history = params.get("history") ?? undefined;
  const state = useUc10Resource<LearnerSubmissionDetail>(
    query(`/submissions/${encodeURIComponent(id)}/detail`, { revision }),
    refreshVersion,
  );
  const data = state.data;
  const selectedRevision = data?.selected_revision;
  const latestRevision = data?.score_history.reduce((latest, entry) => Math.max(latest, entry.revision), 0) ?? 0;
  const showWritingFeedback =
    data?.skill === "writing" &&
    data.status === "published" &&
    data.score_source === "ai_estimate" &&
    data.selected_revision != null;
  useEffect(() => {
    title.current?.focus();
  }, [id, revision]);

  return (
    <GlassSurface as="section" tier="solid" padding="lg" radius="lg" className={styles.stack}>
      <h2 ref={title} tabIndex={-1}>
        Kết quả bài {id}
      </h2>
      <LoadNotice {...state} />
      {data && (
        <>
          <p>
            {SKILLS[data.skill]} · {dateTime(data.submitted_at)}
          </p>
          {showWritingFeedback && (
            <>
              <ResultFlags flags={data.flags ?? []} labels={writingFlagLabels} />
              <p>
                {data.word_count == null
                  ? "Lần chấm này chưa có số từ đã lưu."
                  : `${data.word_count} từ · do hệ thống đếm khi chấm`}
              </p>
              {data.model_fallback && <p>Chấm bằng mô hình dự phòng.</p>}
              {data.feedback_status === "partial" && (
                <p>Điểm đã được kiểm định. Chỉ hiển thị các gợi ý sửa câu đã xác minh.</p>
              )}
            </>
          )}
          {data.status === "published" && data.score_source && typeof data.overall_band === "number" ? (
            <p>
              <Band value={data.overall_band} source={data.score_source} caption="Overall" />
              {data.under_review && " · Chờ duyệt"}
              {data.not_assessed?.includes("pronunciation") && " · Chưa đánh giá phát âm"}
            </p>
          ) : data.status === "pending_review" ? (
            <PendingReviewNotice />
          ) : (
            <p>{resultStatus[data.status] || "Bài chưa có điểm công bố."}</p>
          )}
          <h3>Lịch sử điểm</h3>
          {selectedRevision != null && latestRevision > selectedRevision && (
            <div className={styles.controls}>
              <p role="status">Bạn đang xem lần chấm {selectedRevision}. Đã có lần chấm mới hơn.</p>
              <Button
                variant="secondary"
                to={query("/reports", { week, history, submission: id, revision: String(latestRevision) })}
              >
                Xem lần chấm mới nhất
              </Button>
            </div>
          )}
          {data.score_history.length ? (
            <ol className={styles.scoreHistory} aria-label="Các lần chấm đã công bố">
              {data.score_history.map((entry) => (
                <li key={entry.revision}>
                  <Link
                    to={query("/reports", { week, history, submission: id, revision: String(entry.revision) })}
                    aria-current={entry.revision === data.selected_revision ? "true" : undefined}
                    title={dateTime(entry.published_at)}
                  >
                    <span>Lần chấm {entry.revision}</span>
                    <Band value={entry.overall_band} source={entry.score_source} />
                  </Link>
                </li>
              ))}
            </ol>
          ) : (
            <p>Chưa có lần công bố điểm.</p>
          )}
          <h3>Nội dung bài làm</h3>
          <div className={styles.submissionText}>
            {data.content?.writing_input?.prompt && (
              <>
                <h4>Đề bài</h4>
                <p>{data.content.writing_input.prompt}</p>
              </>
            )}
            {data.content?.writing_input?.essay && (
              <>
                <h4>Bài viết đã nộp</h4>
                <p>{data.content.writing_input.essay}</p>
              </>
            )}
            {data.content?.transcript && <p>{data.content.transcript}</p>}
            {data.content?.prompt && (
              <>
                <h4>Đề bài</h4>
                <p>{data.content.prompt}</p>
              </>
            )}
            {data.content?.answer && (
              <>
                <h4>Câu trả lời đã nộp</h4>
                <p>{data.content.answer}</p>
              </>
            )}
            {!data.content && <p>Chưa có nội dung bài làm được lưu cho lần nộp này.</p>}
          </div>
          {data.criteria && Object.keys(data.criteria).length > 0 ? (
            <>
              <h3>{data.skill === "writing" ? "Phân tích theo 4 tiêu chí Writing" : "Điểm theo tiêu chí"}</h3>
              <dl className={styles.submissionCriteria}>
                {(data.skill === "writing"
                  ? [data.task_type === "task1" ? "TA" : "TR", "CC", "LR", "GRA"]
                  : Object.keys(data.criteria)
                ).map((criterion) => {
                  const band = data.criteria?.[criterion];
                  const analyses = data.analysis?.[criterion];
                  const name = writingCriteria[criterion as keyof typeof writingCriteria] ?? criterion;
                  return (
                    <div key={criterion}>
                      <dt>{name}</dt>
                      <dd>
                        {band == null ? (
                          <strong>Chưa có điểm</strong>
                        ) : (
                          <Band value={band} source={data.score_source ?? undefined} caption={criterion} />
                        )}
                        {analyses?.length ? (
                          analyses.map((item) => (
                            <section key={item.source} className={styles.criterionFeedback}>
                              <h4>{item.source}</h4>
                              <p>{item.comment}</p>
                              {(
                                [
                                  ["Dẫn chứng", item.evidence],
                                  ["Điểm mạnh", item.strengths],
                                  ["Điểm cần cải thiện", item.weaknesses],
                                  ["Gợi ý chỉnh sửa", item.how_to_improve],
                                ] as const
                              ).map(
                                ([label, items]) =>
                                  items.length > 0 && (
                                    <div key={label}>
                                      <h5>{label}</h5>
                                      <ul>
                                        {items.map((text, index) => (
                                          <li key={index}>{text}</li>
                                        ))}
                                      </ul>
                                    </div>
                                  ),
                              )}
                            </section>
                          ))
                        ) : data.comments?.[criterion] ? (
                          <p>{data.comments[criterion]}</p>
                        ) : (
                          data.skill === "writing" && <p>Lần chấm này chỉ có điểm đã lưu cho tiêu chí.</p>
                        )}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </>
          ) : (
            data.selected_revision && <p>Chi tiết tiêu chí của lần chấm này chưa có trong dữ liệu đã lưu.</p>
          )}
          {showWritingFeedback && <WritingHistoryCorrections corrections={data.corrections} />}
        </>
      )}
      <Link to={query("/reports", { week, history }) + (history ? LEARNER_HISTORY_HASH : "")}>Đóng kết quả</Link>
    </GlassSurface>
  );
}
