import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { cx } from "../../internal/cx";
import styles from "./GlassSurface.module.css";

export type GlassTier = "chrome" | "card" | "panel" | "solid";

export interface GlassSurfaceProps extends ComponentPropsWithoutRef<"div"> {
  /** chrome chỉ dùng trong shell/dock/đầu sheet; nội dung dày (editor, bảng, transcript) dùng solid. */
  tier?: GlassTier;
  radius?: "md" | "lg" | "xl" | "pill";
  padding?: "none" | "sm" | "md" | "lg";
  as?: "div" | "section" | "article" | "aside" | "header" | "footer" | "nav";
}

const tierClass: Record<GlassTier, string> = {
  chrome: "lg-chrome",
  card: "lg-card",
  panel: "lg-panel",
  solid: styles.solid,
};

export const GlassSurface = forwardRef<HTMLDivElement, GlassSurfaceProps>(function GlassSurface(
  { tier = "panel", radius = "lg", padding = "md", as: Tag = "div", className, ...rest },
  ref,
) {
  return (
    <Tag
      ref={ref as never}
      data-tier={tier}
      className={cx(tierClass[tier], styles.surface, styles[`r-${radius}`], styles[`p-${padding}`], className)}
      {...rest}
    />
  );
});
