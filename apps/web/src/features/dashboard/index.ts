/**
 * Public API của features/dashboard (ACE Hub, trang chủ `/`). Giữ nguyên tên export mà app/routes.tsx đang dùng.
 * Mặc định tải lười sân khấu Three.js 3D; tự rơi về bản lite 2D khi không có WebGL, bật giảm chuyển động hoặc tiết kiệm dữ liệu.
 */
export { DashboardPage as DashboardRoute } from "./DashboardPage";
