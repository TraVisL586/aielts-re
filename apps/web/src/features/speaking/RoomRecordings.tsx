import { useEffect, useState } from "react";
import { ChevronDown, Folder } from "lucide-react";
import { Button, ConfirmDialog, StatusBadge, formatBand } from "../../design-system";
import {
  deleteRoomRecordingById,
  deleteRoomRecordingsByOwner,
  getRoomRecordingByRunId,
  listRoomRecordingsByOwner,
  pruneUngradedRoomRecordingsByOwner,
  saveRoomRecording,
  type RoomRecording,
} from "../../services/speakingRoomStorage";
import { audioTime } from "./AudioPlayer";
import styles from "./Media.module.css";

export { deleteRoomRecordingsByOwner, getRoomRecordingByRunId, saveRoomRecording, type RoomRecording };

export function RoomRecordings({
  owner,
  revision,
  onOpenResult,
  openingRunId,
}: {
  owner: string;
  revision: number;
  onOpenResult?: (runId: string, audio: Blob) => void;
  openingRunId?: string | null;
}) {
  const [items, setItems] = useState<RoomRecording[]>([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState<RoomRecording | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setError("");
    listRoomRecordingsByOwner(owner).then(
      (saved) => {
        if (!active) return;
        const graded = saved.filter((item) => Boolean(item.runId));
        setItems(graded.reverse());
        if (graded.length < saved.length) {
          void pruneUngradedRoomRecordingsByOwner(owner).catch(() => {});
        }
      },
      () => {
        if (active) setError("Chưa đọc được lịch sử phiên luyện nói trên trình duyệt này.");
      },
    );
    return () => {
      active = false;
    };
  }, [open, owner, revision]);

  function download(recording: RoomRecording) {
    const url = URL.createObjectURL(recording.audio);
    const link = document.createElement("a");
    link.href = url;
    link.download = `aielts-luyen-noi-${recording.runId ?? recording.id}.wav`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function remove() {
    const id = removing?.id;
    if (id === undefined) return;
    setBusy(true);
    setError("");
    try {
      await deleteRoomRecordingById(id);
      setItems((saved) => saved.filter((item) => item.id !== id));
    } catch {
      setError("Chưa xóa được bản ghi.");
    } finally {
      setRemoving(null);
      setBusy(false);
    }
  }

  return (
    <>
      <details className={styles.providerCompact} onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary className={styles.providerCompactSummary}>
          <Folder size={15} aria-hidden="true" />
          <span>Lịch sử phiên luyện nói</span>
          <ChevronDown size={15} aria-hidden="true" className={styles.providerChevron} />
        </summary>
        <div className={styles.providerCompactPanel}>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          {items.length ? (
            <ul className={styles.roomRecordings}>
              {items.map((item) => {
                const seconds = item.durationSeconds ?? Math.max(0, (item.audio.size - 44) / 32000);
                return (
                  <li key={item.id}>
                    <div className={styles.roomTitleRow}>
                      <strong>{item.topicTitle || "Phòng luyện nói"}</strong>
                      {item.part && <StatusBadge tone="neutral">Part {item.part}</StatusBadge>}
                      {item.overall !== undefined && (
                        <StatusBadge tone="info">AI ước lượng {formatBand(item.overall)}</StatusBadge>
                      )}
                    </div>
                    <p className={styles.muted}>
                      {new Date(item.createdAt).toLocaleString("vi-VN")} · {audioTime(seconds)}
                      {item.turnsCount ? ` · ${item.turnsCount} lượt nói` : ""}
                      {item.avgResponseSeconds !== undefined
                        ? ` · Phản xạ TB ${item.avgResponseSeconds.toFixed(1)}s`
                        : ""}
                    </p>
                    <div className={styles.roomRecordingActions}>
                      {item.runId && onOpenResult && (
                        <Button
                          variant="secondary"
                          disabled={openingRunId !== null && openingRunId !== undefined}
                          aria-busy={openingRunId === item.runId || undefined}
                          onClick={() => onOpenResult(item.runId!, item.audio)}
                        >
                          {openingRunId === item.runId ? "Đang mở…" : "Xem phân tích & điểm IELTS"}
                        </Button>
                      )}
                      <Button variant="secondary" onClick={() => download(item)}>
                        Tải bản ghi
                      </Button>
                      <Button variant="ghost" onClick={() => setRemoving(item)}>
                        Xóa
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            !error && (
              <p className={styles.muted}>
                Chưa có phiên luyện nói nào đã chấm điểm và lưu bản ghi trên trình duyệt này.
              </p>
            )
          )}
        </div>
      </details>
      <ConfirmDialog
        open={removing !== null}
        title="Xóa bản ghi phiên luyện nói?"
        consequence="Bản ghi âm này sẽ bị xóa khỏi trình duyệt."
        confirmLabel="Xóa bản ghi"
        busy={busy}
        onCancel={() => {
          if (!busy) setRemoving(null);
        }}
        onConfirm={() => void remove()}
      />
    </>
  );
}
