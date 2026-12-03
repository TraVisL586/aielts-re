/**
 * Public API của Design System. Feature và app chỉ import từ đây (hoặc từ content/compliance).
 * CSS toàn cục (token, base, surface) được nạp một lần trong main.tsx qua design-system/index.css.
 * Hợp đồng props: docs/design-system/components.md.
 */

// Primitive
export { GlassSurface, type GlassSurfaceProps, type GlassTier } from "./primitives/GlassSurface/GlassSurface";
export { Button, type ButtonProps, type ButtonVariant } from "./primitives/Button/Button";
export { ClayButton, type ClayButtonProps } from "./primitives/ClayButton/ClayButton";
export { IconButton, type IconButtonProps } from "./primitives/IconButton/IconButton";
export { Field, Input, Select, Textarea, type FieldProps, type TextareaProps } from "./primitives/Field/Field";
export { Chip, ChoiceChip, type ChipProps, type ChoiceChipProps } from "./primitives/ChoiceChip/ChoiceChip";
export { Tabs, tabId, tabPanelId, type TabItem, type TabsProps } from "./primitives/Tabs/Tabs";
export {
  SegmentedControl,
  type SegmentOption,
  type SegmentedControlProps,
} from "./primitives/SegmentedControl/SegmentedControl";
export { ConfirmDialog, Dialog, type ConfirmDialogProps, type DialogProps } from "./primitives/Dialog/Dialog";
export { Sheet, type SheetProps } from "./primitives/Sheet/Sheet";
export { StatusBadge, type StatusBadgeProps } from "./primitives/StatusBadge/StatusBadge";
export {
  EstimateLabel,
  EstimateNotice,
  PendingReviewNotice,
  type EstimateKind,
  type EstimateLabelProps,
} from "./primitives/Estimate/Estimate";
export {
  DemoDataNotice,
  hasLicense,
  NotImplemented,
  SourceAttribution,
  type NotImplementedProps,
  type SourceAttributionProps,
} from "./primitives/Notices/Notices";
export { ProgressBar, type ProgressBarProps } from "./primitives/Progress/ProgressBar";
export { Toast, type ToastAction, type ToastProps } from "./primitives/Toast/Toast";

// Layout
export { PageHeader, type PageHeaderProps } from "./layout/PageHeader/PageHeader";
export {
  clearWorkspaceScrollPositions,
  WorkspaceScroll,
  type WorkspaceScrollProps,
} from "./layout/WorkspaceScroll/WorkspaceScroll";

// Pattern
export {
  EmptyState,
  ErrorState,
  LoadingState,
  type EmptyStateProps,
  type ErrorStateProps,
  type LoadingLayout,
  type LoadingStateProps,
} from "./patterns/States/States";

// Pattern (docs/design-system/components.md, mục Pattern)
export {
  AgentProgress,
  type AgentProgressProps,
  type AgentStep,
  type AgentStepStatus,
} from "./patterns/AgentProgress/AgentProgress";
export {
  CriterionScore,
  ResultFlags,
  ResultHeader,
  type CriterionScoreProps,
  type ResultFlagsProps,
  type ResultHeaderProps,
} from "./patterns/Result/Result";
export {
  EvidenceHighlight,
  EvidenceQuote,
  normalizeSpans,
  type EvidenceHighlightProps,
  type EvidenceQuoteProps,
  type HighlightSpan,
} from "./patterns/Evidence/Evidence";

// Motion
export {
  MotionProvider,
  useInitialStagger,
  useMotion,
  useSettle,
  type MotionPreference,
} from "./motion/MotionProvider";

// Nội dung tuân thủ
export { compliance, FLAG_LABELS, formatBand, guestTrialRemaining, type AssessmentFlag } from "./content/compliance";

// Kiểu dùng chung
export type { Size, Tone } from "./internal/cx";
