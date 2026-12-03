import { useState } from "react";
import { Button, ClayButton, Dialog } from "../../../design-system";
import type { WritingRoom } from "../writingRooms";
import { roomFormat } from "./roomFacts";
import styles from "./WritingRooms.module.css";

export interface StartRoomDialogProps {
  room: WritingRoom | null;
  onCancel: () => void;
  onConfirm: (room: WritingRoom) => void;
}

/** Xác nhận trước khi vào phòng: đồng hồ chạy ngay khi vào nên người học phải chủ động bật ô sẵn sàng. */
export function StartRoomDialog({ room, onCancel, onConfirm }: StartRoomDialogProps) {
  const [ready, setReady] = useState(false);
  const close = () => {
    setReady(false);
    onCancel();
  };
  const format = room ? roomFormat(room) : null;

  return (
    <Dialog
      open={room !== null}
      onClose={close}
      title="Xác nhận thí sinh"
      description="Đồng hồ sẽ bắt đầu ngay khi bạn vào phòng."
      actions={
        <>
          <Button variant="ghost" onClick={close}>
            Hủy
          </Button>
          <ClayButton disabled={!ready} onClick={() => room && onConfirm(room)}>
            Xác nhận và vào phòng
          </ClayButton>
        </>
      }
    >
      {room && format ? (
        <>
          <dl className={styles.details}>
            <div>
              <dt>Phòng luyện</dt>
              <dd>{room.title}</dd>
            </div>
            <div>
              <dt>Hình thức</dt>
              <dd>
                {room.taskType} · {format.minutes} phút · Tối thiểu {format.minWords} từ
              </dd>
            </div>
          </dl>
          <label className={styles.ready}>
            <input type="checkbox" checked={ready} onChange={(event) => setReady(event.target.checked)} />
            <span>Tôi sẵn sàng bắt đầu làm bài.</span>
          </label>
        </>
      ) : null}
    </Dialog>
  );
}
