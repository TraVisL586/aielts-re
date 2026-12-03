import { CheckCircle2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Mascot, useMascotPhase, type AceGaze, type MascotState } from "../../brand";
import {
  Button,
  ClayButton,
  Field,
  GlassSurface,
  Input,
  PageHeader,
  SegmentedControl,
  Sheet,
  compliance,
  useMotion,
  type MotionPreference,
} from "../../design-system";
import { reportingMessage, requestUc10 } from "../../services/reportingService";
import type { PortalIdentity } from "../../types/reporting";
import { clearClientLearningStorage } from "./clearClientLearningStorage";
import { LearningErasure } from "./LearningErasure";
import { safeNextPath, useAccountSession } from "./session";
import styles from "./AccountPages.module.css";

function postAccount<T>(endpoint: string, body?: object, signal?: AbortSignal) {
  return requestUc10<T>("/auth/" + endpoint, {
    method: "POST",
    body,
    signal,
    silentUnauthorized: endpoint === "login" || endpoint === "register",
  });
}

const LOGIN_MASCOT_MAP: Partial<Record<"welcome" | "thinking" | "error" | "created" | "cover", MascotState>> = {
  welcome: "idle",
  thinking: "thinking",
  error: "error",
  created: "celebrate",
  cover: "static",
};

const MOTION_OPTIONS: ReadonlyArray<{ value: MotionPreference; label: string }> = [
  { value: "system", label: "Theo hệ thống" },
  { value: "reduce", label: "Giảm" },
  { value: "full", label: "Đầy đủ" },
];

type LoginFocusedField = "display_name" | "username" | "password" | null;

const LOGIN_BENEFITS = [
  "Chấm Writing & Speaking có đối chiếu dẫn chứng trực tiếp từ bài làm.",
  "Lưu sổ tay và ôn từ vựng ngắt quãng SM-2 theo chính ngữ cảnh bạn viết.",
  "Theo dõi lộ trình tuần và lịch sử điểm đã công bố trên một tài khoản.",
] as const;

