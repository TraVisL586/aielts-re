/**
 * Bản JS của palette gốc, dành cho nơi không đọc được CSS variable: Three.js material, canvas, SVG động.
 * Khóa = tên biến trong primitives.css bỏ dấu "--". Test kiến trúc bắt buộc hai nguồn này luôn khớp nhau:
 * sửa một màu phải sửa cả hai file.
 */
export const palette = {
  "ai-navy-950": "#001c2e",
  "ai-navy-900": "#0f2d5b",
  "ai-navy-800": "#123148",
  "ai-navy-700": "#1c417e",
  "ai-cobalt-700": "#1561a1",
  "ai-cobalt-600": "#1d4ed8",
  "ai-blue-500": "#3b82f6",
  "ai-blue-400": "#60a5fa",
  "ai-blue-300": "#93c5fd",
  "ai-periwinkle": "#a9bbfc",
  "ai-cyan-700": "#0e7490",
  "ai-cyan-400": "#22d3ee",
  "ai-cyan-300": "#67e8f9",
  "ai-coral-400": "#ff7a6b",
  "ai-amber-400": "#fbbf24",
  "ai-cloud-50": "#f6faff",
  "ai-cloud-100": "#edf5fd",
  "ai-helmet": "#f3f6ff",
  "ai-white": "#ffffff",
  "ai-line": "#dbe5ee",
  "ai-line-soft": "#cce0f7",
  "bg-cobalt-top": "#1644c9",
  "bg-cobalt-mid": "#3467f4",
  "bg-periwinkle": "#7ba3ff",
  "bg-cloud-low": "#dbeafe",
  "bg-cloud-base": "#f8fbff",
  "ai-text": "#0f2d5b",
  "ai-text-body": "#123148",
  "ai-text-muted": "#4b6174",
  "ai-emerald-700": "#136841",
  "ai-emerald-500": "#10b981",
  "ai-emerald-bg": "#ecfdf5",
  "ai-emerald-border": "#a7f3d0",
  "ai-amber-700": "#8a5108",
  "ai-amber-500": "#f59e0b",
  "ai-amber-bg": "#fffbeb",
  "ai-amber-border": "#fde68a",
  "ai-coral-600": "#be123c",
  "ai-coral-500": "#f43f5e",
  "ai-coral-bg": "#fff1f2",
  "ai-coral-border": "#fecdd3",
  "ai-clay-blue-top": "#3b82f6",
  "ai-clay-blue-bottom": "#1d4ed8",
  "ai-clay-blue-ledge": "#0f2d5b",
  "ai-clay-coral-top": "#f25c54",
  "ai-clay-coral-bottom": "#d91e48",
  "ai-clay-coral-ledge": "#881337",
  "ai-module-vocabulary": "#0891b2",
  "ai-module-writing": "#1d4ed8",
  "ai-module-speaking": "#059669",
  "ai-module-study": "#d97706",
} as const;

export type PaletteToken = keyof typeof palette;

/** Màu nhận diện 4 trạm trên Hub; "reports" dùng chung trạm "study" (Lộ trình & Báo cáo). */
export const moduleAccent = {
  vocabulary: palette["ai-module-vocabulary"],
  writing: palette["ai-module-writing"],
  speaking: palette["ai-module-speaking"],
  study: palette["ai-module-study"],
} as const;
