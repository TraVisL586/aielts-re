import { Scale } from "lucide-react";
import { Mascot, useMascotPhase, type MascotState } from "../../brand";
import { useState, type ReactNode } from "react";
import {
  Chip,
  CriterionScore,
  EstimateLabel,
  EvidenceHighlight,
  EvidenceQuote,
  GlassSurface,
  ResultHeader,
  SegmentedControl,
  Tabs,
  tabPanelId,
  useMotion,
  type HighlightSpan,
} from "../../design-system";
import type { PanelAssessment, PublishedPanel } from "../../types/panel";
import {
  DECISION_ACTIONS,
  DECISION_CRITERIA,
  exceedsThreshold,
  formatDelta,
  MODERATOR_RULE,
  panelCriterionCode,
  panelSourceLabel,
} from "./panelProgress";
import styles from "./Panel.module.css";

type Role = "A" | "B" | "moderator";
const TAB_BASE = "panel-result";
const HL_PREFIX = "panel-hl";
const quoteId = (id: string) => `panel-quote-${id}`;

const PANEL_MASCOT_MAP: Partial<Record<"ready" | "review", MascotState>> = {
  ready: "static",
  review: "encourage",
};

export interface PanelResultViewProps {
  result: PublishedPanel;
  /** Bài đúng như lúc nộp; offset dẫn chứng của A/B/moderator tính trên bản này. */
  essay: string;
  /** Một CTA bước tiếp theo (ClayButton) và hành động phụ. */
  actions?: ReactNode;
  /** Gợi ý sửa câu của bản nhận xét đang chọn; Writing truyền vào để dùng chung cách hiển thị với chấm đơn. */
  renderCorrections?: (assessment: PanelAssessment) => ReactNode;
}

function DeltaCell({ value, scope }: { value: number; scope: "overall" | "criterion" }) {
  return (
    <td>
      {formatDelta(value)}
      {exceedsThreshold(value, scope) ? (
        <>
          {" "}
          <Chip tone="warning">Vượt ngưỡng</Chip>
        </>
      ) : null}
    </td>
  );
}

function ScoreTable({ result }: { result: PublishedPanel }) {
  const { A, B } = result.examiner_assessments;
  const kind = result.publication_status === "published_teacher" ? "teacher-approved" : "ai";
  return (
    <div className={styles.tableWrap}>
      <table className={styles.scores}>
        <caption>Điểm từng giám khảo, độ lệch và điểm cuối của hội đồng</caption>
        <thead>
          <tr>
            <th scope="col">Tiêu chí</th>
            <th scope="col">Giám khảo A</th>
            <th scope="col">Giám khảo B</th>
            <th scope="col">Độ lệch</th>
            <th scope="col">Điểm cuối</th>
          </tr>
        </thead>
        <tbody>
          {result.final_score.criteria.map((row) => {
            const code = panelCriterionCode(row.criterion);
            const a = A.criteria.find((item) => item.criterion === row.criterion);
            const b = B.criteria.find((item) => item.criterion === row.criterion);
            return (
              <tr key={row.criterion}>
                <th scope="row">
                  <span className={styles.code}>{code}</span> {row.criterion}
                </th>
                <td>
                  {a ? <EstimateLabel value={a.band} kind="ai" size="sm" caption={`${code} giám khảo A`} /> : "—"}
                </td>
                <td>
                  {b ? <EstimateLabel value={b.band} kind="ai" size="sm" caption={`${code} giám khảo B`} /> : "—"}
                </td>
                <DeltaCell value={result.delta.criteria[code] ?? 0} scope="criterion" />
                <td>
                  <EstimateLabel value={row.band} kind={kind} size="sm" caption={`${code} điểm cuối`} />
                </td>
              </tr>
            );
          })}
          <tr>
            <th scope="row">Overall</th>
            <td>
              <EstimateLabel value={A.overall_band} kind="ai" size="sm" caption="Overall giám khảo A" />
            </td>
            <td>
              <EstimateLabel value={B.overall_band} kind="ai" size="sm" caption="Overall giám khảo B" />
            </td>
            <DeltaCell value={result.delta.overall} scope="overall" />
            <td>
              <EstimateLabel
                value={result.final_score.overall_band}
                kind={kind}
                size="sm"
                caption="Overall điểm cuối"
              />
            </td>
          </tr>
        </tbody>
      </table>
      <p className={styles.muted}>{MODERATOR_RULE}</p>
    </div>
  );
}

