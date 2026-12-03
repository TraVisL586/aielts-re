import { useMotion, useSettle } from "../design-system";
import type { MascotState } from "./Mascot";

/** Thời gian trước khi mascot trở về `static` (docs/design-system/ace-mascot.md). */
export const SETTLE_MS = { event: 1800, greeting: 4000 } as const;

/** State tự kết thúc sau một khoảng thời gian; các state khác giữ đến khi phase đổi. */
const TRANSIENT: Partial<Record<MascotState, number>> = {
  idle: SETTLE_MS.greeting,
  celebrate: SETTLE_MS.event,
  encourage: SETTLE_MS.event,
};

/**
 * Ánh xạ phase của module → state mascot, có settle và giảm chuyển động.
 *
 * @param map      bảng phase → state do module tự khai báo (chỉ sự kiện thật, xem ace-mascot.md).
 * @param phase    phase hiện tại của module.
 * @param eventKey đổi giá trị mỗi lần có sự kiện mới (ví dụ id thẻ vừa lưu) để phát lại celebrate/encourage.
 */
export function useMascotPhase<P extends string>(
  map: Partial<Record<P, MascotState>>,
  phase: P,
  eventKey?: string | number | null,
): MascotState {
  const { reduced } = useMotion();
  const target = map[phase] ?? "static";
  const ms = TRANSIENT[target];
  const settled = useSettle(ms === undefined ? null : `${phase}:${eventKey ?? ""}`, ms ?? 0);
  if (reduced) return "static";
  if (ms !== undefined && settled) return "static";
  return target;
}
