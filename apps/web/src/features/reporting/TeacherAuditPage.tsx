import { Input, Select } from "../../design-system";
import { Button, EstimateNotice, GlassSurface, PageHeader } from "../../design-system";
import styles from "./reporting.module.css";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { useSearchParams } from "react-router-dom";
import { parseJson, query } from "../../services/reportingService";
import type { AuditEntry, Page } from "../../types/reporting";
import { ACTIONS, Band, dateTime, LoadNotice, PageControls, REVIEW_STATES, useUc10Resource } from "./shared";

const initial = { action: "", learner: "", target: "", since: "", until: "" };

function AuditValue({ value, changed = false }: { value: string | null; changed?: boolean }) {
  const record = parseJson<Record<string, unknown>>(value, {});
  const status =
    typeof record.status === "string"
      ? (REVIEW_STATES[record.status as keyof typeof REVIEW_STATES] ?? record.status)
      : "";
  const replacement = record.replacement as
    { overall_band?: unknown; criteria?: Record<string, number> } | null | undefined;
  const band = [replacement?.overall_band, record.effective_score, record.overall_band, record.score].find(
    (value) => typeof value === "number",
  );
  if (typeof band !== "number" && !status) return <>—</>;
  return (
    <div className={styles["audit-value"]} data-changed={changed || undefined}>
      {typeof band === "number" && <Band value={band} source={changed ? "teacher_approved" : undefined} />}
      {status && <small>{status}</small>}
      {replacement?.criteria && (
        <small>
          {Object.entries(replacement.criteria)
            .map(([code, score]) => code + " " + score.toFixed(1))
            .join(" · ")}
        </small>
      )}
    </div>
  );
}

export function TeacherAuditPage() {
  const [params, setParams] = useSearchParams();
  const filterKey = params.toString();
  const filters = {
    action: params.get("action") ?? "",
    target: params.get("review") ?? "",
    learner: params.get("learner") ?? "",
    since: params.get("since") ?? "",
    until: params.get("until") ?? "",
  };
  const [draft, setDraft] = useState(filters);
  const cursor = params.get("cursor") ?? "0";
  useEffect(() => {
    const current = new URLSearchParams(filterKey);
    setDraft({
      action: current.get("action") ?? "",
      target: current.get("review") ?? "",
      learner: current.get("learner") ?? "",
      since: current.get("since") ?? "",
      until: current.get("until") ?? "",
    });
  }, [filterKey]);
  function setCursor(value: string) {
    const next = new URLSearchParams(params);
    if (value === "0") next.delete("cursor");
    else next.set("cursor", value);
    setParams(next);
  }
  const [filterError, setFilterError] = useState("");
  const { data, loading, error, refresh } = useUc10Resource<Page<AuditEntry>>(
    query("/teacher/audit-logs", {
      action: filters.action,
      target_id: filters.target,
      learner_id: filters.learner,
      cursor,
      limit: "25",
      since: filters.since ? filters.since + "T00:00:00+07:00" : undefined,
      until: filters.until ? filters.until + "T00:00:00+07:00" : undefined,
    }),
  );

  function apply(event: FormEvent) {
    event.preventDefault();
    if (draft.since && draft.until && draft.since >= draft.until) {
      setFilterError("Ngày bắt đầu phải trước ngày kết thúc.");
      return;
    }
    setFilterError("");
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(draft)) {
      if (value.trim()) next.set(key === "target" ? "review" : key, value.trim());
    }
    if (next.toString() === filterKey) refresh();
    else setParams(next);
  }

  function reset() {
    setDraft(initial);
    setFilterError("");
    setParams({});
  }

  return (
    <div className={styles.page}>
      <PageHeader
        title="Nhật ký kiểm toán phê duyệt điểm"
        back={{ to: "/teacher/approval", label: "Hàng đợi duyệt" }}
        actions={
          <Button disabled={loading} onClick={refresh}>
            Làm mới nhật ký
          </Button>
        }
      />
      <EstimateNotice />
      <form className={styles["workspace-filters"]} onSubmit={apply}>
        <label>
          Mã học viên
          <Input
            value={draft.learner}
            maxLength={128}
            onChange={(e) => setDraft({ ...draft, learner: e.target.value })}
            placeholder="Tất cả học viên"
          />
        </label>
        <label>
          Hành động
          <Select value={draft.action} onChange={(e) => setDraft({ ...draft, action: e.target.value })}>
            <option value="">Tất cả hành động</option>
            {["edit", "publish"].map((action) => (
              <option key={action} value={action}>
                {ACTIONS[action]}
              </option>
            ))}
          </Select>
        </label>
        <label>
          Mã lượt duyệt
          <Input
            value={draft.target}
            maxLength={128}
            onChange={(e) => setDraft({ ...draft, target: e.target.value })}
            placeholder="Tất cả lượt duyệt"
          />
        </label>
        <label>
          Từ ngày (UTC+7)
          <Input type="date" value={draft.since} onChange={(e) => setDraft({ ...draft, since: e.target.value })} />
        </label>
        <label>
          Đến trước ngày (UTC+7)
          <Input type="date" value={draft.until} onChange={(e) => setDraft({ ...draft, until: e.target.value })} />
        </label>
        <Button type="submit" disabled={loading}>
          Áp dụng bộ lọc
        </Button>
        <Button type="button" onClick={reset}>
          Đặt lại
        </Button>
      </form>
      {filterError && <p role="alert">{filterError}</p>}
      <GlassSurface as="section" tier="solid" padding="lg" radius="lg" className={styles.stack}>
        <LoadNotice loading={loading} error={error} refresh={refresh} />
        {data &&
          (data.items.length === 0 ? (
            <p className={styles["workspace-empty"]} role="status">
              Không có bản ghi phù hợp.
            </p>
          ) : (
            <div className={styles["workspace-table-scroll"]}>
              <table className={styles["workspace-table"] + " " + styles["audit-table"]}>
                <thead>
                  <tr>
                    <th>Thời gian</th>
                    <th>Người thực hiện</th>
                    <th>Học viên và bài nộp</th>
                    <th>Hành động</th>
                    <th>Giá trị cũ</th>
                    <th>Giá trị mới</th>
                    <th>Lý do</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <tr key={item.audit_id}>
                      <td>
                        <time dateTime={item.at}>{dateTime(item.at)}</time>
                      </td>
                      <td>
                        <span className={styles["actor-avatar"]} aria-hidden="true">
                          {item.actor_id.slice(0, 2).toUpperCase()}
                        </span>{" "}
                        <strong>{item.actor_id}</strong>
                      </td>
                      <td>
                        <strong>{item.submission_id ?? item.target_id}</strong>
                        <small>{item.learner_id ?? item.target_type}</small>
                      </td>
                      <td>
                        <span className={styles["audit-action"]} data-action={item.action}>
                          {ACTIONS[item.action] ?? item.action}
                        </span>
                      </td>
                      <td>
                        <AuditValue value={item.old_value_json} />
                      </td>
                      <td>
                        <AuditValue value={item.new_value_json} changed />
                      </td>
                      <td className={styles["uc10-text"]}>{item.decision_reason || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        <div className={styles["card-footer"]}>
          {data && <span>Hiển thị {data.items.length} bản ghi trong trang này</span>}
          <PageControls cursor={cursor} next={data?.next_cursor ?? null} loading={loading} change={setCursor} />
        </div>
      </GlassSurface>
    </div>
  );
}
