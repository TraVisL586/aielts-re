import { describe, expect, it } from "vitest";
import {
  computeCursorTooltipPlacement,
  computeFallbackAnchor,
  computeTooltipPlacement,
  frameKind,
  lerpPlacement,
  TOOLTIP_SIZE,
} from "./placement";

describe("placement", () => {
  it("phân loại khung hình như stage 3D", () => {
    expect(frameKind(1440, 900)).toBe("landscape");
    expect(frameKind(800, 800)).toBe("square");
    expect(frameKind(390, 844)).toBe("portrait");
    expect(frameKind(600, 300)).toBe("portrait");
  });

  it("anchor dự phòng: writing/study bên phải, speaking/study bên dưới", () => {
    const vocab = computeFallbackAnchor("vocabulary", 1440, 900);
    const study = computeFallbackAnchor("study", 1440, 900);
    expect(vocab.centerX).toBeLessThan(720);
    expect(study.centerX).toBeGreaterThan(720);
    expect(study.centerY).toBeGreaterThan(vocab.centerY);
    expect(vocab.labelY).toBeGreaterThan(vocab.centerY);
  });

  it("tooltip neo không tràn khỏi khung", () => {
    const placed = computeTooltipPlacement({
      centerX: 1400,
      centerY: 860,
      labelY: 880,
      hotspotSize: 100,
      viewportW: 1440,
      viewportH: 900,
    });
    expect(placed.side).toBe("left");
    expect(placed.vertical).toBe("above");
    expect(placed.left + TOOLTIP_SIZE.maxWidth).toBeLessThanOrEqual(1440 - 12);
    expect(placed.top + TOOLTIP_SIZE.height).toBeLessThanOrEqual(900 - 12);
  });

  it("tooltip bám con trỏ đổi phía khi gần mép phải/dưới", () => {
    expect(
      computeCursorTooltipPlacement({ pointerX: 100, pointerY: 100, viewportW: 1440, viewportH: 900 }),
    ).toMatchObject({
      side: "right",
      vertical: "below",
    });
    expect(
      computeCursorTooltipPlacement({ pointerX: 1300, pointerY: 800, viewportW: 1440, viewportH: 900 }),
    ).toMatchObject({
      side: "left",
      vertical: "above",
    });
  });

  it("nội suy tiến dần về đích", () => {
    expect(lerpPlacement({ left: 0, top: 0 }, { left: 100, top: 50 })).toEqual({ left: 24, top: 12 });
  });
});
