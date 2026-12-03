/** Kiểu dùng chung giữa stage Three.js và lớp DOM chồng lên (port từ prototype types/orchestrator.ts). */
import type { StationId } from "../stations";

export type SpatialStationId = StationId;
export type ModuleId = StationId | "reports";
/** "auth" = học viên đã đăng nhập; quyết định quầng tiến độ tuần quanh bệ ACE. */
export type AuthMode = "unauth" | "auth";
/** ACE 3D chỉ có 4 mood; state 2D khác quy về idle (docs/design-system/ace-mascot.md). */
export type MascotMood = "idle" | "thinking" | "encourage" | "celebrate";

export interface StationAnchor {
  id: SpatialStationId;
  centerX: number;
  centerY: number;
  labelY: number;
  radiusPx: number;
}

export interface MascotAnchor {
  centerX: number;
  topY: number;
  bottomY: number;
}
