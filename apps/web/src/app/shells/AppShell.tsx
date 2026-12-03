import { useEffect } from "react";
import { Outlet, useLocation, useMatches, useNavigate, useNavigationType } from "react-router-dom";
import { compliance, useMotion } from "../../design-system";
import { loginHref } from "../../features/auth";
import { ReportChatProvider } from "../../features/reporting";
import { onSessionExpired } from "../../services/http";
import { ShellVariantProvider, useFocusMode, type ShellVariant } from "../providers/FocusModeProvider";
import { isRouteHandle, type RouteHandle } from "../providers/routeHandle";
import styles from "./AppShell.module.css";
import { FocusBar } from "./FocusBar";
import { TopGlassNav } from "./TopGlassNav";

const DEFAULT_HANDLE: RouteHandle = { shell: "workspace" };

function useRouteHandle(): RouteHandle {
  const matches = useMatches();
  for (let i = matches.length - 1; i >= 0; i -= 1) {
    const handle = matches[i].handle;
    if (isRouteHandle(handle)) return handle;
  }
  return DEFAULT_HANDLE;
}

/**
 * Shell duy nhất cho cả học viên và giáo viên (src/app/README.md "Hợp đồng shell").
 * Vẽ nền spatial, nav, footer tuân thủ; feature chỉ vẽ nội dung trong <main>.
 */
export function AppShell() {
  const handle = useRouteHandle();
  const focus = useFocusMode();
  const { reduced } = useMotion();
  const navigate = useNavigate();
  const location = useLocation();

  const variant: ShellVariant = focus.active ? "focus" : handle.shell;
  const audience = handle.audience ?? "learner";

  // Sang trang khác thì về đầu trang: router không tự reset cuộn, nên phòng viết mở ra đang ở cuối danh sách đề.
  // Bỏ qua khi quay lại/tiến tới (trình duyệt tự khôi phục vị trí), khi có #anchor, và khi chỉ đổi query (bộ lọc).
  const navigationType = useNavigationType();
  useEffect(() => {
    if (navigationType === "POP" || location.hash) return;
    try {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    } catch {
      /* môi trường không hỗ trợ cuộn (jsdom) */
    }
    // Chỉ chạy khi đổi đường dẫn, không chạy khi đổi query hay kiểu điều hướng.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  // Phiên hết hạn (401 từ services/http.ts) → /login giữ lại trang đang mở.
  useEffect(
    () =>
      onSessionExpired(() => {
        if (location.pathname === "/login") return;
        navigate(loginHref(location.pathname + location.search, "session-expired"), { replace: true });
      }),
    [navigate, location.pathname, location.search],
  );

  // Esc = Thoát focus (không chặn Esc của dialog/sheet đang mở).
  const exitTarget = focus.active ? focus.requestExit : handle.shell === "focus" ? handle.exitTo : undefined;
  useEffect(() => {
    if (!exitTarget) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
      if (typeof exitTarget === "function") exitTarget();
      else navigate(exitTarget);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [exitTarget, navigate]);

  const onExit =
    typeof exitTarget === "function" ? exitTarget : exitTarget ? () => navigate(exitTarget as string) : undefined;

  return (
    <ShellVariantProvider value={variant}>
      <a href="#main" className="ds-skip-link">
        Bỏ qua tới nội dung chính
      </a>
      <div
        className={`ds-spatial ds-spatial-pad ${styles.shell}`}
        data-variant={variant}
        data-audience={audience}
        data-lite={reduced ? "true" : undefined}
      >
        <ReportChatProvider>
          {variant === "focus" ? (
            <FocusBar title={focus.title} onExit={onExit} />
          ) : (
            <TopGlassNav audience={audience} placement={variant === "immersive" ? "floating" : "sticky"} />
          )}

          <main id="main" tabIndex={-1} className={styles.main} data-variant={variant}>
            <Outlet />
          </main>

          {variant === "workspace" ? (
            <footer className={styles.footer}>
              <p>{compliance.BRAND_DISCLAIMER}</p>
            </footer>
          ) : null}
        </ReportChatProvider>
      </div>
    </ShellVariantProvider>
  );
}
