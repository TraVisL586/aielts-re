import { Input, Select, Textarea } from "../../design-system";
import styles from "./reporting.module.css";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  Button,
  ClayButton,
  ConfirmDialog,
  EstimateNotice,
  EvidenceHighlight,
  EvidenceQuote,
  GlassSurface,
  PageHeader,
} from "../../design-system";
import { ApiError } from "../../services/http";
import { parseJson, reportingMessage, requestUc10 } from "../../services/reportingService";
import type { Action, DecisionBody, DecisionReceipt, Evidence, PanelReview, Review } from "../../types/reporting";
import { ACTIONS, Band, dateTime, LoadNotice, REASONS, REVIEW_STATES, useUc10Resource } from "./shared";

const labels: Record<string, string> = {
  TA: "Task Achievement",
  TR: "Task Response",
  CC: "Coherence and Cohesion",
  LR: "Lexical Resource",
  GRA: "Grammatical Range and Accuracy",
  FC: "Fluency and Coherence",
};
const POLL_LIMIT = 10;

export function TeacherReviewPage() {
  const { reviewId } = useParams();
  return reviewId ? (
    <ReviewDetail key={reviewId} reviewId={reviewId} />
  ) : (
    <p>
      Chọn bài trong <Link to="/teacher/approval">hàng đợi duyệt</Link>.
    </p>
  );
}

