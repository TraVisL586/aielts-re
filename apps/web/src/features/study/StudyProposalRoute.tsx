import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, Toast } from "../../design-system";
import { studyApi, StudyApiError, type Activity, type StudySnapshot } from "../../services/studyService";
import { ProposalCompareView } from "./ProposalCompareView";
import styles from "./ProposalCompare.module.css";

/** Màn chuyên dụng `/study/proposals/:proposalId` để so sánh đề xuất trước khi áp dụng hoặc từ chối. */
export function StudyProposalRoute() {
  const { proposalId = "" } = useParams<{ proposalId: string }>();
  const navigate = useNavigate();

  const [data, setData] = useState<StudySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [errorCode, setErrorCode] = useState("");
  const [rejectError, setRejectError] = useState("");
  const [notice, setNotice] = useState("");

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    setError("");
    setErrorCode("");
    setRejectError("");
    try {
      const snapshot = await studyApi<StudySnapshot>();
      setData(snapshot);
    } catch (err) {
      setError((err as Error).message);
      setErrorCode(err instanceof StudyApiError ? err.code : "");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  const current = data?.plans.find((plan) => plan.status === "applied");
  const proposal = data?.plans.find((plan) => plan.id === proposalId);

  async function decide(action: "approve" | "reject", reason = "") {
    if (!data || !proposal || busy) return;
    setBusy(true);
    setError("");
    setRejectError("");
    setNotice("");
    try {
      const updated = await studyApi<StudySnapshot>(`/plans/${encodeURIComponent(proposal.id)}/decision`, {
        revision: data.revision,
        request_id: crypto.randomUUID(),
        action,
        ...(action === "reject" && reason.trim() ? { reason: reason.trim() } : {}),
      });
      setData(updated);
      setNotice(
        action === "approve"
          ? "Đã áp dụng kế hoạch bạn vừa xem."
          : "Đã từ chối đề xuất. Kế hoạch hiện tại được giữ nguyên.",
      );
      if (action === "approve") {
        navigate("/study", { replace: true });
      }
    } catch (err) {
      if (err instanceof StudyApiError && err.status === 422 && action === "reject") {
        setRejectError(err.message);
      } else {
        setError((err as Error).message);
        setErrorCode(err instanceof StudyApiError ? err.code : "");
      }
    } finally {
      setBusy(false);
    }
  }

  async function refreshProposal() {
    if (!data || busy) return;
    setBusy(true);
    setError("");
    setRejectError("");
    try {
      const updated = await studyApi<StudySnapshot>("/proposals", {
        revision: data.revision,
        request_id: crypto.randomUUID(),
      });
      setData(updated);
      const nextProposed = updated.plans.find((plan) => plan.status === "proposed");
      if (nextProposed && nextProposed.id !== proposalId) {
        navigate(`/study/proposals/${encodeURIComponent(nextProposed.id)}`, { replace: true });
      }
      setNotice("Đề xuất đã được cập nhật. Hãy xem trước trước khi áp dụng.");
    } catch (err) {
      setError((err as Error).message);
      setErrorCode(err instanceof StudyApiError ? err.code : "");
    } finally {
      setBusy(false);
    }
  }

  const renderPreviewDetails = (activity: Activity) => (
    <div className={styles.proposal}>
      <p>{activity.why || "Hoạt động trong đề xuất mới (chưa áp dụng vào lịch chính thức)."}</p>
      <p>
        <strong>Đầu ra dự kiến:</strong> {activity.deliverable || activity.done_when || "Hoàn thành các bước gợi ý."}
      </p>
      {activity.steps?.length ? (
        <ol>
          {activity.steps.map((step, index) => (
            <li key={index}>{step}</li>
          ))}
        </ol>
      ) : activity.instructions ? (
        <p>{activity.instructions}</p>
      ) : null}
    </div>
  );

  return (
    <div className={styles.proposal}>
      <PageHeader
        eyebrow="Lộ trình học"
        title="So sánh kế hoạch trước khi áp dụng"
        description="Hệ thống chỉ thay đổi lịch đang học sau khi bạn bấm áp dụng đề xuất."
        back={{ to: "/study", label: "Về lộ trình" }}
      />

      <Toast open={Boolean(notice)} tone="success" message={notice} onDismiss={() => setNotice("")} />

      {loading ? (
        <LoadingState label="Đang tải đề xuất kế hoạch…" />
      ) : !data || (error && !proposal) ? (
        <ErrorState
          title={errorCode === "PENDING_ERASURE" ? "Tài khoản đang chờ xóa dữ liệu" : undefined}
          message={error || "Không tải được đề xuất kế hoạch."}
          onRetry={errorCode === "PENDING_ERASURE" ? undefined : () => void loadSnapshot()}
          secondaryAction={
            <Button variant="secondary" to={errorCode === "PENDING_ERASURE" ? "/account" : "/study"}>
              {errorCode === "PENDING_ERASURE" ? "Kiểm tra tài khoản" : "Về lộ trình"}
            </Button>
          }
        />
      ) : !proposal ? (
        <EmptyState
          title="Không tìm thấy đề xuất"
          description="Đề xuất này có thể đã được thay thế hoặc xóa."
          action={
            <Button variant="secondary" to="/study">
              Về lộ trình
            </Button>
          }
        />
      ) : (
        <>
          {error ? (
            <div className={styles.warningBox} role="alert">
              <p>{error}</p>
            </div>
          ) : null}
          <ProposalCompareView
            current={current}
            proposal={proposal}
            ledger={data.ledger}
            today={data.today}
            busy={busy}
            rejectError={rejectError}
            onApprove={() => void decide("approve")}
            onReject={(reason) => void decide("reject", reason)}
            onRefreshProposal={() => void refreshProposal()}
            renderDetails={renderPreviewDetails}
          />
        </>
      )}
    </div>
  );
}
