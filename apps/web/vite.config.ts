import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { localPanelProxy } from "./dev/localPanelProxy";

// Chỉ integrator sửa file này (AGENTS.md §4).
// `three` luôn nằm trong chunk riêng và chỉ được import từ features/dashboard (ADR 0006),
// nên người không mở Hub 3D sẽ không phải tải nó.

// .env nằm ở gốc repo (dùng chung với API), không phải apps/web.
const ENV_DIR = "../..";
const DEFAULT_API_TARGET = "http://127.0.0.1:8000";

/**
 * Khi phát triển, web gọi API cùng origin qua proxy `/api` (để trống VITE_API_BASE_URL), giống bố cục
 * deploy sau reverse proxy. Nhờ vậy cookie phiên (UC10) và cookie thiết bị khách đi kèm mà không cần mở CORS
 * có credentials cho mọi origin. Đích proxy đọc từ IELTS_API_PROXY_TARGET (không có tiền tố VITE_, không lộ ra bundle).
 */
function apiProxyTarget(mode: string): string {
  const fromFile = loadEnv(mode, ENV_DIR, "").IELTS_API_PROXY_TARGET;
  const target = process.env.IELTS_API_PROXY_TARGET || fromFile || DEFAULT_API_TARGET;
  const url = new URL(target);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("IELTS_API_PROXY_TARGET phải là URL http(s), ví dụ http://127.0.0.1:8000");
  }
  return url.origin;
}

function preloadSelfHostedFonts(): Plugin {
  let base = "/";
  return {
    name: "preload-self-hosted-fonts",
    configResolved(resolved) {
      base = resolved.base.endsWith("/") ? resolved.base : `${resolved.base}/`;
    },
    transformIndexHtml: {
      order: "post",
      handler(_html, ctx) {
        if (!ctx.bundle) return undefined;
        return Object.values(ctx.bundle)
          .filter(
            (entry) =>
              entry.type === "asset" &&
              /^assets\/(?:inter|plus-jakarta-sans)-(?:vietnamese|latin)-wght-normal-[^/]+\.woff2$/.test(
                entry.fileName,
              ),
          )
          .map((entry) => ({
            tag: "link",
            attrs: {
              rel: "preload",
              as: "font",
              type: "font/woff2",
              crossorigin: true,
              href: `${base}${entry.fileName}`,
            },
            injectTo: "head" as const,
          }));
      },
    },
  };
}

export default defineConfig(({ command, mode }) => ({
  // Proxy hội đồng local (UC07): chỉ khi chạy dev và đã bật VITE_PANEL_LOCAL_AUTO_CONNECT (scripts/dev.mjs).
  plugins: [react(), command === "serve" && localPanelProxy(apiProxyTarget(mode)), preloadSelfHostedFonts()],
  envDir: ENV_DIR,
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: {
      "/api/v1/speaking/live": { target: apiProxyTarget(mode), ws: true, changeOrigin: false },
      "/api": { target: apiProxyTarget(mode), changeOrigin: false },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/three/")) return "three";
          return undefined;
        },
      },
    },
  },
}));
