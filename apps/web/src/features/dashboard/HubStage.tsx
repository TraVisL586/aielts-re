import { BookOpen, Cloud, Mic, PenLine, type LucideIcon } from "lucide-react";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Mascot, type MascotState } from "../../brand";
import { GlassSurface } from "../../design-system";
import styles from "./HubStage.module.css";
import { AceTerminalHud } from "./hud/AceTerminalHud";
import {
  computeCursorTooltipPlacement,
  computeFallbackAnchor,
  computeFallbackMascotAnchor,
  computeTooltipPlacement,
  lerpPlacement,
} from "./hud/placement";
import type { AuthMode, MascotAnchor, MascotMood, ModuleId, SpatialStationId, StationAnchor } from "./stage3d/types";
import { STATIONS, type Station } from "./stations";

// Chunk `three` chỉ được tải khi canUse3D (docs/design-system/spatial-3d.md); bản lite không chạm tới.
const ProceduralAieltsStage = lazy(() => import("./stage3d").then((m) => ({ default: m.ProceduralAieltsStage })));

const ICONS: Record<SpatialStationId, LucideIcon> = {
  vocabulary: BookOpen,
  writing: PenLine,
  speaking: Mic,
  study: Cloud,
};

interface NetworkInformationLike {
  saveData?: boolean;
}

/** Có WebGL thật không (tạo context thử rồi bỏ). jsdom và trình duyệt tắt WebGL trả false. */
export function detectWebGL(): boolean {
  // jsdom (test) không có WebGL và báo lỗi "not implemented" nếu gọi getContext.
  if (typeof document === "undefined" || /jsdom/i.test(navigator.userAgent)) return false;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!gl) return false;
    (gl as WebGLRenderingContext).getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function prefersSaveData(): boolean {
  const connection = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
  return connection?.saveData === true;
}

export interface HubStageProps {
  reduced: boolean;
  /** Trạm có quầng ưu tiên (khách: Writing; học viên: theo dữ liệu thật, null nếu chưa có). */
  priorityStation: SpatialStationId | null;
  /** Mô tả ngắn hiện trong tooltip của từng trạm. */
  describe: (station: Station) => string;
  prompts: readonly string[];
  intro: string | null;
  onIntroduced: () => void;
  onSelectStation: (station: Station) => void;
  /** "auth" bật vòng tiến độ tuần quanh bệ ACE khi có dữ liệu tiến độ thật. */
  mode?: AuthMode;
  /** Tiến độ tuần (0–100) cho vòng 24 đoạn. */
  weeklyProgressPercent?: number | null;
  /** Module đang mở trong sheet xem trước (tạm dừng rAF 3D sau 300ms). */
  activeModule?: ModuleId | null;
  /** Có sheet/lớp phủ đang mở → giữ im ACE HUD và ẩn tooltip. */
  overlayOpen?: boolean;
}

/**
 * Sân khấu Hub: stage Three.js của prototype (hoặc bản lite) + lớp DOM chồng lên: nút trạm theo anchor chiếu,
 * nhãn dưới mô hình, tooltip bám con trỏ, nút ACE cho bàn phím và HUD câu nhắc trên đầu ACE.
 */
