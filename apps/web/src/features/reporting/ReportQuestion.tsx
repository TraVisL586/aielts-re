import { Button, GlassSurface, Input, Select, useMotion } from "../../design-system";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { reportingMessage, requestUc10 } from "../../services/reportingService";
import type { NextWeekRecommendation, ReportEvidence } from "../../types/reporting";
import { REASONS } from "./shared";
import { PracticeRecommendation, practiceRecommendationKey } from "./PracticeRecommendation";
import { PublishedEvidence } from "./ReportEvidence";
import { ReportMarkdown } from "./ReportMarkdown";
import styles from "./reporting.module.css";

type Answer = {
  next_offset?: number | null;
  status: "answered" | "unsupported";
  week_start: string | null;
  timezone: string;
  lines: string[];
  markdown?: string | null;
  evidence: ReportEvidence[];
  review_links?: { submission_id: string; review_id: string; reasons: string[] }[];
  recommendations?: NextWeekRecommendation[];
  scheduled_practice?: { activity_id: string; day: string; title: string }[];
  links?: { label: string; href: string }[];
  trace_id?: string | null;
};

const teacherExamples = [
  "Cho tôi xem các bài Writing đã duyệt trong tuần đã chọn.",
  "Hàng đợi duyệt điểm hiện có bao nhiêu bài?",
  "Tổng hợp tình hình học tập trong tuần đã chọn.",
  "Có bài Writing hoặc Speaking nào cần duyệt trong tuần đã chọn?",
];
const learnerExamples = [
  "Mục tiêu điểm của tôi là bao nhiêu?",
  "Điểm Writing gần nhất của tôi còn cách mục tiêu bao nhiêu?",
  "Writing của mình đang yếu ở đâu? Cho mình xem dẫn chứng.",
  "Gợi ý cho tôi vài buổi Writing để thêm vào lộ trình tuần tới.",
  "Tiến độ kế hoạch của tôi thế nào và tuần tới nên luyện gì?",
];

export function useReportQuestion(week: string) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [period, setPeriod] = useState("ngày");
  const [asked, setAsked] = useState({ text: "", week, offset: 0 });
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function ask(text: string, offset = 0, queryWeek = week) {
    if (!text || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setAsked({ text, week: queryWeek, offset });
    setAnswer(null);
    setError("");
    setLoading(true);
    try {
      const result = await requestUc10<Answer>("/reports/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: text, week_start: queryWeek, ...(offset ? { offset } : {}) }),
        signal: controller.signal,
      });
      if (!controller.signal.aborted) setAnswer(result);
    } catch (problem) {
      if (!controller.signal.aborted) {
        setError(reportingMessage(problem));
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        if (!controller.signal.aborted) setLoading(false);
      }
    }
  }

  return { question, setQuestion, answer, error, loading, period, setPeriod, asked, ask };
}

export function ReportQuestion({ week, teacher = false }: { week: string; teacher?: boolean }) {
  const state = useReportQuestion(week);
  return (
    <GlassSurface as="section" tier="solid" padding="lg" radius="lg" className={styles["uc10-report-question"]}>
      <h2>Hỏi về báo cáo</h2>
      <ReportQuestionContent state={state} teacher={teacher} />
    </GlassSurface>
  );
}

