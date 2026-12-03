import type { createBrowserRouter, To } from "react-router-dom";

type AppRouter = ReturnType<typeof createBrowserRouter>;
type NavigateOptions = Parameters<AppRouter["navigate"]>[1];

/**
 * Có nên chạy chuyển trang (View Transitions API) cho lần điều hướng này không.
 * Chỉ khi đổi pathname: đổi query (?tab=, bộ lọc, ô tìm kiếm) hay hash thì không, để gõ phím không làm cả trang nhấp nháy.
 * Lời gọi tự đặt `viewTransition` (true/false) luôn được tôn trọng.
 */
export function shouldTransition(to: To | null, currentHref: string, options?: NavigateOptions): boolean {
  if (options && "viewTransition" in options && options.viewTransition !== undefined) {
    return Boolean(options.viewTransition);
  }
  if (to === null) return false;
  const current = new URL(currentHref);
  let targetPath: string;
  if (typeof to === "string") {
    targetPath = new URL(to, current).pathname;
  } else {
    targetPath = to.pathname ? new URL(to.pathname, current).pathname : current.pathname;
  }
  return targetPath !== current.pathname;
}

/**
 * Bật chuyển trang cho mọi điều hướng trong app (Link, NavLink, useNavigate, Button `to`) mà feature không phải
 * thêm prop. React Router tự bỏ qua khi trình duyệt chưa hỗ trợ `document.startViewTransition`; hiệu ứng và bản
 * giảm chuyển động nằm ở design-system/base/motion.css.
 */
export function enablePageTransitions(router: AppRouter): AppRouter {
  const navigate = router.navigate.bind(router) as (to: To | number | null, options?: NavigateOptions) => Promise<void>;
  router.navigate = ((to: To | number | null, options?: NavigateOptions) => {
    if (typeof to === "number") return navigate(to);
    if (!shouldTransition(to, window.location.href, options)) return navigate(to, options);
    return navigate(to, { ...options, viewTransition: true });
  }) as AppRouter["navigate"];
  return router;
}
