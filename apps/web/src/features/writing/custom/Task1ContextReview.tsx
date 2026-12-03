import { Button, Field, GlassSurface, Input, Select, StatusBadge } from "../../../design-system";
import type {
  Task1ChartPanel,
  Task1ContextResponse,
  Task1DataPoint,
  Task1MapPanel,
  Task1ProcessPanel,
  Task1VisualData,
  Task1VisualPanel,
} from "../../../types/writing";
import styles from "./CustomWriting.module.css";

export interface Task1ContextReviewProps {
  context: Task1ContextResponse;
  draft: Task1VisualData;
  /** Đang gửi xác nhận: khóa mọi ô. */
  busy?: boolean;
  onChange: (data: Task1VisualData) => void;
  onConfirm: () => void;
}

const PANEL_NAMES = { chart: "Biểu đồ / bảng", process: "Quy trình", map: "Bản đồ" } as const;
const PRECISION = { exact: "Chính xác", approximate: "Xấp xỉ", unknown: "Không đọc được" } as const;

function numberValue(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Người học đối chiếu dữ kiện máy đọc từ ảnh đề Task 1 với ảnh gốc, sửa rồi xác nhận trước khi viết.
 * Chỉ sửa giá trị, không thêm/xóa/đổi thứ tự dòng: key theo vị trí giữ focus khi đang gõ.
 */
export function Task1ContextReview({ context, draft, busy = false, onChange, onConfirm }: Task1ContextReviewProps) {
  const confirmed = context.status === "confirmed";
  const locked = busy || confirmed;
  const replacePanel = (index: number, panel: Task1VisualPanel) =>
    onChange({ ...draft, panels: draft.panels.map((item, itemIndex) => (itemIndex === index ? panel : item)) });

  return (
    <GlassSurface
      as="section"
      tier="solid"
      padding="lg"
      radius="lg"
      className={styles.review}
      aria-labelledby="task1-review-title"
    >
      <div className={styles.reviewHead}>
        <div>
          <h2 id="task1-review-title" className={styles.sectionTitle}>
            Kiểm tra dữ kiện đọc từ ảnh
          </h2>
          <p className={styles.muted}>So sánh với ảnh gốc, sửa chỗ chưa đúng rồi xác nhận trước khi viết.</p>
        </div>
        <StatusBadge tone={confirmed ? "success" : "warning"} aria-live="polite">
          {confirmed ? "Đã xác nhận" : "Cần kiểm tra"}
        </StatusBadge>
      </div>

      {context.validation_issues.length > 0 ? (
        <div className={styles.issues} role="status">
          <strong>Hệ thống cần bạn kiểm tra:</strong>
          <ul>
            {context.validation_issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {draft.panels.map((panel, panelIndex) => (
        <fieldset className={styles.panel} key={`${panel.kind}-${panelIndex}`} disabled={locked}>
          <legend className={styles.legend}>
            {PANEL_NAMES[panel.kind]}
            {draft.panels.length > 1 ? ` ${panelIndex + 1}` : ""}
          </legend>
          {panel.kind === "chart" ? (
            <ChartEditor panel={panel} onChange={(next) => replacePanel(panelIndex, next)} />
          ) : null}
          {panel.kind === "process" ? (
            <ProcessEditor panel={panel} onChange={(next) => replacePanel(panelIndex, next)} />
          ) : null}
          {panel.kind === "map" ? (
            <MapEditor panel={panel} onChange={(next) => replacePanel(panelIndex, next)} />
          ) : null}
        </fieldset>
      ))}

      {draft.uncertainties.length > 0 ? (
        <div className={styles.uncertainties}>
          <h3 className={styles.subTitle}>Phần chưa chắc chắn</h3>
          <ul>
            {draft.uncertainties.map((item, index) => (
              <li key={`${item}-${index}`} className={styles.uncertainty}>
                <span>{item}</span>
                <Button
                  size="sm"
                  disabled={locked}
                  aria-label={`Đã đối chiếu: ${item}`}
                  onClick={() =>
                    onChange({ ...draft, uncertainties: draft.uncertainties.filter((_, i) => i !== index) })
                  }
                >
                  Đã đối chiếu
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {confirmed ? null : (
        <Button disabled={busy} onClick={onConfirm}>
          {busy ? "Đang xác nhận…" : "Tôi đã đối chiếu ảnh và xác nhận dữ kiện"}
        </Button>
      )}
      <p className={styles.muted}>
        Xác nhận này ghi nhận bạn đã tự kiểm tra dữ kiện; đây không phải xác nhận của giám khảo hay giáo viên.
      </p>
    </GlassSurface>
  );
}

function TitleField({ value, onChange }: { value?: string | null; onChange: (value: string | null) => void }) {
  return (
    <Field label="Tiêu đề">
      <Input value={value ?? ""} onChange={(event) => onChange(event.target.value || null)} />
    </Field>
  );
}

function ChartEditor({ panel, onChange }: { panel: Task1ChartPanel; onChange: (panel: Task1ChartPanel) => void }) {
  const updatePoint = (seriesIndex: number, pointIndex: number, patch: (point: Task1DataPoint) => Task1DataPoint) =>
    onChange({
      ...panel,
      series: panel.series.map((series, index) =>
        index !== seriesIndex
          ? series
          : { ...series, values: series.values.map((point, i) => (i === pointIndex ? patch(point) : point)) },
      ),
    });

  return (
    <div className={styles.fields}>
      <div className={styles.fieldRow}>
        <TitleField value={panel.title} onChange={(title) => onChange({ ...panel, title })} />
        <Field label="Đơn vị" hint="Ví dụ: percent, people, million">
          <Input
            value={panel.unit ?? ""}
            onChange={(event) => onChange({ ...panel, unit: event.target.value || null })}
          />
        </Field>
      </div>
      {panel.series.map((series, seriesIndex) => (
        <div className={styles.series} key={seriesIndex}>
          <Field label={`Nhãn chuỗi ${seriesIndex + 1}`}>
            <Input
              value={series.label}
              onChange={(event) =>
                onChange({
                  ...panel,
                  series: panel.series.map((item, index) =>
                    index === seriesIndex ? { ...item, label: event.target.value } : item,
                  ),
                })
              }
            />
          </Field>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <caption className="ds-visually-hidden">Dữ liệu chuỗi {series.label || seriesIndex + 1}</caption>
              <thead>
                <tr>
                  <th scope="col">Danh mục</th>
                  <th scope="col">Giá trị</th>
                  <th scope="col">Độ chính xác</th>
                </tr>
              </thead>
              <tbody>
                {series.values.map((point, pointIndex) => (
                  <tr key={pointIndex}>
                    <td>
                      <Input
                        size="sm"
                        aria-label={`Danh mục dòng ${pointIndex + 1}`}
                        value={point.category}
                        onChange={(event) =>
                          updatePoint(seriesIndex, pointIndex, (p) => ({ ...p, category: event.target.value }))
                        }
                      />
                    </td>
                    <td>
                      <Input
                        size="sm"
                        type="number"
                        step="any"
                        aria-label={`Giá trị dòng ${pointIndex + 1}`}
                        value={point.value ?? ""}
                        onChange={(event) => {
                          const value = numberValue(event.target.value);
                          updatePoint(seriesIndex, pointIndex, (p) => ({
                            ...p,
                            value,
                            precision:
                              value === null ? "unknown" : p.precision === "unknown" ? "approximate" : p.precision,
                          }));
                        }}
                      />
                    </td>
                    <td>
                      <Select
                        size="sm"
                        aria-label={`Độ chính xác dòng ${pointIndex + 1}`}
                        value={point.precision}
                        onChange={(event) => {
                          const precision = event.target.value as Task1DataPoint["precision"];
                          updatePoint(seriesIndex, pointIndex, (p) => ({
                            ...p,
                            precision,
                            value: precision === "unknown" ? null : p.value,
                          }));
                        }}
                      >
                        {(Object.keys(PRECISION) as Task1DataPoint["precision"][]).map((key) => (
                          <option key={key} value={key}>
                            {PRECISION[key]}
                          </option>
                        ))}
                      </Select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}

function ProcessEditor({
  panel,
  onChange,
}: {
  panel: Task1ProcessPanel;
  onChange: (panel: Task1ProcessPanel) => void;
}) {
  const update = (index: number, patch: Partial<Task1ProcessPanel["steps"][number]>) =>
    onChange({ ...panel, steps: panel.steps.map((step, i) => (i === index ? { ...step, ...patch } : step)) });
  return (
    <div className={styles.fields}>
      <TitleField value={panel.title} onChange={(title) => onChange({ ...panel, title })} />
      {panel.steps.map((step, index) => (
        <fieldset className={styles.subPanel} key={index}>
          <legend className={styles.legend}>Bước {index + 1}</legend>
          <div className={styles.fieldRow}>
            <Field label="Mã bước">
              <Input value={step.id} onChange={(event) => update(index, { id: event.target.value })} />
            </Field>
            <Field label="Nội dung">
              <Input value={step.label} onChange={(event) => update(index, { label: event.target.value })} />
            </Field>
          </div>
          <Field label="Bước tiếp theo" hint="Mã bước, cách nhau bằng dấu phẩy">
            <Input
              value={step.next_steps.join(", ")}
              onChange={(event) => update(index, { next_steps: splitList(event.target.value, ",") })}
            />
          </Field>
          <Field label="Chi tiết" hint="Cách nhau bằng dấu chấm phẩy">
            <Input
              value={step.details.join("; ")}
              onChange={(event) => update(index, { details: splitList(event.target.value, ";") })}
            />
          </Field>
        </fieldset>
      ))}
    </div>
  );
}

function MapEditor({ panel, onChange }: { panel: Task1MapPanel; onChange: (panel: Task1MapPanel) => void }) {
  const updateSnapshot = (
    index: number,
    patch: (snapshot: Task1MapPanel["snapshots"][number]) => Task1MapPanel["snapshots"][number],
  ) =>
    onChange({ ...panel, snapshots: panel.snapshots.map((snapshot, i) => (i === index ? patch(snapshot) : snapshot)) });
  return (
    <div className={styles.fields}>
      <div className={styles.fieldRow}>
        <TitleField value={panel.title} onChange={(title) => onChange({ ...panel, title })} />
        <Field label="Hướng bản đồ">
          <Input
            value={panel.orientation ?? ""}
            onChange={(event) => onChange({ ...panel, orientation: event.target.value || null })}
          />
        </Field>
      </div>
      {panel.snapshots.map((snapshot, snapshotIndex) => (
        <fieldset className={styles.subPanel} key={snapshotIndex}>
          <legend className={styles.legend}>Mốc {snapshotIndex + 1}</legend>
          <Field label="Mốc thời gian">
            <Input
              value={snapshot.time_label}
              onChange={(event) => updateSnapshot(snapshotIndex, (s) => ({ ...s, time_label: event.target.value }))}
            />
          </Field>
          {snapshot.features.map((feature, featureIndex) => (
            <div className={styles.fieldRow} key={featureIndex}>
              <Field label={`Đặc trưng ${featureIndex + 1}`}>
                <Input
                  value={feature.name}
                  onChange={(event) =>
                    updateSnapshot(snapshotIndex, (s) => ({
                      ...s,
                      features: s.features.map((f, j) => (j === featureIndex ? { ...f, name: event.target.value } : f)),
                    }))
                  }
                />
              </Field>
              <Field label={`Vị trí đặc trưng ${featureIndex + 1}`}>
                <Input
                  value={feature.position}
                  onChange={(event) =>
                    updateSnapshot(snapshotIndex, (s) => ({
                      ...s,
                      features: s.features.map((f, j) =>
                        j === featureIndex ? { ...f, position: event.target.value } : f,
                      ),
                    }))
                  }
                />
              </Field>
            </div>
          ))}
        </fieldset>
      ))}
    </div>
  );
}

function splitList(value: string, separator: string) {
  return value
    .split(separator)
    .map((item) => item.trim())
    .filter(Boolean);
}
