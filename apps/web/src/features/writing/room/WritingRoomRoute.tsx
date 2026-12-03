import { useParams, useSearchParams } from "react-router-dom";
import { Button, GlassSurface } from "../../../design-system";
import { writingRooms } from "../writingRooms";
import { WritingRoom } from "./WritingRoom";
import styles from "./WritingRoom.module.css";

/** Route /writing/:roomId (focus). Đề không có trong thư viện → báo rõ và đưa về danh sách. */
export function WritingRoomRoute() {
  const { roomId } = useParams();
  const [searchParams] = useSearchParams();
  const studyActivityId = searchParams.get("study_activity")?.trim() || undefined;
  const room = writingRooms.find((candidate) => candidate.id === roomId);

  if (!room) {
    return (
      <GlassSurface as="section" tier="panel" padding="lg" radius="xl" className={styles.notFound} role="alert">
        <h1 className={styles.title}>Không tìm thấy phòng Writing</h1>
        <p>Phòng này không tồn tại hoặc đã được gỡ khỏi danh sách. Chọn một đề khác để bắt đầu.</p>
        <Button to="/writing">Về danh sách đề</Button>
      </GlassSurface>
    );
  }

  return (
    <WritingRoom
      key={studyActivityId ? `${room.id}:${studyActivityId}` : room.id}
      room={room}
      studyActivityId={studyActivityId}
    />
  );
}
