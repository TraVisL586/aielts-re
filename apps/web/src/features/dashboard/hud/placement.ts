/**
 * Hàm thuần đặt nhãn/tooltip quanh stage (port từ prototype Stage3DBridge.tsx), có unit test.
 * Dùng khi stage 3D chưa báo anchor chiếu (đang nạp) hoặc ở bản lite.
 */
import type { MascotAnchor, SpatialStationId, StationAnchor } from "../stage3d/types";

export interface TooltipPlacement {
  left: number;
  top: number;
  side: "left" | "right";
  vertical: "above" | "below";
}

export const TOOLTIP_SIZE = { maxWidth: 244, minWidth: 180, height: 122 } as const;

const tooltipWidth = (viewportW: number) =>
  Math.min(TOOLTIP_SIZE.maxWidth, Math.max(TOOLTIP_SIZE.minWidth, viewportW - 24));

/** Ba cấu hình khung hình giống stage 3D: dọc (< 0.9), vuông (< 1.28), ngang. */
export function frameKind(width: number, height: number): "portrait" | "square" | "landscape" {
  const aspect = width / Math.max(1, height);
  if (width < 640 || aspect < 0.9) return "portrait";
  if (aspect < 1.28) return "square";
  return "landscape";
}

/** Vị trí trạm khi chưa có anchor chiếu từ 3D: vocabulary/writing ở trên, speaking/study ở dưới. */
export function computeFallbackAnchor(id: SpatialStationId, width: number, height: number): StationAnchor {
  const kind = frameKind(width, height);
  const xPct = kind === "portrait" ? 0.24 : kind === "square" ? 0.21 : 0.2;
  const topPct = kind === "portrait" ? 0.21 : kind === "square" ? 0.27 : 0.31;
  const botPct = kind === "portrait" ? 0.77 : kind === "square" ? 0.72 : 0.7;
  const radiusPx = kind === "portrait" ? 42 : kind === "square" ? 46 : 50;

  const isRight = id === "writing" || id === "study";
  const isBottom = id === "speaking" || id === "study";
  const centerX = (isRight ? 1 - xPct : xPct) * width;
  const centerY = (isBottom ? botPct : topPct) * height;
  const labelY = Math.min(centerY + radiusPx + 8, Math.max(24, height - 28));
  return { id, centerX, centerY, labelY, radiusPx };
}

export function computeFallbackMascotAnchor(width: number, height: number): MascotAnchor {
  return { centerX: width * 0.5, topY: Math.round(height * 0.24), bottomY: Math.round(height * 0.74) };
}

/** Tooltip neo cạnh trạm (bàn phím hoặc giảm chuyển động). */
export function computeTooltipPlacement(params: {
  centerX: number;
  centerY: number;
  labelY: number;
  hotspotSize: number;
  viewportW: number;
  viewportH: number;
}): TooltipPlacement {
  const { centerX, centerY, labelY, hotspotSize, viewportW, viewportH } = params;
  const width = tooltipWidth(viewportW);
  const isLeftStation = centerX < viewportW * 0.5;
  const side = isLeftStation ? "right" : "left";
  const vertical = centerY < viewportH * 0.48 ? "below" : "above";

  const rawLeft =
    viewportW >= 640
      ? isLeftStation
        ? centerX + hotspotSize * 0.46
        : centerX - hotspotSize * 0.46 - width
      : isLeftStation
        ? centerX - 28
        : centerX + 28 - width;
  const left = Math.round(Math.max(12, Math.min(rawLeft, viewportW - width - 12)));

  const rawTop =
    vertical === "below"
      ? Math.max(labelY + 26, centerY + hotspotSize * 0.42)
      : centerY - hotspotSize * 0.46 - TOOLTIP_SIZE.height;
  const top = Math.round(Math.max(10, Math.min(rawTop, viewportH - TOOLTIP_SIZE.height - 12)));
  return { left, top, side, vertical };
}

/** Tooltip bám con trỏ (chuột), né mép khung. */
export function computeCursorTooltipPlacement(params: {
  pointerX: number;
  pointerY: number;
  viewportW: number;
  viewportH: number;
}): TooltipPlacement {
  const { pointerX, pointerY, viewportW, viewportH } = params;
  const width = tooltipWidth(viewportW);
  const placeRight = pointerX < viewportW * 0.56;
  const placeBelow = pointerY < viewportH * 0.58;
  const rawLeft = placeRight ? pointerX + 18 : pointerX - width - 18;
  const rawTop = placeBelow ? pointerY + 18 : pointerY - TOOLTIP_SIZE.height - 14;
  return {
    left: Math.max(12, Math.min(rawLeft, viewportW - width - 12)),
    top: Math.max(10, Math.min(rawTop, viewportH - TOOLTIP_SIZE.height - 12)),
    side: placeRight ? "right" : "left",
    vertical: placeBelow ? "below" : "above",
  };
}

/** Nội suy theo khung hình (α = 0.24) để tooltip trượt theo con trỏ mượt. */
export function lerpPlacement(
  current: { left: number; top: number },
  target: { left: number; top: number },
  alpha = 0.24,
): { left: number; top: number } {
  return {
    left: current.left + (target.left - current.left) * alpha,
    top: current.top + (target.top - current.top) * alpha,
  };
}
