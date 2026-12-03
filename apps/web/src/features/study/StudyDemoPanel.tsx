import { ArrowRight, FlaskConical, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button, ConfirmDialog, DemoDataNotice, Dialog, Field, Select, StatusBadge } from "../../design-system";
import { http } from "../../services/http";
import { isDemoDataEnabled } from "../../services/studyService";
import styles from "./StudyDemoPanel.module.css";
import { clearReturnContext } from "./studyPresentation";

interface DemoScenario {
  id: string;
  label: string;
  group: string;
  description: string;
  try_this: string;
}

interface DemoCatalog {
  selected: string;
  scenarios: DemoScenario[];
  notice: string;
  anchor?: string;
  today?: string;
  stale?: boolean;
}

const DEMO_BASE = "/api/v1/demo/study";

/**
 * Bảng chuyển kịch bản dữ liệu mẫu UC05.
 * Chỉ hiển thị và gọi endpoint demo khi `VITE_DEMO_DATA=true`.
 */
export function StudyDemoPanel() {
  const enabled = isDemoDataEnabled();
  const [open, setOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [data, setData] = useState<DemoCatalog | null>(null);
  const [chosen, setChosen] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!enabled) return;
    try {
      const result = await http.get<DemoCatalog>(`${DEMO_BASE}/scenarios`);
      setData(result);
      setChosen(result.selected);
      setError("");
    } catch (err) {
      setError((err as Error).message || "Chưa kết nối được bộ dữ liệu mẫu.");
    }
  }, [enabled]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!enabled) return null;

  const scenario = data?.scenarios.find((s) => s.id === chosen);
  const current = data?.scenarios.find((s) => s.id === data.selected);

  async function activate(reset = false) {
    if (!data || busy) return;
    setBusy(true);
    setError("");
    try {
      const targetId = reset ? data.selected : chosen;
      await http.post(`${DEMO_BASE}/scenarios/${encodeURIComponent(targetId)}/${reset ? "reset" : "activate"}`, {});
      clearReturnContext();
      setResetConfirmOpen(false);
      window.location.assign("/study");
    } catch (err) {
      setError((err as Error).message || "Chưa đổi được kịch bản.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.dock}>
      <DemoDataNotice scope="Lộ trình học" />

      <div className={styles.launcherRow}>
        <Button
          variant="secondary"
          size="sm"
          iconStart={<FlaskConical size={16} aria-hidden="true" />}
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={open}
        >
          <span>Dữ liệu mẫu · {current?.label || "Lộ trình học"}</span>
          {error ? <span className={styles.statusDot} aria-label="Chưa kết nối" /> : null}
        </Button>
      </div>

      <Dialog
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title="Bộ dữ liệu mẫu cho lộ trình học"
        description="Kho thử nghiệm riêng cho luồng Lộ trình học; chỉ bật khi VITE_DEMO_DATA=true."
        actions={
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
            Đóng bộ dữ liệu mẫu
          </Button>
        }
      >
        <div className={styles.panelBody}>
          {error ? (
            <div className={styles.errorBox} role="alert">
              <span>{error}</span>
              <Button variant="secondary" size="sm" onClick={() => void load()}>
                Thử kết nối lại
              </Button>
            </div>
          ) : null}

          {!data && !error ? <p role="status">Đang tải các kịch bản…</p> : null}

          {data ? (
            <>
              <div>
                <StatusBadge tone="info">{data.scenarios.length} kịch bản</StatusBadge>
              </div>
              <p>
                Đang dùng: <strong>{current?.label}</strong>. Chọn khôi phục nếu muốn đưa kịch bản đang dùng về trạng
                thái ban đầu.
              </p>

              <div className={styles.controls}>
                <Field label="Kịch bản kiểm thử">
                  <Select value={chosen} disabled={busy} onChange={(event) => setChosen(event.target.value)}>
                    {[...new Set(data.scenarios.map((item) => item.group))].map((group) => (
                      <optgroup key={group} label={group}>
                        {data.scenarios
                          .filter((item) => item.group === group)
                          .map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.label}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  </Select>
                </Field>

                <div className={styles.actions}>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy || !chosen}
                    iconEnd={<ArrowRight size={15} />}
                    onClick={() => void activate(false)}
                  >
                    Dùng kịch bản
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    iconStart={<RotateCcw size={15} />}
                    onClick={() => setResetConfirmOpen(true)}
                  >
                    Khôi phục kịch bản đang dùng
                  </Button>
                </div>
              </div>

              {scenario ? (
                <div className={styles.instructions}>
                  <strong>{scenario.description}</strong>
                  <p>Nên thử: {scenario.try_this}</p>
                </div>
              ) : null}

              {data.stale ? (
                <p className={styles.staleBox} role="status">
                  Kịch bản được tạo ngày {data.anchor}, hôm nay {data.today}. Lịch cũ có thể quá hạn.
                </p>
              ) : null}
            </>
          ) : null}
        </div>
      </Dialog>

      <ConfirmDialog
        open={resetConfirmOpen}
        tone="neutral"
        title="Khôi phục kịch bản đang dùng?"
        consequence="Các thay đổi thử nghiệm trong kịch bản này sẽ được thay bằng dữ liệu mẫu ban đầu."
        cancelLabel="Hủy"
        confirmLabel="Khôi phục"
        busy={busy}
        onCancel={() => setResetConfirmOpen(false)}
        onConfirm={() => void activate(true)}
      />
    </div>
  );
}