export function ReportQuestionContent({
  state,
  teacher,
  compact = false,
}: {
  state: ReturnType<typeof useReportQuestion>;
  teacher: boolean;
  compact?: boolean;
}) {
  const { question, setQuestion, answer, error, loading, period, setPeriod, asked, ask } = state;
  const { reduced } = useMotion();
  const scrollPane = useRef<HTMLDivElement>(null);
  const turn = useRef<HTMLDivElement>(null);
  const reply = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const pane = scrollPane.current;
    const currentTurn = turn.current;
    const currentReply = reply.current;
    if (!compact || !asked.text || !pane || !currentTurn || !currentReply) return;
    const view = pane.getBoundingClientRect();
    const replyBounds = currentReply.getBoundingClientRect();
    const replyPreview = Math.min(replyBounds.height, pane.clientHeight / 2);
    pane.scrollTop += Math.max(
      currentTurn.getBoundingClientRect().top - view.top,
      replyBounds.top + replyPreview - view.bottom,
    );
  }, [asked, compact]);

  function askAgain(offset: number) {
    reply.current?.focus({ preventScroll: true });
    void ask(asked.text, offset, asked.week);
  }

  function searchSubmissions(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const filters = new FormData(event.currentTarget);
    const day = filters.get("day");
    if (!day) return;
    const skill = filters.get("skill") || "Writing và Speaking";
    const status = filters.get("status") || "";
    const text = `Cho tôi xem các bài ${skill} ${status} trong ${period} ${day}.`;
    setQuestion(text);
    void ask(text);
  }

  const composer = (
    <form
      className={compact ? styles.chatComposer : undefined}
      onSubmit={(event) => {
        event.preventDefault();
        void ask(question.trim());
      }}
      aria-busy={loading}
    >
      <label>
        Câu hỏi
        <Input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder={teacher ? "Nên ưu tiên luyện tiêu chí Writing nào?" : "Writing đang yếu ở đâu?"}
          maxLength={500}
          required
        />
      </label>
      <Button type="submit" disabled={loading || !question.trim()}>
        Gửi câu hỏi
      </Button>
    </form>
  );

  return (
    <div className={compact ? styles.chatQuestion : styles["uc10-report-question"]}>
      <span className="ds-visually-hidden" role="status">
        {loading ? "Đang đọc báo cáo…" : ""}
      </span>
      {!compact && composer}
      <div className={styles.chatScroll} ref={scrollPane}>
        <div className={styles["uc10-question-examples"]} aria-label="Câu hỏi gợi ý">
          {(teacher ? teacherExamples : learnerExamples).map((example) => (
            <Button
              type="button"
              key={example}
              disabled={loading}
              onClick={() => {
                setQuestion(example);
                void ask(example);
              }}
            >
              {example}
            </Button>
          ))}
        </div>
        {teacher && (
          <form className={styles["uc10-submission-filters"]} onSubmit={searchSubmissions} aria-busy={loading}>
            <fieldset>
              <legend>Tra lịch sử</legend>
              <label>
                Kỳ tra cứu
                <Select value={period} onChange={(event) => setPeriod(event.target.value)}>
                  {["ngày", "tuần", "tháng", "năm"].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </Select>
              </label>
              <label>
                {period === "tuần" ? "Ngày trong tuần" : "Thời gian"}
                <Input
                  key={period}
                  type={period === "tháng" ? "month" : period === "năm" ? "number" : "date"}
                  name="day"
                  required
                  min={period === "năm" ? 1 : undefined}
                  max={period === "năm" ? 9998 : undefined}
                />
              </label>
              <label>
                Kỹ năng
                <Select name="skill">
                  <option value="">Writing và Speaking</option>
                  <option value="Writing">Writing</option>
                  <option value="Speaking">Speaking</option>
                </Select>
              </label>
              <label>
                Trạng thái
                <Select name="status">
                  <option value="đã duyệt">Đã duyệt</option>
                  <option value="đã chấm">Đã chấm</option>
                </Select>
              </label>
              <Button type="submit" disabled={loading}>
                Xem lịch sử
              </Button>
              <Link to="/teacher/approval">Mở hàng đợi duyệt</Link>
            </fieldset>
          </form>
        )}
        {asked.text && (
          <div className={styles.chatTurn} ref={turn}>
            <div className={styles.chatUserBubble} role="group" aria-label="Câu hỏi đã gửi">
              <p>{asked.text}</p>
            </div>
            <div
              ref={reply}
              className={`${styles.chatReplyBubble}${loading ? " " + styles.chatTypingBubble : ""}`}
              role="group"
              aria-label="Phản hồi của trợ lý"
              tabIndex={-1}
            >
              {loading && (
                <span className={styles.chatTypingDots} data-animated={!reduced} aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
              )}
              {error && (
                <>
                  <p role="alert">{error}</p>
                  <Button onClick={() => askAgain(asked.offset)}>Thử lại</Button>
                </>
              )}
              <div aria-live="polite" className={styles.chatReplyContent}>
                {answer && (
                  <>
                    {answer.week_start && (
                      <p>
                        <strong>Tuần bắt đầu {answer.week_start}</strong> · {answer.timezone}
                      </p>
                    )}
                    {answer.markdown ? (
                      <ReportMarkdown content={answer.markdown} />
                    ) : (
                      answer.lines.map((line, index) => <p key={index}>{line}</p>)
                    )}
                    {Boolean(
                      answer.links?.filter((item) => item.href.startsWith("/") && !item.href.startsWith("//")).length,
                    ) && (
                      <ul aria-label="Liên kết liên quan">
                        {answer.links
                          ?.filter((item) => item.href.startsWith("/") && !item.href.startsWith("//"))
                          .map((item) => (
                            <li key={item.href}>
                              <Link to={item.href}>{item.label}</Link>
                            </li>
                          ))}
                      </ul>
                    )}
                    {answer.next_offset != null && (
                      <Button onClick={() => askAgain(answer.next_offset!)}>Trang tiếp</Button>
                    )}
                    {Boolean(answer.review_links?.length) && (
                      <ul aria-label="Hồ sơ duyệt">
                        {answer.review_links?.map((item) => (
                          <li key={item.review_id}>
                            <Link to={`/teacher/review/${encodeURIComponent(item.review_id)}`}>
                              Mở bài {item.submission_id}
                            </Link>
                            {item.reasons.map((reason) => (
                              <span key={reason}> · {REASONS[reason] ?? reason}</span>
                            ))}
                          </li>
                        ))}
                      </ul>
                    )}
                    {answer.evidence.length > 0 && (
                      <ul aria-label="Minh chứng báo cáo">
                        {answer.evidence.map((item) => (
                          <li key={item.ref}>
                            <PublishedEvidence evidence={item} teacher={teacher} />
                          </li>
                        ))}
                      </ul>
                    )}
                    {!teacher &&
                      answer.recommendations
                        ?.filter((item) => item.activity_id || item.plan_suggestion)
                        .map((item) => <PracticeRecommendation key={practiceRecommendationKey(item)} item={item} />)}
                    {Boolean(answer.scheduled_practice?.length) && (
                      <ul aria-label="Hoạt động đã lên lịch trong lộ trình học">
                        {answer.scheduled_practice?.map((item) => (
                          <li key={item.activity_id}>
                            {teacher ? (
                              <span>{item.title}</span>
                            ) : (
                              <Link to={"/study/learn/" + encodeURIComponent(item.activity_id)}>{item.title}</Link>
                            )}
                            {" · "}
                            {item.day.split("-").reverse().join("/")}
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      {compact && composer}
    </div>
  );
}
