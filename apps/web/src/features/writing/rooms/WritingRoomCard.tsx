import { Clock3 } from "lucide-react";
import { Button, Chip, GlassSurface, SourceAttribution, StatusBadge } from "../../../design-system";
import type { WritingRoom } from "../writingRooms";
import { roomFormat } from "./roomFacts";
import styles from "./WritingRooms.module.css";

export interface WritingRoomCardProps {
  room: WritingRoom;
  /** Khách thấy badge "Dùng thử" trên đề có sẵn (docs/ux/sitemap.md). */
  guest: boolean;
  /** Bật view-transition-name chỉ cho duy nhất thẻ đang được chọn mở phòng (P2 #9). */
  transitionActive?: boolean;
  onStart: (room: WritingRoom) => void;
}

export function WritingRoomCard({ room, guest, transitionActive = false, onStart }: WritingRoomCardProps) {
  const { minutes, minWords } = roomFormat(room);
  const titleId = `writing-room-${room.id}`;
  const isTask1 = room.taskType === "Task 1";
  const hasThumbnail = isTask1 && Boolean(room.imageSrc);

  return (
    <GlassSurface
      as="article"
      tier="card"
      padding="none"
      radius="lg"
      className={styles.card}
      aria-labelledby={titleId}
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest("button, a")) return;
        onStart(room);
      }}
    >
      {hasThumbnail ? (
        <div className={styles.thumbnail}>
          <img
            src={room.imageSrc}
            alt={room.imageAlt || room.title}
            loading="lazy"
            className={transitionActive ? styles.transitionChart : undefined}
          />
        </div>
      ) : null}

      <div className={styles.cardBody}>
        <div className={styles.cardMeta}>
          <Chip tone={isTask1 ? "info" : "success"}>{room.taskType}</Chip>
          {guest ? <StatusBadge tone="ai">Dùng thử</StatusBadge> : null}
          <span className={styles.source}>{room.source}</span>
        </div>
        <h2 id={titleId} className={`${styles.cardTitle} ${transitionActive ? styles.transitionTitle : ""}`}>
          {room.title}
        </h2>
        <p className={styles.topic}>{room.topic}</p>
        <p className={styles.prompt} lang="en">
          {room.promptText}
        </p>
        {isTask1 && room.attribution ? (
          <div className={styles.attribution}>
            <SourceAttribution
              source={room.attribution.creator}
              license={room.attribution.licenseName}
              href={room.attribution.sourceUrl}
            />
            {room.attribution.disclaimer ? <p>{room.attribution.disclaimer}</p> : null}
          </div>
        ) : null}
        <p className={styles.duration}>
          <Clock3 size={15} aria-hidden="true" />
          {minutes} phút · Tối thiểu {minWords} từ
        </p>
        <Button
          size="lg"
          className={styles.start}
          aria-haspopup="dialog"
          aria-describedby={titleId}
          onClick={() => onStart(room)}
        >
          Luyện tập
        </Button>
      </div>
    </GlassSurface>
  );
}
