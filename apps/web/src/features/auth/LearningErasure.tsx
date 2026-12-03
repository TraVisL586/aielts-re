import { useEffect, useState, type FormEvent } from "react";
import { Button, ConfirmDialog, Field, GlassSurface, Input } from "../../design-system";
import { ApiError } from "../../services/http";
import { reportingMessage, requestUc10 } from "../../services/reportingService";
import { deleteRoomRecordingsByOwner } from "../../services/speakingRoomStorage";
import {
  clearClientLearningStorage,
  clearPendingDeviceErasure,
  hasPendingDeviceErasure,
} from "./clearClientLearningStorage";
import { useAccountSession } from "./session";
import styles from "./AccountPages.module.css";

type Receipt = { status: "none" | "pending" | "completed"; receipt?: string };

export function LearningErasure() {
  const { session, update } = useAccountSession();
  const currentActorId = session.identity?.actorId ?? null;
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  const [unavailable, setUnavailable] = useState(false);
  const [password, setPassword] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingDeviceActorId, setPendingDeviceActorId] = useState<string | null>(() =>
    currentActorId && hasPendingDeviceErasure(currentActorId) ? currentActorId : null,
  );
  const [logoutAfterDeviceErasure, setLogoutAfterDeviceErasure] = useState(false);
  const [deviceNotice, setDeviceNotice] = useState("");
  const [deviceBusy, setDeviceBusy] = useState(false);

  useEffect(() => {
    if (currentActorId && hasPendingDeviceErasure(currentActorId)) {
      setPendingDeviceActorId(currentActorId);
      setError(
        (previous) =>
          previous ||
          "Lần xóa trước chưa xóa xong bản thu lưu tạm trên trình duyệt. Hãy thử xóa lại bản thu trên thiết bị.",
      );
    }
  }, [currentActorId]);

  useEffect(() => {
    const controller = new AbortController();
    requestUc10<Receipt>("/auth/learning-erasure", { signal: controller.signal }).then(
      (value) => {
        if (!controller.signal.aborted) setReceipt(value);
      },
      (problem) => {
        if (controller.signal.aborted) return;
        if (problem instanceof ApiError && problem.status === 404) setUnavailable(true);
        else setError(reportingMessage(problem));
      },
    );
    return () => controller.abort();
  }, [version]);

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPassword(String(new FormData(event.currentTarget).get("password") ?? ""));
    event.currentTarget.reset();
  }

  async function erase() {
    if (!password || busy) return;
    setBusy(true);
    setError("");
    try {
      const actorId = session.identity?.actorId;
      await requestUc10<Receipt>("/auth/learning-erasure", {
        method: "POST",
        body: { current_password: password },
      });
      setDeviceNotice("");
      const cleanup = await clearClientLearningStorage({ actorId, eraseRoomRecordings: true });
      if (!cleanup.recordingsCleared && actorId) {
        setPendingDeviceActorId(actorId);
        setLogoutAfterDeviceErasure(true);
        setError(
          "Dữ liệu trên máy chủ đã xóa, nhưng chưa xóa được bản thu lưu tạm trên trình duyệt. Hãy thử xóa lại trên thiết bị trước khi đăng xuất.",
        );
        return;
      }
      setPendingDeviceActorId(null);
      setLogoutAfterDeviceErasure(false);
      update(null);
    } catch (problem) {
      setError(reportingMessage(problem));
    } finally {
      setBusy(false);
      setPassword(null);
    }
  }

  async function retryDeviceErasure() {
    if (!pendingDeviceActorId || deviceBusy) return;
    setDeviceBusy(true);
    setError("");
    setDeviceNotice("");
    try {
      await deleteRoomRecordingsByOwner(pendingDeviceActorId);
      clearPendingDeviceErasure(pendingDeviceActorId);
      setPendingDeviceActorId(null);
      if (logoutAfterDeviceErasure) {
        setLogoutAfterDeviceErasure(false);
        update(null);
      } else {
        setDeviceNotice("Đã xóa bản thu lưu tạm trên thiết bị.");
      }
    } catch {
      setError(
        "Vẫn chưa thể xóa bản thu trong bộ nhớ trình duyệt. Hãy đóng các tab khác hoặc kiểm tra quyền lưu trữ rồi thử lại.",
      );
    } finally {
      setDeviceBusy(false);
    }
  }

  return (
    <GlassSurface as="section" tier="solid" padding="lg" radius="lg">
      <h2>Dữ liệu học tập</h2>
      <p>
        Bài làm và tiến độ được lưu tối đa 365 ngày theo chính sách lưu giữ dữ liệu. Bạn có thể yêu cầu xóa và đăng nhập
        lại để xem biên nhận.
      </p>
      {error && <p role="alert">{error}</p>}
      {deviceNotice && <p role="status">{deviceNotice}</p>}
      {pendingDeviceActorId ? (
        <div className={styles.form}>
          <Button type="button" onClick={retryDeviceErasure} disabled={deviceBusy}>
            {deviceBusy ? "Đang xóa bản thu trên thiết bị…" : "Thử xóa lại bản thu trên thiết bị"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => update(null)} disabled={deviceBusy}>
            Vẫn đăng xuất
          </Button>
        </div>
      ) : unavailable ? (
        <p>Chức năng xóa lịch sử chưa khả dụng trên môi trường này.</p>
      ) : receipt?.status === "pending" || !receipt ? (
        <Button
          onClick={() => {
            setError("");
            setVersion((value) => value + 1);
          }}
        >
          Tải trạng thái xóa
        </Button>
      ) : (
        <form onSubmit={review} className={styles.form}>
          <Field label="Mật khẩu để xác nhận xóa" required>
            <Input name="password" type="password" autoComplete="current-password" maxLength={256} />
          </Field>
          <Button type="submit" variant="danger">
            Xóa lịch sử học tập
          </Button>
        </form>
      )}
      {receipt?.receipt && (
        <p role="status">
          Yêu cầu {receipt.status === "pending" ? "đang xử lý" : "đã hoàn tất"} · Mã {receipt.receipt}
        </p>
      )}
      <ConfirmDialog
        open={password !== null}
        busy={busy}
        onCancel={() => {
          if (!busy) setPassword(null);
        }}
        onConfirm={erase}
        title="Xóa lịch sử học tập?"
        consequence="Bài nộp, điểm và tiến độ gắn với tài khoản sẽ bị xóa. Bạn sẽ đăng xuất và có thể đăng nhập lại để xem biên nhận. Thao tác này không thể hoàn tác."
        confirmLabel="Gửi yêu cầu xóa"
        requireText="XÓA"
      />
    </GlassSurface>
  );
}