export function HubStage({
  reduced,
  priorityStation,
  describe,
  prompts,
  intro,
  onIntroduced,
  onSelectStation,
  mode = "unauth",
  weeklyProgressPercent = 0,
  activeModule = null,
  overlayOpen = activeModule !== null,
}: HubStageProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 1280, height: 720 });
  const [webgl, setWebgl] = useState(detectWebGL);
  const canUse3D = webgl && !reduced && !prefersSaveData();

  const [anchors, setAnchors] = useState<StationAnchor[]>([]);
  const [mascotAnchor, setMascotAnchor] = useState<MascotAnchor | null>(null);
  const [hovered, setHovered] = useState<SpatialStationId | null>(null);
  const [aceEngaged, setAceEngaged] = useState(false);
  const [advanceKey, setAdvanceKey] = useState(0);
  const [typing, setTyping] = useState(false);

  const pointer = useRef({ x: 0, y: 0, active: false });
  const viewportRect = useRef({ left: 0, top: 0, width: 1280, height: 720 });
  const hoveredRef = useRef<SpatialStationId | null>(hovered);
  hoveredRef.current = hovered;
  const stationAnchorsRef = useRef<StationAnchor[]>([]);
  const tooltipRefs = useRef<Partial<Record<SpatialStationId, HTMLDivElement | null>>>({});
  const lastTooltipPosRef = useRef<
    Partial<Record<SpatialStationId, { left: number; top: number; vertical: "above" | "below" }>>
  >({});
  const cursorSmoothRef = useRef<{ left: number; top: number } | null>(null);
  const scheduleTooltipFollowRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return undefined;
    const update = () => {
      const rect = el.getBoundingClientRect();
      const width = Math.round(rect.width) || el.clientWidth || 1280;
      const height = Math.round(rect.height) || el.clientHeight || 720;
      const sizeChanged = viewportRect.current.width !== width || viewportRect.current.height !== height;
      viewportRect.current = { left: rect.left, top: rect.top, width, height };
      if (sizeChanged) {
        lastTooltipPosRef.current = {};
      }
      setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    };
    update();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return undefined;
    const onMove = (event: PointerEvent) => {
      const rect = viewportRect.current;
      const px = event.clientX - rect.left;
      const py = event.clientY - rect.top;
      const activeId = hoveredRef.current;
      if (activeId) {
        const activeAnchor = stationAnchorsRef.current.find((a) => a.id === activeId);
        if (activeAnchor) {
          const maxFollowRadius = Math.max(96, activeAnchor.radiusPx * 1.5);
          if (Math.hypot(px - activeAnchor.centerX, py - activeAnchor.centerY) > maxFollowRadius) {
            return;
          }
        }
      }
      pointer.current = { x: px, y: py, active: true };
      scheduleTooltipFollowRef.current();
    };
    const onLeave = () => {
      pointer.current.active = false;
    };
    el.addEventListener("pointermove", onMove, { passive: true });
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  // Tooltip bám con trỏ trực tiếp qua CSS vars (--tip-x, --tip-y) trong rAF LERP; không re-render React và giữ nguyên tọa độ khi mờ dần.
  useLayoutEffect(() => {
    if (!hovered || !pointer.current.active) {
      cursorSmoothRef.current = null;
      scheduleTooltipFollowRef.current = () => undefined;
      return undefined;
    }

    const tooltipEl = tooltipRefs.current[hovered];
    if (!tooltipEl) return undefined;

    const target = () =>
      computeCursorTooltipPlacement({
        pointerX: pointer.current.x,
        pointerY: pointer.current.y,
        viewportW: size.width,
        viewportH: size.height,
      });

    const applyTooltipTransform = (left: number, top: number, vertical: "above" | "below") => {
      const rx = Math.round(left);
      const ry = Math.round(top);
      tooltipEl.style.setProperty("--tip-x", `${rx}px`);
      tooltipEl.style.setProperty("--tip-y", `${ry}px`);
      tooltipEl.dataset.vertical = vertical;
      tooltipEl.dataset.followCursor = "true";
      lastTooltipPosRef.current[hovered] = { left: rx, top: ry, vertical };
    };

    const seeded = target();
    cursorSmoothRef.current = { left: seeded.left, top: seeded.top };
    applyTooltipTransform(seeded.left, seeded.top, seeded.vertical);

    if (reduced) {
      scheduleTooltipFollowRef.current = () => {
        const next = target();
        applyTooltipTransform(next.left, next.top, next.vertical);
      };
      return () => {
        scheduleTooltipFollowRef.current = () => undefined;
      };
    }

    let frame = 0;
    const step = () => {
      frame = 0;
      const next = target();
      const current = cursorSmoothRef.current ?? { left: next.left, top: next.top };
      const moved = lerpPlacement(current, next);
      cursorSmoothRef.current = moved;
      applyTooltipTransform(moved.left, moved.top, next.vertical);

      if (Math.abs(next.left - moved.left) > 0.35 || Math.abs(next.top - moved.top) > 0.35) {
        frame = window.requestAnimationFrame(step);
      }
    };

    scheduleTooltipFollowRef.current = () => {
      if (frame === 0) {
        frame = window.requestAnimationFrame(step);
      }
    };

    return () => {
      scheduleTooltipFollowRef.current = () => undefined;
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
  }, [hovered, size.width, size.height, reduced]);

  const onWebGLUnavailable = useCallback(() => setWebgl(false), []);
  const onAceClick = useCallback(() => setAdvanceKey((key) => key + 1), []);

  useEffect(() => {
    if (overlayOpen) {
      setHovered(null);
      setAceEngaged(false);
    }
  }, [overlayOpen]);

  // ACE 3D có 4 mood: HUD đang nói → encourage (kèm cú nhún khi đổi mood); còn lại idle.
  const mood: MascotMood = typing ? "encourage" : "idle";
  const liteState: MascotState = typing ? "speaking" : aceEngaged ? "idle" : "static";

  const resolvedMascot = (canUse3D && mascotAnchor) || computeFallbackMascotAnchor(size.width, size.height);
  const stationAnchors = useMemo(
    () =>
      STATIONS.map(
        (station) =>
          (canUse3D ? anchors.find((a) => a.id === station.id) : undefined) ??
          computeFallbackAnchor(station.id, size.width, size.height),
      ),
    [anchors, canUse3D, size.width, size.height],
  );
  stationAnchorsRef.current = stationAnchors;

  const hudWidth = Math.min(480, Math.max(240, size.width - 32));
  const hudLeft = Math.round(Math.max(16, Math.min(resolvedMascot.centerX - hudWidth / 2, size.width - hudWidth - 16)));
  const rawHudBottom = size.height - resolvedMascot.topY + 12;
  const maxHudBottom = Math.max(16, size.height - 64);
  const hudBottom = Math.round(Math.max(16, Math.min(rawHudBottom, maxHudBottom)));

  return (
    <div ref={viewportRef} className={styles.viewport} data-mode={canUse3D ? "3d" : "lite"}>
      {canUse3D ? (
        <Suspense fallback={null}>
          <ProceduralAieltsStage
            mode={mode}
            mascotMood={mood}
            activeModule={activeModule}
            paused={overlayOpen}
            highlightedStation={priorityStation}
            hoveredStation={hovered}
            weeklyProgressPercent={weeklyProgressPercent ?? 0}
            onSelectModule={(id) => {
              const station = STATIONS.find((s) => s.id === (id === "reports" ? "study" : id));
              if (station) onSelectStation(station);
            }}
            onHoverStation={setHovered}
            onHoverMascot={setAceEngaged}
            onMascotClick={onAceClick}
            onAnchorsChange={setAnchors}
            onMascotAnchorChange={setMascotAnchor}
            onWebGLUnavailable={onWebGLUnavailable}
          />
        </Suspense>
      ) : (
        <div className={styles.liteCenter} aria-hidden="true">
          <Mascot state={liteState} size={Math.round(Math.min(220, Math.max(148, size.width * 0.16)))} decorative />
          <span className={styles.litePedestal} />
        </div>
      )}

      <div className={styles.hud} style={{ left: hudLeft, bottom: hudBottom, width: hudWidth }} data-hub-overlay="">
        <AceTerminalHud
          engaged={aceEngaged && hovered === null && !overlayOpen}
          advanceKey={advanceKey}
          prompts={prompts}
          intro={intro}
          onIntroduced={onIntroduced}
          reduced={reduced}
          onTypingChange={setTyping}
        />
      </div>

      <nav className={styles.overlay} aria-label="Các trạm luyện tập quanh ACE" data-hub-overlay="">
        {/* Nút ACE cho bàn phím và bản lite; ở bản 3D chuột tương tác trực tiếp với mô hình (raycast). */}
        <button
          type="button"
          className={styles.aceButton}
          data-pointer={canUse3D ? "keyboard" : "all"}
          style={{
            left: resolvedMascot.centerX,
            top: resolvedMascot.topY,
            height: Math.max(80, resolvedMascot.bottomY - resolvedMascot.topY),
          }}
          aria-label="ACE — nghe gợi ý tiếp theo"
          onMouseEnter={() => setAceEngaged(true)}
          onMouseLeave={() => setAceEngaged(false)}
          onFocus={() => setAceEngaged(true)}
          onBlur={() => setAceEngaged(false)}
          onClick={onAceClick}
        />

        {STATIONS.map((station, index) => {
          const anchor = stationAnchors[index];
          const Icon = ICONS[station.id];
          const isHovered = hovered === station.id;
          const isPriority = priorityStation === station.id;
          const hotspot = Math.max(92, Math.round(anchor.radiusPx * 2));
          const labelY = Math.min(anchor.labelY, Math.max(24, size.height - 28));
          const description = describe(station);
          const anchored = computeTooltipPlacement({
            centerX: anchor.centerX,
            centerY: anchor.centerY,
            labelY,
            hotspotSize: hotspot,
            viewportW: size.width,
            viewportH: size.height,
          });
          const isFollowingCursor = isHovered && pointer.current.active;
          const resolvedTooltip =
            isHovered && !pointer.current.active ? anchored : (lastTooltipPosRef.current[station.id] ?? anchored);

          return (
            <div key={station.id} className={styles.slot} data-station={station.id}>
              <button
                type="button"
                className={styles.hotspot}
                data-hovered={isHovered}
                data-priority={isPriority}
                style={{ left: anchor.centerX, top: anchor.centerY, width: hotspot, height: hotspot }}
                aria-label={`${station.title} — ${description}`}
                onMouseEnter={(event) => {
                  const rect = viewportRect.current;
                  if (rect.width > 0 && rect.height > 0) {
                    pointer.current = { x: event.clientX - rect.left, y: event.clientY - rect.top, active: true };
                  }
                  setHovered(station.id);
                }}
                onMouseLeave={() => setHovered((current) => (current === station.id ? null : current))}
                onFocus={(event) => {
                  let isFocusVisible = false;
                  try {
                    isFocusVisible = event.currentTarget.matches(":focus-visible");
                  } catch {
                    isFocusVisible = true;
                  }
                  if (!pointer.current.active || isFocusVisible) {
                    pointer.current.active = false;
                    delete lastTooltipPosRef.current[station.id];
                  }
                  setHovered(station.id);
                }}
                onBlur={() => setHovered((current) => (current === station.id ? null : current))}
                onClick={() => onSelectStation(station)}
              >
                {canUse3D ? null : (
                  <span className={styles.orb} data-hovered={isHovered} data-priority={isPriority} aria-hidden="true">
                    <Icon size={26} />
                  </span>
                )}
              </button>

              <span
                className={styles.label}
                data-hovered={isHovered}
                data-priority={isPriority}
                style={{ left: anchor.centerX, top: labelY }}
                aria-hidden="true"
              >
                {isPriority ? <span className={styles.priorityDot} /> : null}
                {station.title}
              </span>

              <GlassSurface
                ref={(node) => {
                  tooltipRefs.current[station.id] = node;
                }}
                tier="card"
                radius="lg"
                padding="sm"
                className={styles.tooltip}
                data-visible={isHovered && !overlayOpen}
                data-vertical={resolvedTooltip.vertical}
                data-follow-cursor={isFollowingCursor}
                data-priority={isPriority}
                style={
                  {
                    "--tip-x": `${resolvedTooltip.left}px`,
                    "--tip-y": `${resolvedTooltip.top}px`,
                  } as CSSProperties
                }
                aria-hidden="true"
              >
                <span className={styles.tooltipTitle}>{station.title}</span>
                <span className={styles.tooltipDesc}>{description}</span>
                <span className={styles.tooltipCta}>
                  {isPriority ? <span className={styles.tooltipPriority}>Gợi ý bắt đầu</span> : <span />}
                  Bấm để mở →
                </span>
              </GlassSurface>
            </div>
          );
        })}
      </nav>
    </div>
  );
}
