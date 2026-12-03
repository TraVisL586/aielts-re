import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button, Field, GlassSurface, Select } from "../../design-system";
import { ApiError } from "../../services/http";
import { speakingApi } from "../../services/speakingService";
import styles from "./Speaking.module.css";

export function ReportingHandoff({ runId }: { runId: string }) {
  const [classes, setClasses] = useState<string[] | null>(null);
  const [classRequired, setClassRequired] = useState(true);
  const [classId, setClassId] = useState("");
  const [canReview, setCanReview] = useState(false);
  const [review, setReview] = useState(false);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const request = new AbortController();
    speakingApi.reportClasses(request.signal).then(
      (data) => {
        if (request.signal.aborted) return;
        setClasses(data.classes);
        setClassId(data.classes[0] ?? "");
        setCanReview(data.review_available);
        setClassRequired(data.class_required ?? !data.review_available);
      },
      () => {
        if (!request.signal.aborted) setError("Chưa tải được danh sách lớp.");
      },
    );
    return () => request.abort();
  }, [runId]);

  async function publish() {
    const needsClass = (classes !== null && classes.length > 0) || classRequired;
    if (busy || (needsClass && !classId)) return;
    setBusy(true);
    setError("");
    try {
      await speakingApi.publishReport(runId, classId || null, review);
      setSaved(true);
    } catch (cause) {
      setError(
        cause instanceof ApiError && cause.code === "UC03_REPORTING_NOT_CONFIGURED"
          ? "Máy chủ chưa bật tính năng lưu kết quả Speaking vào báo cáo tiến độ."
          : "Chưa lưu được vào báo cáo. Hãy thử lại.",
      );
    } finally {
      setBusy(false);
    }
  }

  const canPublish = Boolean(classes && (classes.length > 0 || !classRequired));

  return (
    <GlassSurface as="section" tier="solid" className={styles.stack}>
      <h3>Lưu vào báo cáo học tập</h3>
      {saved ? (
        <p role="status">
          {review ? "Đã gửi giáo viên duyệt." : "Đã lưu vào báo cáo."} <Link to="/reports">Xem tiến độ</Link>
        </p>
      ) : canPublish ? (
        <>
          {classes && classes.length > 0 && (
            <Field label="Lớp học">
              <Select value={classId} disabled={busy} onChange={(event) => setClassId(event.target.value)}>
                {classes.map((id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {canReview && (
            <label className={styles.retentionChoice}>
              <input
                type="checkbox"
                checked={review}
                disabled={busy}
                onChange={(event) => setReview(event.target.checked)}
              />
              <span>Yêu cầu giáo viên duyệt</span>
            </label>
          )}
          <div className={styles.actions}>
            <Button disabled={busy || Boolean(classes?.length && !classId)} onClick={() => void publish()}>
              {busy ? "Đang lưu…" : "Lưu vào báo cáo tiến độ"}
            </Button>
          </div>
        </>
      ) : (
        !error && <p>{classes ? "Bạn chưa được xếp lớp." : "Đang tải danh sách lớp…"}</p>
      )}
      {error && <p role="alert">{error}</p>}
    </GlassSurface>
  );
}
