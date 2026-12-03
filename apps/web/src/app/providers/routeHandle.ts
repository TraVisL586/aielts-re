import type { ShellVariant } from "./FocusModeProvider";

/** Khai báo trong `handle` của từng route ở app/routes.tsx; shell đọc để chọn nền, nav và lối thoát. */
export interface RouteHandle {
  shell: ShellVariant;
  /** Nav giáo viên hay học viên/khách. Mặc định "learner". */
  audience?: "learner" | "teacher";
  /** Nút "Thoát" trên FocusBar khi route mặc định là focus (ví dụ /writing/:roomId → /writing). */
  exitTo?: string;
}

export function isRouteHandle(value: unknown): value is RouteHandle {
  return typeof value === "object" && value !== null && "shell" in value;
}
