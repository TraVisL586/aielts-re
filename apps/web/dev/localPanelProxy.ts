import type { Plugin } from "vite";

/**
 * Proxy hội đồng cục bộ cho môi trường phát triển.
 * Credential người dùng local nằm ở tiến trình Vite (IELTS_PANEL_PROXY_CREDENTIAL),
 * không vào bundle. Chỉ bật khi VITE_PANEL_LOCAL_AUTO_CONNECT=true và chỉ nhận request cùng origin từ loopback
 * tới đúng các đường dẫn hội đồng được liệt kê.
 */
const prefix = "/__ielts_local_panel";
const readable = /^\/(?:access|(?:single\/)?runs\/[\w-]+(?:\/result)?|task1-context\/(?:presets\/)?[\w-]+)$/;
const writable = /^\/(?:runs(?:\/from-single)?|single\/runs|task1-context(?:\/[\w-]+\/confirm)?)$/;

export function localPanelProxy(target: string): Plugin | false {
  const credential = process.env.IELTS_PANEL_PROXY_CREDENTIAL;
  if (
    process.env.VITE_PANEL_LOCAL_AUTO_CONNECT !== "true" ||
    !credential ||
    credential.length < 32 ||
    /[^!-~]/.test(credential) ||
    !/^http:\/\/127\.0\.0\.1:\d+$/.test(target)
  ) {
    return false;
  }

  return {
    name: "ielts-local-panel",
    config: () => ({
      server: {
        headers: { "Content-Security-Policy": "frame-ancestors 'none'" },
        proxy: {
          [prefix]: {
            target,
            changeOrigin: true,
            rewrite: (path) => `/api/v1/writing/panel${path.slice(prefix.length)}`,
            configure: (proxy) =>
              proxy.on("proxyReq", (request) => {
                request.setHeader("Authorization", `Bearer ${credential}`);
                request.removeHeader("Cookie");
              }),
          },
        },
      },
    }),
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (!request.url?.startsWith(prefix)) return next();
        const { host, origin } = request.headers;
        const port = server.config.server.port;
        const trustedHost = host === `127.0.0.1:${port}` || host === `localhost:${port}`;
        const loopback = ["127.0.0.1", "::ffff:127.0.0.1"].includes(request.socket.remoteAddress ?? "");
        const path = request.url.slice(prefix.length).split("?", 1)[0];
        const allowedPath = request.method === "GET" ? readable.test(path) : request.method === "POST" && writable.test(path);
        if (
          server.config.server.host !== "127.0.0.1" ||
          !loopback ||
          !trustedHost ||
          request.headers["sec-fetch-site"] !== "same-origin" ||
          request.headers["x-ielts-local-panel"] !== "1" ||
          (origin !== undefined && origin !== `http://${host}`) ||
          !allowedPath
        ) {
          response.writeHead(403, { "Content-Type": "application/json", "Cache-Control": "no-store" });
          response.end(
            JSON.stringify({ code: "LOCAL_PANEL_DENIED", detail: "Kết nối hội đồng local chỉ dùng trong phiên Writing trên máy này." }),
          );
          return;
        }
        next();
      });
    },
  };
}
