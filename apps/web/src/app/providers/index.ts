/**
 * Public API của app/ cho feature (luật `layering`: feature chỉ được import app/providers).
 */
export { useFocusMode, useShellVariant, type FocusOptions, type ShellVariant } from "./FocusModeProvider";
export type { RouteHandle } from "./routeHandle";
