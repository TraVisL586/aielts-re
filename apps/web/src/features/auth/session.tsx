import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { Button } from "../../design-system";
import { ApiError, onSessionExpired } from "../../services/http";
import { requestUc10, reportingMessage } from "../../services/reportingService";
import type { PortalIdentity } from "../../types/reporting";

export type SessionStatus = "loading" | "guest" | "learner" | "teacher";
export type SessionRole = "learner" | "teacher";
export interface SessionIdentity {
  displayName: string;
  username?: string;
  actorId?: string;
}
export interface Session {
  status: SessionStatus;
  identity: SessionIdentity | null;
}

const GUEST: Session = { status: "guest", identity: null };
const LOADING: Session = { status: "loading", identity: null };
const SessionContext = createContext({
  session: GUEST,
  error: "",
  reload: () => {},
  update: (_identity: PortalIdentity | null) => {},
});

export function SessionProvider({ children, initial }: { children: ReactNode; initial?: Session }) {
  const [session, setSession] = useState(initial ?? LOADING);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (initial) return;
    const controller = new AbortController();
    requestUc10<PortalIdentity>("/auth/me", { signal: controller.signal, silentUnauthorized: true }).then(
      (identity) => {
        if (!controller.signal.aborted) update(identity);
      },
      (issue) => {
        if (controller.signal.aborted) return;
        setSession(GUEST);
        setError(issue instanceof ApiError && issue.status === 401 ? "" : reportingMessage(issue));
      },
    );
    return () => controller.abort();
  }, [attempt, initial]);

  useEffect(() => onSessionExpired(() => update(null)), []);

  function update(identity: PortalIdentity | null) {
    setError("");
    setSession(
      identity
        ? { status: identity.role, identity: { displayName: identity.display_name, actorId: identity.actor_id } }
        : GUEST,
    );
  }

  function reload() {
    setError("");
    setSession(LOADING);
    setAttempt((value) => value + 1);
  }

  return <SessionContext.Provider value={{ session, error, reload, update }}>{children}</SessionContext.Provider>;
}

export const useAccountSession = () => useContext(SessionContext);
export const useSession = () => useAccountSession().session;

export function safeNextPath(next: string | null | undefined, fallback = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || /[\\\s]/.test(next) || next.includes("://"))
    return fallback;
  try {
    const url = new URL(next, "https://aielts.invalid");
    return url.origin === "https://aielts.invalid" && url.pathname !== "/login" ? next : fallback;
  } catch {
    return fallback;
  }
}

export function loginHref(next: string, reason: "required" | "session-expired" = "required"): string {
  return `/login?next=${encodeURIComponent(safeNextPath(next))}&reason=${reason}`;
}

export function RequireRole({ role, children }: { role: SessionRole | "any"; children: ReactNode }) {
  const { session, error, reload } = useAccountSession();
  const location = useLocation();
  if (session.status === "loading") return <p role="status">Đang kiểm tra phiên…</p>;
  if (session.status === "guest" && error)
    return (
      <div>
        <p role="alert">{error}</p>
        <Button onClick={reload}>Thử lại</Button>
      </div>
    );
  if (session.status === "guest")
    return <Navigate to={loginHref(location.pathname + location.search + location.hash)} replace />;
  if (role !== "any" && session.status !== role) {
    return (
      <div role="alert">
        <h1>Trang này dành cho vai trò khác</h1>
        <p>
          {role === "teacher" ? "Hãy đăng nhập bằng tài khoản giáo viên." : "Hãy đăng nhập bằng tài khoản học viên."}
        </p>
        <Button to={session.status === "teacher" ? "/teacher" : "/"}>Về trang của bạn</Button>
      </div>
    );
  }
  return <>{children}</>;
}
