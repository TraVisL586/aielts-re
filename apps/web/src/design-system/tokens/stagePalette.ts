import { palette } from "./palette";

/**
 * Màu vật liệu, ánh sáng và texture của ACE Hub 3D (port từ aielts-dashboard-3d-prototype/src/stage3d).
 * Chỉ features/dashboard/stage3d dùng file này. Màu trùng palette gốc thì trỏ về palette để đổi một chỗ;
 * phần còn lại là sắc độ riêng của sân khấu 3D (ánh sáng, độ bóng vật liệu, texture trang sách).
 */
const hex = {
  // Trùng palette gốc
  cyan: palette["ai-cyan-400"],
  cyanLight: palette["ai-cyan-300"],
  blue: palette["ai-blue-500"],
  blueLight: palette["ai-blue-400"],
  blueLighter: palette["ai-blue-300"],
  cobalt: palette["ai-cobalt-600"],
  emerald: palette["ai-emerald-500"],
  amber: palette["ai-amber-400"],
  amberDeep: palette["ai-amber-500"],
  coral: palette["ai-coral-400"],
  coralDeep: palette["ai-coral-500"],
  white: palette["ai-white"],

  // Riêng sân khấu 3D
  eyeGlow: "#1ee3ff",
  sky: "#38bdf8",
  skyLight: "#7dd3fc",
  cyanDeep: "#06b6d4",
  cyanSoft: "#7beaff",
  cyanMist: "#bfefff",
  coralGlow: "#ff6b5b",
  coralSoft: "#ff8a7a",
  amberLight: "#fcd34d",
  periwinkleSoft: "#7cb3ff",
  blueMist: "#bfdbfe",
  azure: "#2574f6",
  chevron: "#0c47d6",
  earBlue: "#1076fa",
  earEmissive: "#0538b8",
  visorDeep: "#082153",
  visorShadow: "#071d49",
  pearl: "#faffff",
  helmetWhite: "#f7faff",
  helmetSheen: "#a6c4fc",
  pedestalSheen: "#c7dcff",
  lightWarm: "#fff9f2",
  rimWarm: "#ff8e6e",
  bodyPearl: "#f0f7ff",
  bodyAzure: "#54b0ff",
  bodyBlue: "#0f7ef8",
  bodyCobalt: "#0348e2",
  pageTop: "#eef4ff",
  pageLineMid: "#9bc6ff",
  pageLineLight: "#b8d7ff",
} as const;

export type StageColorName = keyof typeof hex;

/** Dạng chuỗi "#rrggbb" cho canvas 2D (texture). */
export const stageCss: Record<StageColorName, string> = hex;

/** Dạng số 0xRRGGBB cho Three.js (Color, material, light, setHex). */
export const stageColor = Object.fromEntries(
  Object.entries(hex).map(([name, value]) => [name, Number.parseInt(value.slice(1), 16)]),
) as Record<StageColorName, number>;
