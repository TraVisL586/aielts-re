import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  Button,
  Chip,
  ClayButton,
  CriterionScore,
  EvidenceHighlight,
  EvidenceQuote,
  GlassSurface,
  ResultHeader,
  Tabs,
  tabPanelId,
  useMotion,
  type HighlightSpan,
} from "../../../design-system";
import { useSession } from "../../auth";
import { LexicalIssuesPanel, SaveWordButton, WordSaver } from "../../vocabulary";
import type { WritingAssessment, WritingCorrection, WritingCriterion } from "../../../types/writing";
import { WRITING_HISTORY_HREF } from "../rooms/roomFacts";
import { WritingAce } from "../WritingAce";
import { formatElapsed } from "../writingTimer";
import { CORRECTION_CATEGORY, criterionCode, WRITING_FLAG_LABELS, wordDiff, wordsWorthSaving } from "./gradingFacts";
import styles from "./Grading.module.css";

const TAB_BASE = "writing-result";
const HIGHLIGHT_PREFIX = "hl";
const quoteId = (id: string) => `quote-${id}`;

export interface WritingResultProps {
  title: string;
  result: WritingAssessment;
  /** Bài đúng như lúc nộp: offset dẫn chứng UTF-16 tính trên bản này. */
  essay: string;
  onRewrite: () => void;
  /** Thay hành động mặc định (một ClayButton + nút phụ); truyền null khi kết quả nằm trong màn khác đã có CTA. */
  actions?: ReactNode;
  extraActions?: ReactNode;
  /** Thông báo dưới đầu kết quả, ví dụ khả năng nâng lên hội đồng, trạng thái góp ý từ vựng. */
  notice?: ReactNode;
  /** false khi kết quả này nằm trong màn khác đã có ACE (một mascot mỗi view). */
  showMascot?: boolean;
}

