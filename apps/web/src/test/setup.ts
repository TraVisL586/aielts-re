// Nạp cho mọi test (vitest.config.ts → setupFiles). Vitest không bật globals nên Testing Library không tự dọn DOM.
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// jsdom chưa cài window.scrollTo và báo "Not implemented" cho mỗi lần gọi; AppShell cuộn về đầu khi đổi trang.
if (typeof window !== "undefined") window.scrollTo = () => undefined;

afterEach(() => {
  cleanup();
  try {
    window.localStorage?.clear();
  } catch {
    // môi trường node (test kiến trúc) không có localStorage
  }
});
