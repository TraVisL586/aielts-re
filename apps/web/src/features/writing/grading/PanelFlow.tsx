import { useEffect, useState } from "react";
import { Button, ClayButton } from "../../../design-system";
import { PanelAttempt, PanelReportLink, PanelResultView, PanelReviewActions, type usePanelRun } from "../../panel";
import { WritingCorrections, WritingResult } from "./WritingResult";
import styles from "./Grading.module.css";

type PanelController = ReturnType<typeof usePanelRun>;
const SOURCE_TTL_MS = 24 * 60 * 60 * 1000;

export interface PanelFlowProps {
  controller: PanelController;
  connected: boolean;
  title: string;
  onRewrite: () => void;
}

function LexicalStatus({ status }: { status?: "pending" | "complete" | "unavailable" }) {
  if (status === "pending") return <p role="status">Đang chuẩn bị góp ý từ vựng cho lượt này…</p>;
  if (status === "unavailable") return <p role="status">Hiện chưa có góp ý từ vựng cho lượt này.</p>;
  return null;
}

/**
 * Luồng UC07 trong phòng viết: chấm đơn A → kết quả (nâng lên hội đồng trong 24 giờ) → hội đồng A/B/moderator.
 * Mỗi màn chỉ có một ClayButton: "Nâng lên hội đồng" khi còn nâng được, "Luyện đề khác" khi đã có kết quả cuối.
 */
export function PanelFlow({ controller, connected, title, onRewrite }: PanelFlowProps) {
  const { single, panel } = controller;
  const expiry = single?.result ? single.startedAt + SOURCE_TTL_MS : null;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (expiry === null) return undefined;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, expiry - Date.now()));
    return () => window.clearTimeout(timer);
  }, [expiry]);
  const sourceExpired = expiry !== null && expiry <= now;

  const secondaryActions = (
    <>
      <Button variant="secondary" to="/writing">
        Luyện đề khác
      </Button>
      <Button variant="ghost" onClick={onRewrite}>
        Viết lại đề này
      </Button>
    </>
  );

  const singleResult = single?.result ? (
    <WritingResult
      title={`${title} · chấm đơn giám khảo A`}
      result={single.result}
      essay={single.input.essay}
      onRewrite={onRewrite}
      showMascot={!panel}
      actions={
        panel ? null : (
          <>
            <ClayButton disabled={sourceExpired || !connected} onClick={() => void controller.upgrade()}>
              Nâng lên hội đồng
            </ClayButton>
            {secondaryActions}
            <PanelReportLink runId={single.result.run_id} />
          </>
        )
      }
      notice={
        <>
          {panel ? null : (
            <p>
              {sourceExpired
                ? "Đã hết 24 giờ để nâng kết quả này lên hội đồng."
                : connected
                  ? "Có thể mời giám khảo B chấm độc lập trong 24 giờ từ lúc nộp; giám khảo A được dùng lại."
                  : "Hội đồng đang mất kết nối. Kết nối lại để nâng lên hội đồng."}
            </p>
          )}
          <LexicalStatus status={single.result.lexical_feedback_status} />
        </>
      }
    />
  ) : null;

  if (panel?.result) {
    return (
      <>
        <PanelResultView
          result={panel.result}
          essay={panel.input.essay}
          renderCorrections={(assessment) => (
            <WritingCorrections corrections={assessment.corrections} feedbackStatus={assessment.feedback_status} />
          )}
          actions={
            <>
              <ClayButton to="/writing">Luyện đề khác</ClayButton>
              <Button variant="secondary" onClick={onRewrite}>
                Viết lại đề này
              </Button>
            </>
          }
        />
        <PanelReviewActions
          runId={panel.result.run_id}
          teacherResult={panel.result.publication_status === "published_teacher"}
          refreshResult={controller.refreshPublishedPanel}
        />
        {singleResult ? (
          <details className={styles.previous}>
            <summary>Xem kết quả chấm đơn của giám khảo A</summary>
            {singleResult}
          </details>
        ) : null}
      </>
    );
  }

  if (panel) {
    return (
      <>
        <PanelAttempt attempt={panel} kind="panel" controller={controller} connected={connected} />
        {singleResult ? (
          <details className={styles.previous}>
            <summary>Xem kết quả chấm đơn của giám khảo A</summary>
            {singleResult}
          </details>
        ) : null}
      </>
    );
  }

  if (singleResult) return singleResult;
  if (single) return <PanelAttempt attempt={single} kind="single" controller={controller} connected={connected} />;
  return null;
}
