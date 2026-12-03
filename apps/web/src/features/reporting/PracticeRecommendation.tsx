import { useRef, useState } from "react";
import { Button } from "../../design-system";
import { reportingMessage, requestUc10 } from "../../services/reportingService";
import type { NextWeekRecommendation } from "../../types/reporting";
import styles from "./reporting.module.css";

export function practiceRecommendationKey(item: NextWeekRecommendation) {
  return JSON.stringify([item.evidence_ref, item.activity_id, item.plan_suggestion]);
}

export function PracticeRecommendation({
  item,
  showEvidenceLink = false,
}: {
  item: NextWeekRecommendation;
  showEvidenceLink?: boolean;
}) {
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [proposalId, setProposalId] = useState<string | null>(null);
  const [activityId, setActivityId] = useState(item.activity_id);

  async function propose() {
    if (!item.plan_suggestion || inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError("");
    try {
      const receipt = await requestUc10<{ proposal_id: string | null; activity_id: string }>(
        "/reports/plan-suggestions",
        {
          method: "POST",
          body: item.plan_suggestion,
        },
      );
      setProposalId(receipt.proposal_id);
      setActivityId(receipt.activity_id);
    } catch (problem) {
      setError(reportingMessage(problem));
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <article aria-label={item.exercise}>
      {(showEvidenceLink || item.reason) && <p>{item.exercise}</p>}
      {item.minutes != null && <p>Thời lượng dự kiến {item.minutes} phút</p>}
      {item.reason && <p>{item.reason}</p>}
      <div className={styles.controls}>
        {item.evidence_ref &&
          (showEvidenceLink ? (
            <a href={"#uc10-evidence-" + item.evidence_ref}>Xem minh chứng liên quan</a>
          ) : (
            <span>[{item.evidence_ref}]</span>
          ))}
        {proposalId ? (
          <Button to={"/study/proposals/" + encodeURIComponent(proposalId)}>Xem đề xuất</Button>
        ) : activityId ? (
          <Button to={"/study/learn/" + encodeURIComponent(activityId)}>Xem buổi học</Button>
        ) : item.plan_suggestion ? (
          <Button onClick={() => void propose()} disabled={pending}>
            {pending ? "Đang tạo đề xuất…" : "Đề xuất vào lộ trình"}
          </Button>
        ) : null}
      </div>
      {proposalId && <p role="status">Đã tạo đề xuất. Lịch mới có hiệu lực sau khi bạn áp dụng.</p>}
      {error && <p role="alert">{error}</p>}
    </article>
  );
}
