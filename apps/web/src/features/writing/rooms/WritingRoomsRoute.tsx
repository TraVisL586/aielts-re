import { FilePlus2, History } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Button,
  ChoiceChip,
  EstimateNotice,
  GlassSurface,
  PageHeader,
  SourceAttribution,
  useInitialStagger,
  useMotion,
} from "../../../design-system";
import { loginHref, useSession } from "../../auth";
import { WritingAce } from "../WritingAce";
import { writingRooms, type WritingRoom } from "../writingRooms";
import {
  CUSTOM_ROOM_HREF,
  WRITING_HISTORY_HREF,
  filterRooms,
  parseTaskFilter,
  roomHref,
  TASK_FILTERS,
  type TaskFilter,
} from "./roomFacts";
import { StartRoomDialog } from "./StartRoomDialog";
import { WritingRoomCard } from "./WritingRoomCard";
import styles from "./WritingRooms.module.css";

/** Route /writing (workspace): thư viện đề có sẵn, lọc theo dạng đề, xác nhận trước khi vào phòng. */
export function WritingRoomsRoute() {
  const session = useSession();
  const guest = session.status !== "learner" && session.status !== "teacher";
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const filter = parseTaskFilter(params.get("task"));
  const [selected, setSelected] = useState<WritingRoom | null>(null);
  const [transitionRoomId, setTransitionRoomId] = useState<string | null>(null);
  const navFrameRef = useRef<number | null>(null);
  const { reduced } = useMotion();
  const rooms = filterRooms(writingRooms, filter);
  const staggerRooms = useInitialStagger(filter, rooms.length > 0);

  useEffect(
    () => () => {
      if (navFrameRef.current !== null) window.cancelAnimationFrame(navFrameRef.current);
    },
    [],
  );
  const attributions = Array.from(
    new Map(
      rooms
        .flatMap((room) => (room.attribution?.sourceUrl ? [room.attribution] : []))
        .map((item) => [`${item.creator}|${item.licenseName}|${item.sourceUrl}`, item]),
    ).values(),
  );

  const setFilter = (next: TaskFilter) => {
    const nextParams = new URLSearchParams(params);
    if (next === "all") nextParams.delete("task");
    else nextParams.set("task", next);
    setParams(nextParams, { replace: true });
  };

  return (
    <div className={styles.page}>
      <div className={styles.hero}>
        <PageHeader
          title="Phòng luyện Writing"
          description="Chọn đề Task 1 hoặc Task 2 để luyện viết và xem nhận xét theo từng tiêu chí."
          actions={
            guest ? (
              <Button to={loginHref(CUSTOM_ROOM_HREF)} iconStart={<FilePlus2 size={18} aria-hidden="true" />}>
                Đăng nhập để thêm đề của bạn
              </Button>
            ) : (
              <>
                {session.status === "learner" ? (
                  <Button to={WRITING_HISTORY_HREF} iconStart={<History size={18} aria-hidden="true" />}>
                    Lịch sử chấm
                  </Button>
                ) : null}
                <Button to={CUSTOM_ROOM_HREF} iconStart={<FilePlus2 size={18} aria-hidden="true" />}>
                  Thêm đề Writing của bạn
                </Button>
              </>
            )
          }
        />
        {/* Không chữ cạnh ACE: chỉ chào ở góc dải tiêu đề; ẩn trên màn hẹp để khỏi chen nút hành động. */}
        <WritingAce phase="greeting" size={112} className={styles.heroAce} />
      </div>
      <GlassSurface tier="panel" padding="md" radius="lg" className={styles.toolbar}>
        <div className={styles.filters} role="group" aria-label="Lọc theo dạng đề">
          {TASK_FILTERS.map(({ value, label }) => (
            <ChoiceChip key={value} pressed={filter === value} onClick={() => setFilter(value)}>
              {label}
            </ChoiceChip>
          ))}
          <p className={styles.count} role="status">
            {rooms.length} đề
          </p>
        </div>
        <EstimateNotice variant="compact" className={styles.notice} />
      </GlassSurface>

      {attributions.length > 0 ? (
        <GlassSurface
          as="aside"
          tier="panel"
          padding="sm"
          radius="md"
          className={styles.attributions}
          aria-label="Nguồn và giấy phép đề mở"
        >
          {attributions.map((item) => (
            <div key={`${item.creator}|${item.licenseName}|${item.sourceUrl}`} className={styles.attributionItem}>
              <SourceAttribution source={item.creator} license={item.licenseName} href={item.sourceUrl} />
              <p>{item.disclaimer}</p>
              {item.modified ? <p>Tài liệu đã được điều chỉnh.</p> : null}
            </div>
          ))}
        </GlassSurface>
      ) : null}

      <div className={`${styles.grid} ${staggerRooms ? "ds-stagger" : ""}`}>
        {rooms.map((room) => (
          <WritingRoomCard
            key={room.id}
            room={room}
            guest={guest}
            transitionActive={!reduced && (transitionRoomId === room.id || selected?.id === room.id)}
            onStart={setSelected}
          />
        ))}
      </div>

      <StartRoomDialog
        room={selected}
        onCancel={() => setSelected(null)}
        onConfirm={(room) => {
          setTransitionRoomId(room.id);
          setSelected(null);
          if (!reduced && typeof document !== "undefined" && "startViewTransition" in document) {
            navFrameRef.current = window.requestAnimationFrame(() => {
              navFrameRef.current = null;
              navigate(roomHref(room));
            });
          } else {
            navigate(roomHref(room));
          }
        }}
      />
    </div>
  );
}