function FeedbackList({ title, items }: { title: string; items?: string[] }) {
  if (!items?.length) return null;
  return (
    <div className={styles.feedback}>
      <h4>{title}</h4>
      <ul>
        {items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function CorrectionItem({ correction, canSaveWords }: { correction: WritingCorrection; canSaveWords: boolean }) {
  const before = correction.diff?.before ?? correction.original;
  const after = correction.diff?.after ?? correction.suggestion;
  const learnable = canSaveWords ? wordsWorthSaving(before, after) : [];
  return (
    <li className={styles.correction}>
      <Chip tone="info">{CORRECTION_CATEGORY[correction.category]}</Chip>
      <dl className={styles.correctionRows}>
        <div>
          <dt>Câu gốc</dt>
          <dd lang="en">{correction.original}</dd>
        </div>
        <div>
          <dt>Gợi ý</dt>
          <dd lang="en">{correction.suggestion}</dd>
        </div>
        <div>
          <dt>Thay đổi</dt>
          <dd lang="en" className={styles.diff}>
            {wordDiff(before, after).map((token, index) =>
              token.kind === "removed" ? (
                <del key={index}>{token.text}</del>
              ) : token.kind === "added" ? (
                <ins key={index}>{token.text}</ins>
              ) : (
                <span key={index}>{token.text}</span>
              ),
            )}
          </dd>
        </div>
        <div>
          <dt>Lý do</dt>
          <dd>{correction.reason}</dd>
        </div>
        {learnable.length ? (
          <div>
            <dt>Lưu từ mới</dt>
            <dd className={styles.saveWords}>
              {learnable.map((word) => (
                <SaveWordButton key={word} word={word} context={correction.suggestion} />
              ))}
            </dd>
          </div>
        ) : null}
      </dl>
    </li>
  );
}

/**
 * Danh sách gợi ý sửa câu đã kiểm chứng, dùng chung cho chấm đơn và từng bản nhận xét của hội đồng.
 * `partial`: một số gợi ý không qua kiểm tra nên đã bị bỏ, điểm vẫn giữ nguyên (score-first-salvage).
 */
export function WritingCorrections({
  corrections,
  feedbackStatus,
}: {
  corrections: WritingCorrection[];
  feedbackStatus?: "complete" | "partial";
}) {
  const account = useSession();
  const list = (
    <ol className={styles.corrections}>
      {corrections.map((correction, correctionIndex) => (
        <CorrectionItem key={correctionIndex} correction={correction} canSaveWords={account.status === "learner"} />
      ))}
    </ol>
  );
  return (
    <>
      {corrections.length ? (
        account.status === "learner" ? (
          <WordSaver>{list}</WordSaver>
        ) : (
          list
        )
      ) : feedbackStatus === "partial" ? null : (
        <p className={styles.muted}>Lượt chấm này không có gợi ý sửa câu.</p>
      )}
      {feedbackStatus === "partial" ? (
        <p className={styles.muted} role="note">
          Lần chấm này chưa có đủ gợi ý sửa câu: một số gợi ý chưa qua kiểm tra nên đã được bỏ. Điểm không bị ảnh hưởng.
        </p>
      ) : null}
    </>
  );
}

function criterionSpans(criterion: WritingCriterion, criterionIndex: number): HighlightSpan[] {
  const code = criterionCode(criterion.criterion);
  return criterion.evidence.map((evidence, index) => ({
    id: `${criterionIndex}-${index}`,
    start: evidence.start_char,
    end: evidence.end_char,
    label: `${code} ${index + 1}`,
  }));
}

/** Màn kết quả UC02 theo docs/ux/assessment-results.md mục 1–2. */
export function WritingResult({
  title,
  result,
  essay,
  onRewrite,
  actions,
  extraActions,
  notice,
  showMascot = true,
}: WritingResultProps) {
  const account = useSession();
  const canSaveWords = account.status === "learner";
  const lexicalIssues = result.lexical_issues ?? [];
  const { reduced } = useMotion();
  const [tab, setTab] = useState("0");
  const [activeEvidence, setActiveEvidence] = useState<string | null>(null);
  const index = Number(tab);
  const criterion = result.criteria[index] ?? result.criteria[0];
  const spans = criterionSpans(criterion, index);

  const reveal = (elementId: string) => {
    const element = document.getElementById(elementId);
    element?.scrollIntoView?.({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
    element?.focus?.({ preventScroll: true });
  };

  const meta = (
    <>
      <span>{result.word_count} từ · do hệ thống đếm khi chấm</span>
      {result.pacing ? (
        <span>
          Thời gian {formatElapsed(result.pacing.time_spent_seconds)} · {result.pacing.wpm.toLocaleString("vi-VN")}{" "}
          từ/phút
        </span>
      ) : null}
      {result.model_fallback ? <span>Chấm bằng model dự phòng</span> : null}
      {account.status === "learner" ? (
        <span>
          Xem lại các lần chấm trong <Link to={WRITING_HISTORY_HREF}>Lịch sử chấm</Link>
        </span>
      ) : account.status !== "teacher" ? (
        <span>Kết quả của khách dùng thử không được lưu</span>
      ) : null}
    </>
  );

  const essayHighlight = (
    <EvidenceHighlight
      text={essay}
      spans={spans}
      activeId={activeEvidence}
      onSelect={(id) => {
        setActiveEvidence(id);
        reveal(quoteId(id));
      }}
      label="Bài đã nộp với dẫn chứng được tô sáng"
      idPrefix={HIGHLIGHT_PREFIX}
      lang="en"
    />
  );

  return (
    <div className={`${styles.result} ds-reveal-criteria`}>
      <GlassSurface tier="solid" padding="lg" radius="lg">
        <ResultHeader
          title={title}
          band={result.overall_band}
          kind="ai"
          flags={result.flags}
          flagLabels={WRITING_FLAG_LABELS}
          meta={meta}
          actions={
            actions === undefined ? (
              <>
                <ClayButton to="/writing">Luyện đề khác</ClayButton>
                <Button variant="secondary" onClick={onRewrite}>
                  Viết lại đề này
                </Button>
                {extraActions}
              </>
            ) : (
              actions
            )
          }
        />
        {showMascot ? (
          <WritingAce
            phase={result.flags.length ? "review" : "resting"}
            eventKey={result.run_id}
            size={64}
            className={styles.resultAce}
          >
            {result.flags.length
              ? "ACE gợi ý bạn đọc kỹ các cờ ở trên trước khi viết lại."
              : "ACE nhắc: đây là điểm ước lượng, hãy đọc dẫn chứng của từng tiêu chí."}
          </WritingAce>
        ) : null}
        {notice ? <div className={styles.notice}>{notice}</div> : null}
      </GlassSurface>

      <div className={styles.resultGrid}>
        <GlassSurface
          as="section"
          tier="solid"
          padding="lg"
          radius="lg"
          className={styles.criteriaPanel}
          aria-label="Điểm theo tiêu chí"
        >
          <Tabs
            label="Tiêu chí chấm"
            idBase={TAB_BASE}
            value={tab}
            onChange={(next) => {
              setTab(next);
              setActiveEvidence(null);
            }}
            items={result.criteria.map((item, itemIndex) => ({
              value: String(itemIndex),
              label: (
                <>
                  <span aria-hidden="true">{criterionCode(item.criterion)}</span>
                  <span className="ds-visually-hidden">{item.criterion}</span>
                </>
              ),
            }))}
          />
          <div
            key={tab}
            role="tabpanel"
            id={tabPanelId(TAB_BASE, tab)}
            aria-labelledby={`${TAB_BASE}-tab-${tab}`}
            className={`${styles.tabPanel} ds-enter`}
          >
            <CriterionScore
              name={criterion.criterion}
              code={criterionCode(criterion.criterion)}
              band={criterion.band}
              kind="ai"
              comment={criterion.comment}
              descriptorRefs={criterion.descriptor_refs}
            >
              <FeedbackList title="Điểm mạnh" items={criterion.strengths} />
              <FeedbackList title="Điểm cần cải thiện" items={criterion.weaknesses} />
              <FeedbackList title="Cách nâng điểm" items={criterion.how_to_improve} />
            </CriterionScore>
            <div className={styles.quotes}>
              <h4>Dẫn chứng trong bài</h4>
              {criterion.evidence.map((evidence, evidenceIndex) => {
                const id = `${index}-${evidenceIndex}`;
                return (
                  <EvidenceQuote
                    key={id}
                    id={quoteId(id)}
                    label={spans[evidenceIndex].label}
                    quote={evidence.quote}
                    rationale={evidence.rationale}
                    lang="en"
                    active={activeEvidence === id}
                    onLocate={() => {
                      setActiveEvidence(id);
                      reveal(`${HIGHLIGHT_PREFIX}-${id}`);
                    }}
                  />
                );
              })}
            </div>
          </div>
        </GlassSurface>

        <GlassSurface
          as="section"
          tier="solid"
          padding="lg"
          radius="lg"
          className={styles.essayPanel}
          aria-labelledby="writing-result-essay"
        >
          <h3 id="writing-result-essay" className={styles.heading}>
            Bài đã nộp · dẫn chứng {criterionCode(criterion.criterion)}
          </h3>
          {canSaveWords ? <WordSaver>{essayHighlight}</WordSaver> : essayHighlight}
        </GlassSurface>
      </div>

      <GlassSurface as="section" tier="solid" padding="lg" radius="lg" aria-labelledby="writing-result-corrections">
        <h3 id="writing-result-corrections" className={styles.heading}>
          Gợi ý sửa câu
        </h3>
        <WritingCorrections corrections={result.corrections} feedbackStatus={result.feedback_status} />
      </GlassSurface>

      {canSaveWords ? (
        lexicalIssues.length > 0 ? (
          <GlassSurface as="section" tier="panel" padding="md" radius="lg" aria-label="Góp ý từ vựng">
            <LexicalIssuesPanel issues={lexicalIssues} />
          </GlassSurface>
        ) : (
          <GlassSurface tier="panel" padding="md" radius="lg" className={styles.later}>
            <span className={styles.muted}>
              Lượt chấm này chưa có mục từ vựng riêng; bạn có thể bôi đen từ tiếng Anh trong bài viết hoặc gợi ý sửa câu
              để lưu vào sổ tay từ vựng.
            </span>
          </GlassSurface>
        )
      ) : (
        <GlassSurface tier="panel" padding="md" radius="lg" className={styles.later}>
          <span className={styles.muted}>
            {lexicalIssues.length > 0
              ? `Có ${lexicalIssues.length} góp ý từ vựng cho bài này. Đăng nhập tài khoản học viên để xem chi tiết và lưu vào sổ tay từ vựng.`
              : "Đăng nhập tài khoản học viên để lưu từ tiếng Anh từ bài viết vào sổ tay từ vựng."}
          </span>
        </GlassSurface>
      )}
    </div>
  );
}
