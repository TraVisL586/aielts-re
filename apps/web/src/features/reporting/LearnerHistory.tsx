import { Button, GlassSurface, Input } from "../../design-system";
import { BookOpen, Eye, Headphones, LayoutGrid, Mic2, PenLine, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { query } from "../../services/reportingService";
import type { LearnerSubmission, LearnerSubmissionPage, Skill } from "../../types/reporting";
import {
  Band,
  dateTime,
  LEARNER_HISTORY_HASH,
  LEARNER_HISTORY_ID,
  LoadNotice,
  PageControls,
  SKILLS,
  useUc10Resource,
} from "./shared";
import styles from "./reporting.module.css";

const labels: Record<string, string> = {
  queued: "Chờ chấm",
  running: "Đang chấm",
  awaiting_teacher: "Chờ duyệt",
  regrade_required: "Chờ chấm lại",
  failed: "Chấm lỗi",
  interrupted: "Gián đoạn",
  completed: "Đã xử lý",
  unknown: "Đã nộp",
};
const icons = { writing: PenLine, speaking: Mic2, listening: Headphones, reading: BookOpen };
const skills = Object.keys(icons) as Skill[];

function SubmissionRow({ item, history, week }: { item: LearnerSubmission; history?: Skill; week?: string }) {
  const Icon = icons[item.skill];
  return (
    <li className={styles.historyRow}>
      <span className={styles.historyIcon}>
        <Icon size={21} aria-hidden="true" />
      </span>
      <div className={styles.historyItem}>
        <span className={styles.historyTag}>{SKILLS[item.skill]}</span>
        <h3>{item.title || item.task_label}</h3>
        <p>
          {item.title && `${item.task_label} · `}
          <time dateTime={item.submitted_at}>{dateTime(item.submitted_at)}</time>
          {" · "}
          {item.overall_band != null && ["completed", "unknown"].includes(item.processing_status)
            ? "Đã công bố"
            : (labels[item.processing_status] ?? "Đã nộp")}
        </p>
      </div>
      <div className={styles.historyResult}>
        {item.overall_band != null && (
          <>
            <Band value={item.overall_band} source={item.score_source ?? undefined} />
          </>
        )}
      </div>
      <Link
        className={styles.historyReview}
        to={query("/reports", { week, history, submission: item.submission_id })}
        aria-label={`Xem lại ${item.title || item.task_label}, ${dateTime(item.submitted_at)}`}
      >
        <Eye size={17} aria-hidden="true" /> Xem lại
      </Link>
    </li>
  );
}

export function LearnerHistory({ refreshVersion, anchorReady }: { refreshVersion: number; anchorReady: boolean }) {
  const { hash, pathname } = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const skill = skills.find((option) => option === params.get("history"));
  const week = params.get("week") ?? undefined;
  const heading = useRef<HTMLHeadingElement>(null);
  const anchorVisited = useRef(false);
  const showHistoryAnchor = hash === LEARNER_HISTORY_HASH && !params.has("submission");
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState({ skill, cursor: "0" });
  const cursor = page.skill === skill ? page.cursor : "0";
  const setCursor = (value: string) => setPage({ skill, cursor: value });
  const state = useUc10Resource<LearnerSubmissionPage>(
    query("/reports/submissions", {
      skill,
      search: search || undefined,
      cursor,
    }),
    refreshVersion,
  );

  useEffect(() => {
    if (!showHistoryAnchor) {
      anchorVisited.current = false;
    } else if (anchorReady && !anchorVisited.current) {
      anchorVisited.current = true;
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "center" });
    }
  }, [anchorReady, showHistoryAnchor]);

  function changeSkill(value?: Skill) {
    const next = new URLSearchParams(params);
    if (value) next.set("history", value);
    else next.delete("history");
    setPage({ skill: value, cursor: "0" });
    if (next.toString() !== params.toString()) {
      navigate({ pathname, search: next.toString(), hash }, { preventScrollReset: true });
    }
  }

  return (
    <GlassSurface
      as="section"
      tier="solid"
      padding="lg"
      radius="lg"
      className={styles.stack}
      aria-labelledby={LEARNER_HISTORY_ID}
    >
      <h2 id={LEARNER_HISTORY_ID} ref={heading} tabIndex={-1}>
        Lịch sử bài đã làm
      </h2>
      <form
        className={styles.historyFilters}
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(input.trim());
          setCursor("0");
        }}
      >
        <div className={styles.historySkills} role="group" aria-label="Kỹ năng">
          <Button type="button" aria-pressed={!skill} onClick={() => changeSkill()}>
            <LayoutGrid size={16} aria-hidden="true" /> Tất cả
          </Button>
          {skills.map((option) => {
            const Icon = icons[option];
            return (
              <Button key={option} type="button" aria-pressed={skill === option} onClick={() => changeSkill(option)}>
                <Icon size={16} aria-hidden="true" /> {SKILLS[option]}
              </Button>
            );
          })}
        </div>
        <div className={styles.historySearch}>
          <Input
            type="search"
            aria-label="Tìm bài"
            placeholder="Tìm bài…"
            value={input}
            maxLength={140}
            onChange={(event) => {
              setInput(event.target.value);
              if (!event.target.value) {
                setSearch("");
                setCursor("0");
              }
            }}
          />
          <Button type="submit" aria-label="Tìm">
            <Search size={18} aria-hidden="true" />
          </Button>
        </div>
      </form>
      <LoadNotice {...state} />
      {state.data?.items &&
        (state.data.items.length === 0 ? (
          <p role="status">Chưa có bài phù hợp với bộ lọc.</p>
        ) : (
          <ol className={styles.historyList}>
            {state.data.items.map((item) => (
              <SubmissionRow key={item.submission_id} item={item} history={skill} week={week} />
            ))}
          </ol>
        ))}
      <PageControls
        cursor={cursor}
        next={state.data?.next_cursor?.toString() ?? null}
        loading={state.loading}
        change={setCursor}
      />
    </GlassSurface>
  );
}