function Decision({ result }: { result: PublishedPanel }) {
  const moderator = result.moderator_decision;
  const teacher = result.teacher_decision_summary;
  if (!moderator && !teacher) return null;
  return (
    <GlassSurface
      as="section"
      tier="solid"
      padding="lg"
      radius="lg"
      className={styles.decision}
      aria-labelledby="panel-decision-title"
    >
      <h3 id="panel-decision-title" className={styles.heading}>
        <Scale size={18} aria-hidden="true" /> Lý do chốt điểm
      </h3>
      {teacher ? (
        <div className={styles.decisionBlock}>
          <h4>Quyết định của giáo viên · {teacher.action === "adjust" ? "Điều chỉnh điểm" : "Duyệt kết quả"}</h4>
          <p>{teacher.reason}</p>
        </div>
      ) : null}
      {moderator ? (
        <div className={styles.decisionBlock}>
          <h4>Moderator · {moderator.decision === "refer_teacher" ? "Chuyển giáo viên" : "Đã phân xử"}</h4>
          <p>{moderator.rationale}</p>
          {moderator.resolutions.length ? (
            <ul className={styles.resolutions}>
              {moderator.resolutions.map((row, index) => (
                <li key={`${row.criterion}-${index}`}>
                  <strong>
                    {DECISION_CRITERIA[row.criterion] ?? row.criterion} · {DECISION_ACTIONS[row.action]}
                  </strong>
                  <p>{row.reason}</p>
                  {row.outside_range_reason ? <p>{row.outside_range_reason}</p> : null}
                  {row.descriptor_refs.length ? (
                    <p className={styles.muted}>Tham chiếu tiêu chí: {row.descriptor_refs.join(", ")}</p>
                  ) : null}
                  {row.evidence_refs.length ? (
                    <p className={styles.muted}>
                      Dẫn chứng đối chiếu:{" "}
                      {row.evidence_refs.map((ref) => `${ref.criterion} #${ref.evidence_index + 1}`).join(", ")}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          {moderator.unresolved_issues.length ? (
            <>
              <h4>Điểm cần giáo viên xem</h4>
              <ul className={styles.resolutions}>
                {moderator.unresolved_issues.map((row, index) => (
                  <li key={`${row.criterion}-${index}`}>
                    <strong>{DECISION_CRITERIA[row.criterion] ?? row.criterion}</strong>
                    <p>
                      {row.issue} · {row.impact_on_score}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      ) : null}
    </GlassSurface>
  );
}

/** Kết quả hội đồng UC07 theo docs/ux/assessment-results.md mục 4: điểm từng giám khảo, độ lệch, moderator. */
export function PanelResultView({ result, essay, actions, renderCorrections }: PanelResultViewProps) {
  const { reduced } = useMotion();
  const moderatorAssessment = result.moderator_decision?.assessment ?? null;
  const mascot = useMascotPhase(
    PANEL_MASCOT_MAP,
    result.moderator_called || result.moderator_decision?.unresolved_issues.length ? "review" : "ready",
    result.run_id,
  );
  const [role, setRole] = useState<Role>(result.source === "moderator" && moderatorAssessment ? "moderator" : "A");
  const [tab, setTab] = useState("0");
  const [active, setActive] = useState<string | null>(null);
  const kind = result.publication_status === "published_teacher" ? "teacher-approved" : "ai";

  const assessment: PanelAssessment =
    role === "moderator" && moderatorAssessment
      ? moderatorAssessment
      : result.examiner_assessments[role === "B" ? "B" : "A"];
  const finalRow = result.final_score.criteria[Number(tab)] ?? result.final_score.criteria[0];
  const criterion = assessment.criteria.find((item) => item.criterion === finalRow.criterion) ?? assessment.criteria[0];
  const code = panelCriterionCode(criterion.criterion);
  const roleLabel = role === "moderator" ? "Moderator" : `Giám khảo ${role}`;
  const spans: HighlightSpan[] = criterion.evidence.map((evidence, index) => ({
    id: `${role}-${tab}-${index}`,
    start: evidence.start_char,
    end: evidence.end_char,
    label: `${code} ${index + 1}`,
  }));
  const reveal = (elementId: string) => {
    const element = document.getElementById(elementId);
    element?.scrollIntoView?.({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
    element?.focus?.({ preventScroll: true });
  };

  const meta = (
    <>
      <span>{panelSourceLabel(result)}</span>
      <span>
        {result.moderator_called
          ? "Moderator: đã được gọi vì hai giám khảo lệch vượt ngưỡng"
          : "Moderator: không cần gọi vì hai giám khảo lệch trong ngưỡng"}
      </span>
      {result.pacing ? <span>{result.pacing.word_count} từ · do hệ thống đếm khi chấm</span> : null}
      {result.reused_source_run_id ? <span>Giám khảo A dùng lại bản chấm đơn đã nộp</span> : null}
    </>
  );

  return (
    <div className={`${styles.result} ds-reveal-criteria`}>
      <GlassSurface tier="solid" padding="lg" radius="lg">
        <ResultHeader
          title="Kết quả hội đồng"
          band={result.final_score.overall_band}
          kind={kind}
          meta={meta}
          actions={actions}
        />
        <div className={styles.withMascot}>
          <Mascot state={mascot} size={64} decorative />
          <p className={styles.muted}>
            ACE nhắc: so sánh điểm hai giám khảo trong bảng bên dưới và đọc lý do chốt điểm.
          </p>
        </div>
      </GlassSurface>

      <GlassSurface as="section" tier="solid" padding="lg" radius="lg" aria-label="Điểm từng giám khảo">
        <ScoreTable result={result} />
      </GlassSurface>

      <div className={styles.resultGrid}>
        <GlassSurface
          as="section"
          tier="solid"
          padding="lg"
          radius="lg"
          className={styles.criteriaPanel}
          aria-label="Nhận xét theo tiêu chí"
        >
          <SegmentedControl
            label="Bản nhận xét"
            value={role}
            onChange={(next) => {
              setRole(next);
              setActive(null);
            }}
            options={[
              { value: "A", label: "Giám khảo A" },
              { value: "B", label: "Giám khảo B" },
              ...(moderatorAssessment ? [{ value: "moderator" as const, label: "Moderator" }] : []),
            ]}
          />
          <Tabs
            label="Tiêu chí"
            idBase={TAB_BASE}
            value={tab}
            onChange={(next) => {
              setTab(next);
              setActive(null);
            }}
            items={result.final_score.criteria.map((row, index) => ({
              value: String(index),
              label: (
                <>
                  <span aria-hidden="true">{panelCriterionCode(row.criterion)}</span>
                  <span className="ds-visually-hidden">{row.criterion}</span>
                </>
              ),
            }))}
          />
          <div
            key={`${role}-${tab}`}
            role="tabpanel"
            id={tabPanelId(TAB_BASE, tab)}
            aria-labelledby={`${TAB_BASE}-tab-${tab}`}
            className={`${styles.tabPanel} ds-enter`}
          >
            <p className={styles.muted}>Nguồn nhận xét · {roleLabel}</p>
            <CriterionScore
              name={criterion.criterion}
              code={code}
              band={criterion.band}
              kind="ai"
              comment={criterion.comment}
              descriptorRefs={criterion.descriptor_refs}
            />
            {criterion.evidence.map((evidence, index) => {
              const id = spans[index].id;
              return (
                <EvidenceQuote
                  key={id}
                  id={quoteId(id)}
                  label={spans[index].label}
                  quote={evidence.quote}
                  rationale={evidence.rationale}
                  lang="en"
                  active={active === id}
                  onLocate={() => {
                    setActive(id);
                    reveal(`${HL_PREFIX}-${id}`);
                  }}
                />
              );
            })}
          </div>
        </GlassSurface>
        <GlassSurface
          as="section"
          tier="solid"
          padding="lg"
          radius="lg"
          className={styles.essayPanel}
          aria-labelledby="panel-result-essay"
        >
          <h3 id="panel-result-essay" className={styles.heading}>
            Bài đã nộp · dẫn chứng {code} của {roleLabel}
          </h3>
          <EvidenceHighlight
            text={essay}
            spans={spans}
            activeId={active}
            onSelect={(id) => {
              setActive(id);
              reveal(quoteId(id));
            }}
            label="Bài đã nộp với dẫn chứng của hội đồng"
            idPrefix={HL_PREFIX}
            lang="en"
          />
        </GlassSurface>
      </div>

      {renderCorrections ? (
        <GlassSurface as="section" tier="solid" padding="lg" radius="lg" aria-labelledby="panel-result-corrections">
          <h3 id="panel-result-corrections" className={styles.heading}>
            Gợi ý sửa câu · {roleLabel}
          </h3>
          {renderCorrections(assessment)}
        </GlassSurface>
      ) : null}

      <Decision result={result} />
    </div>
  );
}