export function LoginRoute() {
  const { session, update } = useAccountSession();
  const [params, setParams] = useSearchParams();
  const register = params.get("auth") === "register" || params.get("mode") === "register";
  const [username, setUsername] = useState("");
  const [focusedField, setFocusedField] = useState<LoginFocusedField>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  const mascotState = useMascotPhase(
    LOGIN_MASCOT_MAP,
    busy ? "thinking" : error ? "error" : focusedField === "password" ? "cover" : notice ? "created" : "welcome",
    notice || (error ? "err" : "login"),
  );
  const aceGaze: AceGaze =
    focusedField === "password"
      ? "cover"
      : focusedField === "display_name"
        ? "look-top"
        : focusedField === "username"
          ? "look-mid"
          : "center";

  function switchMode(registering: boolean) {
    const next = new URLSearchParams(params);
    if (registering) {
      next.set("auth", "register");
      next.delete("mode");
    } else {
      next.delete("auth");
      next.delete("mode");
    }
    setError("");
    setNotice("");
    setFocusedField(null);
    setParams(next, { replace: true });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const body = { username: username.trim(), password: String(data.get("password") ?? "") };
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (register) {
        await postAccount(
          "register",
          { ...body, display_name: String(data.get("display_name") ?? "").trim() },
          controller.signal,
        );
        if (!controller.signal.aborted) {
          switchMode(false);
          setNotice("Đã tạo tài khoản. Hãy đăng nhập để tiếp tục.");
        }
      } else {
        const identity = await postAccount<PortalIdentity>("login", body, controller.signal);
        if (!controller.signal.aborted) update(identity);
      }
      form.reset();
    } catch (problem) {
      if (!controller.signal.aborted) setError(reportingMessage(problem));
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  if (session.status === "teacher") return <Navigate to="/teacher" replace />;
  if (session.status === "learner") {
    const next = safeNextPath(params.get("next"));
    return <Navigate to={/^\/teacher(?:[/?#]|$)/i.test(next) ? "/reports" : next} replace />;
  }

  return (
    <div className={styles.login}>
      <GlassSurface as="aside" tier="panel" padding="lg" radius="xl" className={styles.welcome}>
        <Mascot state={mascotState} gaze={aceGaze} size={160} decorative className={styles.welcomeMascot} />
        <h2 className={styles.welcomeTitle}>Học IELTS cùng ACE</h2>
        <ul className={styles.benefits}>
          {LOGIN_BENEFITS.map((benefit) => (
            <li key={benefit}>
              <CheckCircle2 size={17} aria-hidden="true" className={styles.benefitIcon} />
              <span>{benefit}</span>
            </li>
          ))}
        </ul>
      </GlassSurface>
      <GlassSurface as="section" tier="card" padding="lg" radius="lg" className={styles.card}>
        <h1>{register ? "Đăng ký học viên" : "Đăng nhập"}</h1>
        {params.get("reason") === "session-expired" && <p role="status">Phiên đã hết hạn. Hãy đăng nhập lại.</p>}
        {notice && <p role="status">{notice}</p>}
        {session.status === "loading" ? (
          <p role="status">Đang kiểm tra phiên…</p>
        ) : (
          <>
            <form
              key={String(register)}
              className={styles.form}
              onSubmit={submit}
              onBlur={(event) => {
                if (!(event.relatedTarget instanceof HTMLInputElement)) {
                  setFocusedField(null);
                }
              }}
            >
              {register && (
                <Field label="Tên hiển thị" required>
                  <Input
                    name="display_name"
                    autoComplete="name"
                    maxLength={128}
                    onFocus={() => setFocusedField("display_name")}
                  />
                </Field>
              )}
              <Field label="Tên đăng nhập" required>
                <Input
                  name="username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  onFocus={() => setFocusedField("username")}
                  autoComplete="username"
                  maxLength={128}
                />
              </Field>
              <Field label="Mật khẩu" required hint={register ? "Dùng ít nhất 12 ký tự." : undefined}>
                <Input
                  name="password"
                  type="password"
                  onFocus={() => setFocusedField("password")}
                  autoComplete={register ? "new-password" : "current-password"}
                  minLength={register ? 12 : undefined}
                  maxLength={256}
                />
              </Field>
              {error && <p role="alert">{error}</p>}
              <ClayButton type="submit" tone={register ? "coral" : "primary"} loading={busy}>
                {register ? "Tạo tài khoản" : "Đăng nhập"}
              </ClayButton>
            </form>
            <Button variant="ghost" disabled={busy} onClick={() => switchMode(!register)}>
              {register ? "Quay lại đăng nhập" : "Đăng ký học viên"}
            </Button>
          </>
        )}
        <p className={styles.disclaimer}>{compliance.BRAND_DISCLAIMER}</p>
      </GlassSurface>
    </div>
  );
}

export function AccountMenu() {
  const { session, update } = useAccountSession();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function logout() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await postAccount("logout");
      await clearClientLearningStorage();
      setOpen(false);
      update(null);
      navigate("/login", { replace: true });
    } catch (problem) {
      setError(reportingMessage(problem));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className={styles.menuButton}
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        {session.identity?.displayName ?? "Tài khoản"}
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} side="right" title="Tài khoản">
        <div className={styles.form}>
          <strong>{session.identity?.displayName}</strong>
          <Button
            onClick={() => {
              setOpen(false);
              navigate("/account");
            }}
          >
            Cài đặt tài khoản
          </Button>
          <Button variant="ghost" onClick={logout} disabled={busy}>
            Đăng xuất
          </Button>
          {error && <p role="alert">{error}</p>}
        </div>
      </Sheet>
    </>
  );
}

export function AccountRoute() {
  const { session, update } = useAccountSession();
  const { preference, reduced, setUserPreference } = useMotion();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function change(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const password = String(data.get("new_password") ?? "");
    if (password !== data.get("confirmation")) {
      setError("Mật khẩu xác nhận chưa khớp.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await postAccount("change-password", {
        current_password: String(data.get("current_password")),
        new_password: password,
      });
      update(null);
    } catch (problem) {
      setError(reportingMessage(problem));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.account}>
      <PageHeader title="Tài khoản" />
      <div className={styles.accountGrid}>
        <GlassSurface as="section" tier="solid" padding="lg" radius="lg">
          <h2>Hồ sơ</h2>
          <p>
            {session.identity?.displayName} · {session.status === "teacher" ? "Giáo viên" : "Học viên"}
          </p>
        </GlassSurface>
        <GlassSurface as="section" tier="solid" padding="lg" radius="lg" aria-labelledby="account-motion-heading">
          <div className={styles.form}>
            <h2 id="account-motion-heading">Hiệu ứng chuyển động</h2>
            <p className={styles.muted}>Điều chỉnh chuyển trang, hiệu ứng Hub và mascot ACE trên thiết bị này.</p>
            <SegmentedControl
              label="Hiệu ứng chuyển động"
              options={MOTION_OPTIONS}
              value={preference}
              onChange={setUserPreference}
            />
            <p className={styles.muted} role="status">
              {preference === "reduce"
                ? "Đang giảm chuyển động: Hub dùng bản nhẹ 2D và chuyển trang chỉ mờ dần."
                : preference === "full"
                  ? "Đang bật đầy đủ hiệu ứng."
                  : reduced
                    ? "Theo hệ thống: hiện đang giảm chuyển động."
                    : "Theo hệ thống: hiện đang bật đầy đủ hiệu ứng."}
            </p>
          </div>
        </GlassSurface>
        <GlassSurface as="section" tier="solid" padding="lg" radius="lg">
          <h2>Đổi mật khẩu</h2>
          <form className={styles.form} onSubmit={change}>
            <Field label="Mật khẩu hiện tại" required>
              <Input name="current_password" type="password" maxLength={256} autoComplete="current-password" />
            </Field>
            <Field label="Mật khẩu mới" required hint="Dùng ít nhất 12 ký tự. Các phiên hiện tại sẽ kết thúc.">
              <Input name="new_password" type="password" minLength={12} maxLength={256} autoComplete="new-password" />
            </Field>
            <Field label="Xác nhận mật khẩu mới" required>
              <Input name="confirmation" type="password" minLength={12} maxLength={256} autoComplete="new-password" />
            </Field>
            {error && <p role="alert">{error}</p>}
            <ClayButton type="submit" loading={busy}>
              Lưu mật khẩu mới
            </ClayButton>
          </form>
        </GlassSurface>
        {session.status === "learner" && <LearningErasure key={session.identity?.actorId} />}
      </div>
    </div>
  );
}
