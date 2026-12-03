import { palette } from "./palette";

/**
 * Bảng màu SVG của ACE 2D (brand/AceFigure), giữ nguyên sắc độ của tài sản nhận diện
 * trong `public/assets/branding/aielts-mascot.svg` và tái sử dụng token từ palette gốc khi trùng.
 */
export const acePalette = {
  white: palette["ai-white"],
  shadow: palette["ai-navy-900"],
  visorTopHighlight: palette["ai-blue-400"],
  bodyPearl: "#F1F7FF",
  bodySky: "#48A7FF",
  bodyAzure: "#0E7CF8",
  bodyCobalt: "#0348E2",
  rimCyan: "#5FD5FF",
  rimBlue: "#1AAEFF",
  strokeTop: "#B9D4FF",
  strokeMid: "#1E88FE",
  strokeBottom: "#023CC9",
  collar: "#042FBF",
  chevron: "#0C47D6",
  helmetSoft: "#F5F9FF",
  helmetShade: "#D7E6FE",
  helmetRim: "#A6C4FC",
  helmetStroke: "#9CC0FB",
  visorTop: "#0E3474",
  visorMid: "#092356",
  visorDeep: "#06193E",
  visorStroke: "#2563EB",
  visorGlow: "#1BE1FF",
  earTop: "#5CE1FF",
  earMid: "#148DFF",
  earDeep: "#0556EA",
  earBottom: "#0236BC",
  earStroke: "#083CC2",
  earHighlight: "#C5F7FF",
  antennaStem: "#0A54E3",
  orbCore: "#8BF5FF",
  orbMid: "#18DCFF",
  orbOuter: "#0577F4",
  orbStroke: "#074AD9",
} as const;
