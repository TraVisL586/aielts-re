import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  GitBranch,
  Layers3,
  List,
  LocateFixed,
  PencilLine,
  RefreshCw,
  Route,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { Button, Field, IconButton, Select, StatusBadge, useMotion } from "../../design-system";
import type { Activity, Plan } from "../../services/studyService";
import {
  activityState,
  activityStateLabel,
  activitySubject,
  formatShortDate,
  formatWeekdayDate,
} from "./studyPresentation";
import styles from "./StudyRoadmap.module.css";

const stages: Record<string, { label: string; Icon: typeof BookOpen }> = {
  review: { label: "Hiểu lỗi", Icon: BookOpen },
  practice: { label: "Luyện tập", Icon: PencilLine },
  transfer: { label: "Vận dụng", Icon: Route },
  check: { label: "Tự kiểm", Icon: ClipboardCheck },
  vocabulary: { label: "Ôn SRS", Icon: Layers3 },
};

export interface StudyPlanPreviewProps {
  plan: Plan;
  today: string;
  renderDetails: (a: Activity) => ReactNode;
}

/** Xem trước từng tuần của một đề xuất kế hoạch chưa áp dụng. */
export function StudyPlanPreview({ plan, today, renderDetails }: StudyPlanPreviewProps) {
  const weeks = [...new Set(plan.activities.map((a) => a.week))];
  const [week, setWeek] = useState(weeks[0] || "");
  const selected = weeks.includes(week) ? week : weeks[0];
  const activities = plan.activities.filter((a) => a.week === selected);
  return (
    <div className={styles.previewWrap}>
      <div className={styles.previewControls}>
        <div className={styles.previewWeekField}>
          <Field label="Tuần trong đề xuất">
            <Select aria-label="Tuần trong đề xuất" value={selected || ""} onChange={(e) => setWeek(e.target.value)}>
              {weeks.map((w, i) => (
                <option key={w} value={w}>
                  Tuần {i + 1} · {formatWeekdayDate(w)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <p className={styles.previewMeta}>
          {activities.length} buổi · {activities.reduce((sum, a) => sum + a.minutes, 0)} phút mới. Chọn từng node để xem
          hướng dẫn và sản phẩm.
        </p>
      </div>
      <StudyRoadmap activities={activities} today={today} preview renderDetails={renderDetails} />
    </div>
  );
}

export interface StudyRoadmapProps {
  activities: Activity[];
  ledger?: Activity[];
  today: string;
  preview?: boolean;
  closeDetailsKey?: string;
  renderDetails: (activity: Activity) => ReactNode;
  showNextButton?: boolean;
  view?: "roadmap" | "list";
  onViewChange?: (next: "roadmap" | "list") => void;
  openRequest?: { id: string; seq: number; trigger?: HTMLElement | null } | null;
  onOpenRequestHandled?: () => void;
  motionEnabled?: boolean;
  onToggleMotion?: () => void;
  headerLeft?: ReactNode;
}

/** Lộ trình các buổi học dạng bản đồ cuộn (kéo chuột/chạm) hoặc danh sách gọn, mở chi tiết qua dialog. */
export function StudyRoadmap({
  activities,
  ledger = [],
  today,
  preview = false,
  closeDetailsKey,
  renderDetails,
  showNextButton = true,
  view: controlledView,
  onViewChange,
  openRequest,
  onOpenRequestHandled,
  motionEnabled,
  onToggleMotion,
  headerLeft,
}: StudyRoadmapProps) {
  const id = useId();
  const { reduced } = useMotion();
  const [opened, setOpened] = useState<string | null>(null);
  const [internalView, setInternalView] = useState<"roadmap" | "list">("roadmap");
  const view = controlledView ?? internalView;
  const setView = (next: "roadmap" | "list") => {
    setInternalView(next);
    onViewChange?.(next);
  };

  const dialog = useRef<HTMLDialogElement>(null);
  const launchButton = useRef<HTMLElement | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [frameHeight, setFrameHeight] = useState(300);
  const [dragging, setDragging] = useState(false);
  const suppressClick = useRef(false);
  const gesture = useRef<{
    id: number;
    x: number;
    y: number;
    left: number;
    top: number;
    moved: boolean;
  } | null>(null);
  const [internalAnimate, setInternalAnimate] = useState(() => !reduced);
  const animate = motionEnabled ?? internalAnimate;
  const toggleAnimate = onToggleMotion ?? (() => setInternalAnimate((value) => !value));

  const horizontal = width >= 760;
  const ordered = useMemo(() => [...activities].sort((a, b) => a.date.localeCompare(b.date)), [activities]);
  const progress = useCallback((a: Activity) => ledger.find((x) => x.id === a.id)?.status || a.status, [ledger]);
  const next =
    ordered.find((a) => progress(a) === "in_progress") ||
    ordered.find((a) => progress(a) === "planned" && a.date >= today);
  const selected = ordered.find((a) => a.id === opened);
  const completed = ordered.filter((a) => progress(a) === "completed").length;

  const [justUnlockedId, setJustUnlockedId] = useState<string | null>(null);
  const prevProgressRef = useRef<{ completed: number; nextId?: string } | null>(null);

  useEffect(() => {
    const previous = prevProgressRef.current;
    prevProgressRef.current = { completed, nextId: next?.id };
    if (!previous || preview || !animate || reduced) return;
    if (completed > previous.completed && next?.id && next.id !== previous.nextId) {
      setJustUnlockedId(next.id);
    }
  }, [animate, completed, next?.id, preview, reduced]);

  useEffect(() => {
    if (!justUnlockedId) return undefined;
    const timer = window.setTimeout(() => setJustUnlockedId(null), 1200);
    return () => window.clearTimeout(timer);
  }, [justUnlockedId]);

  useEffect(() => {
    const element = dialog.current;
    if (!opened || !element) return;
    if (!element.open) {
      if (typeof element.showModal === "function") element.showModal();
      else {
        element.setAttribute("open", "");
        element.querySelector<HTMLElement>("[autofocus], button")?.focus({ preventScroll: true });
      }
    }
    return () => {
      if (typeof element.close === "function" && element.open) element.close();
      else element.removeAttribute("open");
      if (launchButton.current?.isConnected) {
        launchButton.current.focus({ preventScroll: true });
      }
    };
  }, [opened]);

  useEffect(() => {
    setOpened(null);
  }, [closeDetailsKey]);

  useEffect(() => {
    if (!openRequest) return;
    if (ordered.some((a) => a.id === openRequest.id)) {
      launchButton.current = openRequest.trigger ?? null;
      setOpened(openRequest.id);
      onOpenRequestHandled?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openRequest?.seq]);

  useEffect(() => {
    const element = viewport.current;
    if (!element || view !== "roadmap") return;
    const measure = () => {
      setWidth(element.clientWidth);
      setFrameHeight(element.clientHeight || 300);
    };
    measure();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [view, activities.length]);

  function open(a: Activity, button: HTMLElement) {
    launchButton.current = button;
    setOpened(a.id);
  }

  const positions = useMemo(
    () =>
      ordered.map((_, i) =>
        horizontal
          ? {
              x: width / 2 + i * 170,
              y: Math.max(0, (frameHeight - 340) / 2) + [112, 160, 208, 160][i % 4],
            }
          : {
              x: [200, 140, 115, 160, 235, 275, 240, 175][i % 8],
              y: frameHeight / 2 + i * 160,
            },
      ),
    [ordered, horizontal, width, frameHeight],
  );
  const mapWidth = horizontal ? width + Math.max(0, ordered.length - 1) * 170 : 400;
  const height = horizontal ? Math.max(330, frameHeight) : frameHeight + Math.max(0, ordered.length - 1) * 160;
  const focusId =
    next?.id ||
    ordered.find((a) => activityState(a, ledger, today) === "overdue")?.id ||
    ordered[ordered.length - 1]?.id;
  const focusIndex = ordered.findIndex((a) => a.id === focusId);

  const center = useCallback(
    (smooth = false) => {
      const element = viewport.current;
      const point = positions[focusIndex];
      if (!element || !point) return;
      const left = horizontal ? Math.max(0, point.x - element.clientWidth / 2) : 0;
      const top = horizontal ? 0 : Math.max(0, point.y - element.clientHeight / 2);
      if (element.scrollTo) {
        element.scrollTo({
          left,
          top,
          behavior: smooth && animate ? "smooth" : "auto",
        });
      } else {
        element.scrollLeft = left;
        element.scrollTop = top;
      }
    },
    [positions, focusIndex, horizontal, animate],
  );

  useEffect(() => {
    if (preview || view !== "roadmap") return;
    center();
  }, [focusId, horizontal, width, frameHeight, view, preview, center]);

  function pan(direction: number) {
    const element = viewport.current;
    if (element) {
      element.scrollBy({
        left: direction * element.clientWidth * 0.7,
        behavior: animate ? "smooth" : "auto",
      });
    }
  }

  function pointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    suppressClick.current = false;
    gesture.current = null;
    if (view !== "roadmap" || event.pointerType !== "mouse" || event.button !== 0) return;
    gesture.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: event.currentTarget.scrollLeft,
      top: event.currentTarget.scrollTop,
      moved: false,
    };
  }

  function pointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.moved && Math.hypot(dx, dy) < 6) return;
    if (!start.moved) {
      start.moved = true;
      setDragging(true);
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    event.preventDefault();
    event.currentTarget.scrollLeft = start.left - dx;
    event.currentTarget.scrollTop = start.top - dy;
  }

  function pointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    suppressClick.current = start.moved;
    gesture.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  const selectedStage = selected ? stages[selected.stage || ""] || { label: "Luyện tập", Icon: BookOpen } : null;
  const selectedState = selected ? activityState(selected, ledger, today) : null;

  if (!ordered.length) {
    return (
      <section className={styles.emptyWeek}>
        {headerLeft ? <div className={styles.toolbar}>{headerLeft}</div> : null}
        <p>Tuần này chưa có buổi học mới. Bạn có thể chọn tuần khác hoặc điều chỉnh mục tiêu.</p>
      </section>
    );
  }

  return (
    <section className={styles.root} aria-label={preview ? "Các bước trong đề xuất" : "Lộ trình học"}>
      <div className={styles.toolbar}>
        <div className={styles.toolbarMeta}>
          {headerLeft}
          <span className={styles.progressSummary}>
            <strong>
              {completed}/{ordered.length} việc đã hoàn thành
            </strong>
            <span className={styles.total}> · {ordered.reduce((n, a) => n + a.minutes, 0)} phút được xếp</span>
          </span>
        </div>
        <div role="group" aria-label="Cách hiển thị hoạt động" className={styles.views}>
          <button type="button" aria-pressed={view === "roadmap"} onClick={() => setView("roadmap")}>
            <GitBranch size={16} aria-hidden="true" />
            <span>Lộ trình</span>
          </button>
          <button type="button" aria-pressed={view === "list"} onClick={() => setView("list")}>
            <List size={16} aria-hidden="true" />
            <span>Danh sách</span>
          </button>
        </div>
      </div>

      {showNextButton && next && !preview ? (
        <div className={styles.nextButton}>
          <Button variant="secondary" iconEnd={<ArrowRight size={16} />} onClick={(e) => open(next, e.currentTarget)}>
            Bước tiếp theo: {next.title}
          </Button>
        </div>
      ) : null}

      {showNextButton && !next && !preview ? (
        <p className={styles.endNote}>
          {completed === ordered.length
            ? "Bạn đã hoàn thành chặng này. Có thể xem lại bài hoặc chọn tuần khác."
            : "Tuần này không còn việc sẵn sàng. Bạn có thể đổi lịch việc đã qua ngày hoặc chọn tuần khác."}
        </p>
      ) : null}

      <div
        ref={viewport}
        className={view === "roadmap" ? styles.viewport : undefined}
        data-layout={horizontal ? "horizontal" : "vertical"}
        data-dragging={dragging}
        role={view === "roadmap" ? "region" : undefined}
        aria-label={view === "roadmap" ? "Vùng cuộn lộ trình học" : undefined}
        aria-describedby={view === "roadmap" ? `${id}-pan-help` : undefined}
        tabIndex={view === "roadmap" ? 0 : undefined}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerEnd}
        onPointerCancel={pointerEnd}
        onLostPointerCapture={() => {
          if (gesture.current?.moved) suppressClick.current = true;
          gesture.current = null;
          setDragging(false);
        }}
        onKeyDownCapture={() => {
          suppressClick.current = false;
        }}
        onClickCapture={(event) => {
          if (suppressClick.current) {
            event.preventDefault();
            event.stopPropagation();
            suppressClick.current = false;
          }
        }}
      >
        <div
          className={view === "roadmap" ? styles.map : undefined}
          style={view === "roadmap" ? { width: horizontal ? mapWidth : undefined } : undefined}
        >
          {view === "roadmap" ? (
            <svg
              className={styles.edges}
              viewBox={`0 0 ${mapWidth} ${height}`}
              preserveAspectRatio="none"
              aria-hidden="true"
              focusable="false"
            >
              {positions.slice(1).map((point, i) => {
                const previous = positions[i];
                const curve = horizontal
                  ? `C ${previous.x + 85} ${previous.y}, ${point.x - 85} ${point.y}, ${point.x} ${point.y}`
                  : `C ${previous.x} ${previous.y + 80}, ${point.x} ${point.y - 80}, ${point.x} ${point.y}`;
                return (
                  <path
                    key={i}
                    pathLength={1}
                    d={`M ${previous.x} ${previous.y} ${curve}`}
                    data-complete={progress(ordered[i]) === "completed"}
                    data-animate={animate && !reduced ? "true" : undefined}
                  />
                );
              })}
            </svg>
          ) : null}

          {view === "list" && ordered.length > 0 ? (
            <p className={styles.listSequenceHint}>
              Thứ tự gợi ý từ trên xuống theo ngày trong tuần · không khoá bài, chọn từng bước để xem chi tiết.
            </p>
          ) : null}

          <ol
            className={view === "roadmap" ? styles.path : styles.list}
            style={view === "roadmap" ? { height } : undefined}
            aria-label={view === "roadmap" ? "Bản đồ các buổi học" : "Danh sách các buổi học"}
          >
            {ordered.map((a, i) => {
              const stage = stages[a.stage || ""] || { label: "Luyện tập", Icon: BookOpen };
              const st = activityState(a, ledger, today);
              const Icon = st === "completed" ? Check : stage.Icon;
              const isCurrent = a.id === next?.id && !preview;
              const statusText = preview ? "Đề xuất" : activityStateLabel(st);
              const name = `${activitySubject(a)} · ${formatWeekdayDate(a.date)} · ${a.minutes} phút · ${a.title} · ${statusText}`;
              const shortTag = preview
                ? `${activitySubject(a)} · ${formatShortDate(a.date)} · ${a.minutes}p`
                : st === "completed"
                  ? `${activitySubject(a)} · Xong`
                  : st === "overdue"
                    ? `${activitySubject(a)} · Đổi lịch`
                    : st === "skipped"
                      ? `${activitySubject(a)} · Bỏ qua`
                      : `${activitySubject(a)} · ${formatShortDate(a.date)} · ${a.minutes}p`;

              return (
                <li
                  key={a.id}
                  className={view === "roadmap" ? styles.waypoint : styles.row}
                  style={
                    view === "roadmap"
                      ? {
                          left: horizontal ? positions[i].x : `${positions[i].x / 4}%`,
                          top: positions[i].y,
                        }
                      : undefined
                  }
                >
                  {view === "roadmap" && isCurrent ? (
                    <span className={styles.callout}>
                      {st === "in_progress" ? "ĐANG LÀM" : a.date === today ? "HÔM NAY" : "TIẾP THEO"}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    className={view === "roadmap" ? styles.orb : styles.listNode}
                    data-state={st}
                    data-current={isCurrent}
                    data-animate={isCurrent && animate && !reduced}
                    data-unlocked={justUnlockedId === a.id && animate && !reduced ? "true" : undefined}
                    aria-label={name}
                    aria-expanded={opened === a.id}
                    aria-haspopup="dialog"
                    aria-controls={`${id}-detail`}
                    onClick={(e) => open(a, e.currentTarget)}
                  >
                    {view === "roadmap" ? (
                      <>
                        <Icon size={28} strokeWidth={2.4} aria-hidden="true" />
                        {st === "future" ? (
                          <span className={styles.miniBadge}>
                            <Clock3 size={12} aria-hidden="true" />
                          </span>
                        ) : null}
                        {st === "overdue" ? (
                          <span className={styles.miniBadge} data-tone="warn">
                            <RefreshCw size={12} aria-hidden="true" />
                          </span>
                        ) : null}
                      </>
                    ) : (
                      <>
                        <span className={styles.listStep} data-state={st} aria-hidden="true">
                          {i + 1}
                        </span>
                        <span className={styles.listIcon} data-state={st}>
                          <Icon size={20} aria-hidden="true" />
                        </span>
                        <span className={styles.listText}>
                          <strong>{a.title}</strong>
                          <span>
                            {activitySubject(a)} · {formatWeekdayDate(a.date)} · {a.minutes} phút
                          </span>
                        </span>
                        <span className={styles.rowStatus} data-state={st}>
                          {statusText}
                        </span>
                        <ChevronRight size={18} aria-hidden="true" />
                      </>
                    )}
                  </button>
                  {view === "roadmap" ? (
                    <>
                      <span className={styles.shortLabel} aria-hidden="true">
                        {stage.label}
                        <small>{shortTag}</small>
                      </span>
                      <div className={styles.caption} aria-hidden="true">
                        <strong>{a.title}</strong>
                        <span>
                          {activitySubject(a)} · {formatWeekdayDate(a.date)} · {a.minutes} phút
                        </span>
                        <small>{statusText}</small>
                      </div>
                    </>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      {view === "roadmap" ? (
        <div className={styles.mapFooter}>
          {!preview ? (
            <div className={styles.legend} role="note" aria-label="Chú giải trạng thái node">
              <span className={styles.legendItem}>
                <span className={styles.swatch} data-state="in_progress" />
                <span>Đang làm / Hôm nay</span>
              </span>
              <span className={styles.legendItem}>
                <span className={styles.swatch} data-state="completed">
                  <Check size={10} aria-hidden="true" />
                </span>
                <span>Hoàn thành</span>
              </span>
              <span className={styles.legendItem}>
                <span className={styles.swatch} data-state="future">
                  <Clock3 size={10} aria-hidden="true" />
                </span>
                <span>Sắp tới</span>
              </span>
              <span className={styles.legendItem}>
                <span className={styles.swatch} data-state="overdue">
                  <RefreshCw size={10} aria-hidden="true" />
                </span>
                <span>Quá ngày (cần đổi lịch)</span>
              </span>
              <span className={styles.legendItem}>
                <span className={styles.swatch} data-state="skipped" />
                <span>Đã bỏ qua</span>
              </span>
            </div>
          ) : null}
          <div className={styles.mapControls}>
            <p id={`${id}-pan-help`}>
              {preview ? "Xem trước đề xuất · chưa áp dụng." : "Thứ tự gợi ý, không khoá bài."} Kéo hoặc dùng nút để di
              chuyển; chọn node để mở bài.
            </p>
            <div className={styles.controlButtons}>
              {horizontal ? (
                <>
                  <IconButton
                    label="Xem các bước trước"
                    icon={<ChevronLeft size={18} />}
                    variant="secondary"
                    size="sm"
                    onClick={() => pan(-1)}
                  />
                  <IconButton
                    label="Xem các bước sau"
                    icon={<ChevronRight size={18} />}
                    variant="secondary"
                    size="sm"
                    onClick={() => pan(1)}
                  />
                </>
              ) : null}
              {!preview ? (
                <Button variant="ghost" size="sm" iconStart={<LocateFixed size={15} />} onClick={() => center(true)}>
                  Về bước hiện tại
                </Button>
              ) : null}
              {next && !preview ? (
                <Button variant="ghost" size="sm" aria-pressed={!animate} onClick={toggleAnimate}>
                  {animate ? "Tắt chuyển động" : "Bật chuyển động"}
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <dialog
        ref={dialog}
        id={`${id}-detail`}
        className={styles.drawer}
        aria-labelledby={`${id}-title`}
        onCancel={() => setOpened(null)}
        onClose={() => setOpened(null)}
      >
        {selected && selectedState ? (
          <>
            <header className={styles.drawerHeader}>
              <div className={styles.drawerTopRow}>
                <div className={styles.drawerBadges}>
                  <StatusBadge tone="neutral">
                    {activitySubject(selected)} · {selected.link === "/vocabulary" ? "Ôn tập từ vựng" : "Luyện viết"}
                  </StatusBadge>
                  <StatusBadge
                    tone={
                      preview
                        ? "info"
                        : selectedState === "completed"
                          ? "success"
                          : selectedState === "overdue"
                            ? "warning"
                            : "info"
                    }
                  >
                    {preview ? "Xem trước đề xuất" : activityStateLabel(selectedState)}
                  </StatusBadge>
                </div>
                <IconButton
                  label="Đóng chi tiết hoạt động"
                  icon={<X size={18} />}
                  variant="ghost"
                  size="sm"
                  autoFocus
                  onClick={() => setOpened(null)}
                />
              </div>
              <span className={styles.detailKicker}>
                {selectedStage?.label} · {formatWeekdayDate(selected.date)} · {selected.minutes} phút ước tính
              </span>
              <h2 id={`${id}-title`}>{selected.title}</h2>
              <p>
                {preview ? "Đang xem đề xuất, chưa áp dụng vào kế hoạch hiện hành." : activityStateLabel(selectedState)}
              </p>
            </header>
            <div className={styles.drawerBody}>{renderDetails(selected)}</div>
          </>
        ) : null}
      </dialog>
    </section>
  );
}
