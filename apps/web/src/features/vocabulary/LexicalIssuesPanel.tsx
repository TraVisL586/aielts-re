import { BookOpenCheck } from "lucide-react";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "../../design-system";
import { CoachPanel } from "./CoachPanel";
import { SavePanel, type WordPick } from "./WordSaver";
import styles from "./WordSaver.module.css";

export type LexicalIssueType =
  "spelling" | "word_form" | "collocation" | "word_choice" | "register" | "imprecise" | "repetition" | "cliche";

export type LexicalIssueLevel = "basic" | "general" | "academic";

export interface LexicalIssueInput {
  type: LexicalIssueType;
  original: string;
  target: string;
  sentence: string;
  start_char: number;
  note: string;
  level: LexicalIssueLevel;
  severity?: string;
  source?: string;
}

const TYPES: Record<LexicalIssueType, string> = {
  spelling: "Chính tả",
  word_form: "Dạng từ",
  collocation: "Kết hợp từ",
  word_choice: "Chọn từ",
  register: "Văn phong",
  imprecise: "Chưa chính xác",
  repetition: "Lặp từ",
  cliche: "Cụm sáo rỗng",
};

const LEVELS: Record<LexicalIssueLevel, string> = {
  basic: "từ cơ bản",
  general: "từ phổ thông",
  academic: "từ học thuật",
};

export interface LexicalIssuesPanelProps {
  issues: LexicalIssueInput[];
}

/** Danh sách mục từ vựng để học sau khi chấm bài; hoàn toàn không dùng để tính lại band điểm. */
export function LexicalIssuesPanel({ issues }: LexicalIssuesPanelProps) {
  const [pick, setPick] = useState<WordPick | null>(null);
  const region = useRef<HTMLElement>(null);
  if (!issues.length) return null;

  const groups = (Object.keys(TYPES) as LexicalIssueType[]).filter((type) =>
    issues.some((issue) => issue.type === type),
  );
  const learnable = issues.filter((issue) => issue.type !== "repetition");

  return (
    <section ref={region} className={styles.issues} aria-label="Từ vựng cần cải thiện">
      <h3 className={styles.issuesTitle}>
        <BookOpenCheck size={18} aria-hidden="true" />
        <span>Từ vựng cần cải thiện</span>
      </h3>
      <p className={styles.issuesLead}>
        Danh sách này giúp bạn học từ. Điểm Lexical Resource được chấm tổng thể theo tiêu chí, không tính theo số mục
        dưới đây.
      </p>
      {groups.map((type) => (
        <div key={type} className={styles.group}>
          <h4>{TYPES[type]}</h4>
          <ul>
            {issues
              .filter((issue) => issue.type === type)
              .map((issue) => (
                <li key={`${issue.start_char}-${issue.target}`}>
                  <span>
                    {issue.type === "repetition" ? (
                      <strong lang="en">{issue.target}</strong>
                    ) : (
                      <>
                        <s lang="en">{issue.original}</s> → <strong lang="en">{issue.target}</strong>
                      </>
                    )}
                    <small>
                      {issue.note}
                      {issue.severity === "impedes" ? " · có thể gây hiểu nhầm" : ""} · {LEVELS[issue.level]}
                      {issue.source === "model" ? " · AI gợi ý" : ""}
                    </small>
                  </span>
                  {issue.type !== "repetition" ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setPick({
                          word: issue.target,
                          context: issue.sentence,
                          x: 0,
                          y: 0,
                          issueType: issue.type,
                        })
                      }
                    >
                      Lưu để ôn
                    </Button>
                  ) : null}
                </li>
              ))}
          </ul>
        </div>
      ))}
      {learnable.length > 0 ? (
        <CoachPanel
          issues={learnable.map(({ type, original, target, sentence }) => ({ type, original, target, sentence }))}
          onFinished={async () => {}}
        />
      ) : null}
      {pick
        ? createPortal(
            <div className={styles.layer}>
              <div className={styles.shade} onClick={() => setPick(null)} />
              <SavePanel pick={pick} onClose={() => setPick(null)} />
            </div>,
            region.current?.closest("dialog") ?? document.body,
          )
        : null}
    </section>
  );
}
