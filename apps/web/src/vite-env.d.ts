/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_DEMO_DATA?: "true" | "false";
  /** Chỉ có hiệu lực khi `vite dev`: giả lập phiên trong lúc features/auth còn là stub. */
  readonly VITE_DEV_SESSION_ROLE?: "learner" | "teacher" | "";
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