function ReviewDetail({ reviewId }: { reviewId: string }) {
  const [params] = useSearchParams();
  const back = new URLSearchParams(params);
  back.delete("review");
  const backPath = "/teacher/approval" + (back.size ? "?" + back.toString() : "");
  const path = "/teacher/reviews/" + encodeURIComponent(reviewId);
  const { data, loading, error, refresh } = useUc10Resource<Review>(path);
  const [chosenAction, setAction] = useState<Action | null>(null);
  const [reason, setReason] = useState("");
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [selectedEvidence, setSelectedEvidence] = useState<Evidence | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<DecisionReceipt | null>(null);
  const [actionError, setActionError] = useState("");
  const [confirmation, setConfirmation] = useState<DecisionBody | null>(null);
  const [uncertain, setUncertain] = useState<{ body: DecisionBody; key: string } | null>(null);
  const [pollCount, setPollCount] = useState(0);
  const inFlight = useRef<AbortController | null>(null);
  useEffect(() => () => inFlight.current?.abort(), []);

  const awaiting = data?.status === "resume_pending" || (data?.status === "pending_review" && receipt !== null);
  useEffect(() => {
    if (!awaiting || loading || error || pollCount >= POLL_LIMIT) return;
    const timer = window.setTimeout(() => {
      setPollCount((count) => count + 1);
      refresh();
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [awaiting, loading, error, pollCount, refresh]);

  const criteria = parseJson<Record<string, number>>(data?.criteria_json ?? null, {});
  const editable =
    data?.skill === "writing" && ["task1", "task2"].includes(data.task_type)
      ? [data.task_type === "task1" ? "TA" : "TR", "CC", "LR", "GRA"]
      : data?.skill === "speaking" && data.policy_version === "uc10-speaking-text-v1"
        ? ["FC", "LR", "GRA"]
        : data?.skill === "speaking" && data.policy_version === "uc10-speaking-audio-v1"
          ? ["FC", "LR", "GRA", "PR"]
          : [];
  const editValues = editable.map((code) => ({
    code,
    value: draft[code] ?? (Number.isInteger(criteria[code]) ? String(criteria[code]) : ""),
  }));
  const panelMissing = data?.panel_review_required && !data.panel_review;
  const directWriting = data?.direct_writing_review === true;
  const editLabel = directWriting ? "Nhập điểm" : "Sửa điểm";
  const canApprove =
    !directWriting &&
    !data?.learner_rereview &&
    (!data?.panel_review_required || data.panel_review?.candidate_available === true);
  const action = chosenAction ?? (canApprove ? "approve" : "edit");
  const canSubmit = data?.status === "pending_review" && !panelMissing && !awaiting && !loading && !submitting;

  async function send(body: DecisionBody, key: string) {
    if (inFlight.current) return;
    const controller = new AbortController();
    inFlight.current = controller;
    setSubmitting(true);
    setActionError("");
    try {
      const accepted = await requestUc10<DecisionReceipt>("/teacher/action", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify(body),
      });
      if (controller.signal.aborted) return;
      setUncertain(null);
      setReceipt(accepted);
      setPollCount(0);
      refresh();
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && (error.status === 0 || error.status >= 500)) {
        setUncertain({ body, key });
        setActionError("Chưa xác nhận được kết quả gửi. Hãy tải trạng thái hoặc gửi lại đúng quyết định này.");
      } else {
        setUncertain(null);
        setActionError(reportingMessage(error));
        if (error instanceof ApiError && [401, 403, 404, 409].includes(error.status)) refresh();
      }
    } finally {
      inFlight.current = null;
      if (!controller.signal.aborted) setSubmitting(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!data || !canSubmit || uncertain || inFlight.current || (action === "approve" && !canApprove)) return;
    if (action !== "approve" && !reason.trim()) {
      setActionError(
        directWriting ? "Nhập lý do khi nhập điểm hoặc từ chối." : "Nhập lý do khi sửa hoặc từ chối điểm.",
      );
      return;
    }
    const body: DecisionBody = {
      review_id: data.review_id,
      assessment_id: data.assessment_id,
      expected_revision: data.revision,
      action,
      reason: reason.trim(),
    };
    if (action === "edit") {
      const bands = editValues.map(({ code, value }) => [code, value.trim() ? Number(value) : NaN] as const);
      if (!bands.length || bands.some(([, band]) => !Number.isInteger(band) || band < 0 || band > 9)) {
        setActionError("Điền điểm nguyên từ 0 đến 9 cho từng tiêu chí.");
        return;
      }
      body.replacement_criteria = Object.fromEntries(bands);
    }
    setConfirmation(body);
  }

  function confirm() {
    if (!confirmation || !canSubmit || inFlight.current || confirmation.expected_revision !== data?.revision) {
      setConfirmation(null);
      return;
    }
    setConfirmation(null);
    void send(confirmation, crypto.randomUUID());
  }

  const essay = data?.source_snapshot?.writing_input?.essay;
  const selected =
    selectedEvidence &&
    essay &&
    essay.slice(selectedEvidence.start_char, selectedEvidence.end_char) === selectedEvidence.quote
      ? selectedEvidence
      : null;
  const revised = parseJson<{ overall_band?: number; criteria?: Record<string, number> }>(
    data?.decision?.replacement_json ?? null,
    {},
  );

  const actionLabel =
    data?.learner_rereview && action === "reject"
      ? "Giữ nguyên điểm AI"
      : action === "edit"
        ? editLabel
        : ACTIONS[action];

  return (
    <div className={styles.page}>
      <PageHeader
        title="Thẩm định bài làm"
        back={{ to: backPath, label: "Hàng đợi duyệt" }}
        description={data ? `Bài ${data.submission_id} · Học viên ${data.learner_id}` : undefined}
        actions={
          <Button
            disabled={loading || submitting}
            onClick={() => {
              setPollCount(0);
              refresh();
            }}
          >
            Làm mới trạng thái
          </Button>
        }
      />
      <LoadNotice loading={loading} error={error} refresh={refresh} />
      {data && (
        <>
          <EstimateNotice />
          <p role="status" className={styles["status-strip"]}>
            <strong>{awaiting ? REVIEW_STATES.resume_pending : REVIEW_STATES[data.status]}</strong>
            {awaiting && pollCount >= POLL_LIMIT && " · Có thể làm mới hoặc nhờ người vận hành kiểm tra worker."}
          </p>
          {data.learner_rereview ? (
            <section className={styles["moderator-banner"]} aria-label="Yêu cầu duyệt lại của học viên">
              <strong>Học viên yêu cầu duyệt lại</strong>
              {data.learner_reason && <p className={styles["uc10-text"]}>{data.learner_reason}</p>}
            </section>
          ) : data.panel_review_required ? (
            <section className={styles["moderator-banner"]} aria-label="Lý do Moderator chuyển duyệt">
              <strong>Moderator chuyển lên giáo viên</strong>
              <p>{data.moderator_reason ?? "Moderator chưa thể chốt kết quả cho lượt chấm này."}</p>
              {data.panel_review && (
                <small>{data.panel_review.reason_codes.map((code) => panelReasons[code] ?? code).join(" · ")}</small>
              )}
            </section>
          ) : (
            <p>
              {parseJson<string[]>(data.reasons_json, [])
                .map((value) => REASONS[value] ?? value)
                .join(" · ")}
            </p>
          )}
          {panelMissing && (
            <p role="alert" className={styles["uc10-error"]}>
              Hồ sơ chưa có đủ điểm giám khảo A và B. Cần chấm lại bằng hội đồng giám khảo trước khi xử lý.
            </p>
          )}
          <div className={styles.reviewLayout}>
            <GlassSurface as="section" tier="solid" padding="lg" radius="lg" className={styles.stack}>
              {data.overall_band !== null && (
                <>
                  <h2>
                    {data.learner_rereview
                      ? "Điểm AI đã công bố"
                      : data.panel_review
                        ? "Điểm đề xuất của Moderator"
                        : "Bản chấm gốc"}
                  </h2>
                  <p>
                    <Band value={data.overall_band} /> · {data.skill} / {data.task_type}
                  </p>
                  <dl className={styles["uc10-facts"]}>
                    {Object.entries(criteria).map(([code, band]) => (
                      <div key={code}>
                        <dt>{labels[code] ?? code}</dt>
                        <dd>
                          <Band value={band} caption={labels[code]} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                </>
              )}
              {data.not_assessed.includes("pronunciation") && <p>Phát âm chưa được đánh giá.</p>}
              <h3>Bài làm của học viên</h3>
              {data.source_snapshot?.writing_input?.prompt && (
                <p className={styles["uc10-text"]}>
                  <strong>Đề bài: </strong>
                  {data.source_snapshot.writing_input.prompt}
                </p>
              )}
              {essay ? (
                <EvidenceHighlight
                  label="Bài làm Writing"
                  idPrefix={reviewId}
                  text={essay}
                  spans={
                    selected
                      ? [
                          {
                            id: "selected",
                            start: selected.start_char,
                            end: selected.end_char,
                            label: "Minh chứng đang chọn",
                          },
                        ]
                      : []
                  }
                />
              ) : data.source_snapshot?.transcript ? (
                <p className={styles["uc10-text"]}>{data.source_snapshot.transcript}</p>
              ) : (
                <p>Chưa có nội dung bài trong nguồn này.</p>
              )}
              {data.source_snapshot?.result?.criteria.map((item) => (
                <article className={styles["uc10-evidence"]} key={item.criterion}>
                  <h3>{item.criterion}</h3>
                  <p>{item.comment}</p>
                  {item.evidence.map((evidence, index) => (
                    <EvidenceQuote
                      key={index}
                      id={item.criterion + "-" + index}
                      label="Minh chứng"
                      quote={evidence.quote}
                      onLocate={
                        essay?.slice(evidence.start_char, evidence.end_char) === evidence.quote
                          ? () => setSelectedEvidence(evidence)
                          : undefined
                      }
                    />
                  ))}
                </article>
              ))}
            </GlassSurface>
            <aside className={styles.stack}>
              {data.panel_review && <PanelComparison panel={data.panel_review} />}
              <GlassSurface as="section" tier="solid" padding="lg" radius="lg" className={styles.stack}>
                <h2>Quyết định giáo viên</h2>
                <p>Phiên bản lượt duyệt {data.revision}</p>
                {data.decision && (
                  <div className={styles["uc10-decision"]}>
                    <strong>{data.decision.action === "edit" ? editLabel : ACTIONS[data.decision.action]}</strong> ·{" "}
                    {dateTime(data.decision.created_at)}
                    {data.decision.reason && <p className={styles["uc10-text"]}>{data.decision.reason}</p>}
                    {typeof revised.overall_band === "number" && (
                      <p>
                        {directWriting ? "Band giáo viên nhập" : "Band đề xuất sau sửa"}:{" "}
                        <Band value={revised.overall_band} source="teacher_approved" />
                      </p>
                    )}
                    {revised.criteria && (
                      <dl className={styles["uc10-facts"]}>
                        {Object.entries(revised.criteria).map(([code, band]) => (
                          <div key={code}>
                            <dt>{labels[code] ?? code}</dt>
                            <dd>
                              <Band value={band} source="teacher_approved" caption={labels[code]} />
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                )}
                {data.status === "pending_review" && !awaiting && !panelMissing && (
                  <form onSubmit={submit} className={styles["uc10-action-form"]}>
                    <fieldset disabled={submitting || loading || Boolean(uncertain)}>
                      <legend>Chọn thao tác</legend>
                      <label>
                        Thao tác
                        <Select value={action} onChange={(event) => setAction(event.target.value as Action)}>
                          {!directWriting && !data.learner_rereview && (
                            <option value="approve" disabled={!canApprove}>
                              Duyệt
                            </option>
                          )}
                          <option value="edit" disabled={!editable.length}>
                            {editLabel}
                          </option>
                          <option value="reject">{data.learner_rereview ? "Giữ nguyên điểm AI" : "Từ chối"}</option>
                        </Select>
                      </label>
                      {action === "edit" && (
                        <p className={styles["uc10-edit-hint"]}>Nhập điểm nguyên từ 0 đến 9 cho từng tiêu chí.</p>
                      )}
                      {action === "edit" &&
                        editValues.map(({ code, value }) => (
                          <label key={code}>
                            {labels[code]}
                            <Input
                              type="number"
                              min="0"
                              max="9"
                              step="1"
                              required
                              value={value}
                              onChange={(event) => setDraft({ ...draft, [code]: event.target.value })}
                            />
                          </label>
                        ))}
                      <label>
                        {action === "approve" ? "Ghi chú (tùy chọn)" : "Lý do (bắt buộc)"}
                        <Textarea
                          maxLength={4000}
                          rows={3}
                          required={action !== "approve"}
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                        />
                      </label>
                      <ClayButton type="submit" loading={submitting}>
                        {actionLabel}
                      </ClayButton>
                    </fieldset>
                  </form>
                )}
                {actionError && <p role="alert">{actionError}</p>}
                {uncertain && data.status === "pending_review" && !panelMissing && (
                  <Button
                    type="button"
                    disabled={submitting || loading}
                    onClick={() => void send(uncertain.body, uncertain.key)}
                  >
                    Gửi lại cùng quyết định
                  </Button>
                )}
              </GlassSurface>
              <GlassSurface as="section" tier="solid" padding="lg" radius="lg" className={styles.stack}>
                <h2>Điểm công bố hiện hành</h2>
                {data.publication ? (
                  <p>
                    <Band value={data.publication.effective_score} source={data.publication.score_source} />
                    {data.publication.assessment_id !== data.assessment_id && " · Từ bản chấm khác của cùng bài"}
                  </p>
                ) : (
                  <p>Bài chưa có điểm công bố.</p>
                )}
                <Link to={"/teacher/audit?review=" + encodeURIComponent(reviewId)}>Xem nhật ký lượt duyệt</Link>
              </GlassSurface>
            </aside>
          </div>
          <ConfirmDialog
            open={confirmation !== null}
            onCancel={() => setConfirmation(null)}
            onConfirm={confirm}
            title={`Xác nhận ${actionLabel.toLocaleLowerCase("vi")}?`}
            confirmLabel="Gửi quyết định"
            tone={confirmation?.action === "reject" ? "danger" : "neutral"}
            consequence="Quyết định sẽ được ghi vào nhật ký và worker sẽ cập nhật kết quả của bài. Thao tác này không thể hoàn tác."
          />
        </>
      )}
    </div>
  );
}

const panelReasons: Record<string, string> = {
  UNRESOLVED_DISAGREEMENT: "Còn bất đồng giữa hai giám khảo",
  MODERATOR_VERIFICATION_EXHAUSTED: "Không xác minh được kết quả Moderator",
  POLICY_EVIDENCE_CONFLICT: "Minh chứng và chính sách chấm còn mâu thuẫn",
};

function PanelComparison({ panel }: { panel: PanelReview }) {
  const { A, B } = panel.examiners;
  return (
    <GlassSurface
      as="section"
      tier="solid"
      padding="lg"
      radius="lg"
      className={styles.stack}
      aria-label="So sánh hai giám khảo AI"
    >
      <header>
        <h2>Điểm hai giám khảo AI</h2>
        <span>
          Chênh lệch overall <strong>{Math.abs(A.overall_band - B.overall_band).toFixed(1)}</strong>
        </span>
      </header>
      <div className={styles["examiner-cards"]}>
        <div>
          <span>Giám khảo A</span>
          <Band value={A.overall_band} caption="Giám khảo A" />
        </div>
        <div>
          <span>Giám khảo B</span>
          <Band value={B.overall_band} caption="Giám khảo B" />
        </div>
      </div>
      <div className={styles["workspace-table-scroll"]} tabIndex={0} aria-label="Bảng so sánh điểm">
        <table className={styles["examiner-table"]}>
          <thead>
            <tr>
              <th scope="col">Tiêu chí</th>
              <th scope="col">A</th>
              <th scope="col">B</th>
              <th scope="col">Lệch</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(A.criteria).map(([code, band]) => {
              const delta = Math.abs(band - B.criteria[code]);
              return (
                <tr key={code} data-disputed={delta >= 1 || undefined}>
                  <th scope="row" title={labels[code]}>
                    {code}
                  </th>
                  <td>
                    <Band value={band} caption={code + " A"} />
                  </td>
                  <td>
                    <Band value={B.criteria[code]} caption={code + " B"} />
                  </td>
                  <td>{delta.toFixed(1)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!panel.candidate_available && (
        <p>Moderator chưa có điểm đề xuất hợp lệ. Giáo viên có thể nhập điểm mới hoặc từ chối.</p>
      )}
    </GlassSurface>
  );
}
