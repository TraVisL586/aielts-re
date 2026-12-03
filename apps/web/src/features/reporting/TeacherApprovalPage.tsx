import { type ReactNode } from "react";
import { ReportChatLauncher } from "./ReportChat";
import { mondayInReportZone, weekMonday } from "./shared";
import { Link, useSearchParams } from "react-router-dom";
import {
  Button,
  EstimateNotice,
  Field,
  GlassSurface,
  Input,
  PageHeader,
  Select,
  StatusBadge,
} from "../../design-system";
import { parseJson, query } from "../../services/reportingService";
import type { Page, QueueItem } from "../../types/reporting";
import { Band, dateTime, LoadNotice, PageControls, REASONS, REVIEW_STATES, SKILLS, useUc10Resource } from "./shared";
import styles from "./reporting.module.css";

export function TeacherApprovalPage() {
  const [params, setParams] = useSearchParams();
  const history = params.get("view") === "history";
  const selectedWeek = params.get("week");
  const week =
    selectedWeek && /^\d{4}-\d{2}-\d{2}$/.test(selectedWeek) && Number.isFinite(Date.parse(selectedWeek))
      ? weekMonday(selectedWeek)
      : mondayInReportZone();
  const navigation = (
    <nav aria-label="Chế độ duyệt điểm" className={styles.controls}>
      <Link to="/teacher/approval" aria-current={history ? undefined : "page"}>
        Chờ duyệt
      </Link>
      <Link to="/teacher/approval?view=history" aria-current={history ? "page" : undefined}>
        Lịch sử chấm và duyệt
      </Link>
    </nav>
  );
  if (history)
    return (
      <div className={styles.page}>
        <PageHeader title="Lịch sử chấm và duyệt" />
        {navigation}
        <Field label="Tuần dùng cho câu hỏi báo cáo">
          <Input
            type="date"
            value={week}
            onChange={(event) => {
              if (event.target.value && Number.isFinite(Date.parse(event.target.value))) {
                const next = new URLSearchParams(params);
                next.set("week", weekMonday(event.target.value));
                setParams(next, { replace: true });
              }
            }}
          />
        </Field>
        <ReportChatLauncher week={week} />
      </div>
    );
  return <ApprovalQueue navigation={navigation} />;
}

function ApprovalQueue({ navigation }: { navigation: ReactNode }) {
  const [searchParams, setParams] = useSearchParams();
  const params = new URLSearchParams(searchParams);
  params.delete("class_id");
  const suffix = params.size ? "?" + params.toString() : "";
  const search = params.get("q") ?? "";
  const skill = params.get("skill") ?? "";
  const reason = params.get("reason") ?? "";
  const sort = params.get("sort") === "newest" ? "newest" : "oldest";
  const cursor = params.get("cursor") ?? "0";
  const state = useUc10Resource<Page<QueueItem>>(
    query("/teacher/approval-queue", {
      skill,
      reason,
      sort,
      q: search,
      cursor,
      limit: "25",
    }),
  );

  function change(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (key !== "cursor") next.delete("cursor");
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  }

  return (
    <div className={styles.page}>
      <PageHeader
        title="Hàng đợi phê duyệt điểm"
        description="Xem bài cần thẩm định và lý do chuyển duyệt."
        actions={
          <Button disabled={state.loading} onClick={state.refresh}>
            Làm mới hàng đợi
          </Button>
        }
      />
      {navigation}
      <GlassSurface tier="panel" padding="md" radius="lg" className={styles.controls}>
        <form
          key={search}
          className={styles.controls}
          onSubmit={(event) => {
            event.preventDefault();
            change("q", String(new FormData(event.currentTarget).get("q") ?? "").trim());
          }}
        >
          <Field label="Mã học viên hoặc mã bài">
            <Input name="q" defaultValue={search} maxLength={128} />
          </Field>
          <Button type="submit">Tìm</Button>
        </form>
        <Field label="Kỹ năng">
          <Select value={skill} onChange={(event) => change("skill", event.target.value)}>
            <option value="">Tất cả kỹ năng</option>
            {Object.entries(SKILLS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Lý do">
          <Select value={reason} onChange={(event) => change("reason", event.target.value)}>
            <option value="">Tất cả lý do</option>
            {Object.entries(REASONS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Sắp xếp">
          <Select value={sort} onChange={(event) => change("sort", event.target.value)}>
            <option value="oldest">Chấm cũ nhất</option>
            <option value="newest">Chấm mới nhất</option>
          </Select>
        </Field>
      </GlassSurface>
      <EstimateNotice />
      <GlassSurface
        as="section"
        tier="solid"
        padding="lg"
        radius="lg"
        className={styles.stack}
        aria-label="Danh sách bài cần thẩm định"
      >
        <LoadNotice {...state} />
        {state.data &&
          (state.data.items.length ? (
            <div className={styles.queue}>
              {state.data.items.map((item) => {
                const reasons = parseJson<string[]>(item.reasons_json, []);
                return (
                  <article key={item.review_id} className={styles.queueItem}>
                    <div>
                      <strong>{item.submission_id}</strong>
                      <p>{item.learner_id}</p>
                    </div>
                    <div>
                      <p>
                        {SKILLS[item.skill]}
                        {item.task_type ? " · " + item.task_type : ""}
                      </p>
                      {typeof item.queue_band === "number" && <Band value={item.queue_band} />}
                    </div>
                    <div>
                      <StatusBadge tone="warning">{REVIEW_STATES[item.status]}</StatusBadge>
                      {reasons.length > 0 && <p>{reasons.map((value) => REASONS[value] ?? value).join(" · ")}</p>}
                    </div>
                    {item.assessed_at && <time dateTime={item.assessed_at}>{dateTime(item.assessed_at)}</time>}
                    <Button size="sm" to={"/teacher/review/" + encodeURIComponent(item.review_id) + suffix}>
                      Mở bài
                    </Button>
                  </article>
                );
              })}
            </div>
          ) : (
            <p role="status">Không có bài trong hàng đợi này.</p>
          ))}
        <PageControls
          cursor={cursor}
          next={state.data?.next_cursor ?? null}
          loading={state.loading}
          change={(value) => change("cursor", value)}
        />
      </GlassSurface>
    </div>
  );
}
