import { ApiError, NETWORK_ERROR } from "./http";
import {
  localPanelHeaders,
  localPanelPath,
  PanelApiError,
  panelApiPath,
  panelHttp,
  setLocalPanelConnected,
  type PanelHostAdapter,
  type PanelTarget,
} from "./panelService";

const connectionTimeoutMs = 5000;
let owned: PanelHostAdapter | undefined;
let secret: string | null = null;

function deniedMessage(status: number) {
  return status === 401
    ? "Credential không hợp lệ."
    : status === 403
      ? "Quyền local bị từ chối hoặc đã thu hồi."
      : "Backend chưa sẵn sàng: kiểm tra cấu hình hội đồng và xác thực local.";
}

async function verifyAccess(target: PanelTarget, signal: AbortSignal) {
  let data: unknown;
  try {
    data = await panelHttp(target).get<unknown>(target.base + "/access", { headers: target.headers, signal });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.code === NETWORK_ERROR) throw new PanelApiError(error.message, 0, NETWORK_ERROR, null, error);
    throw new PanelApiError(deniedMessage(error.status), error.status, "CONNECTION_DENIED", null, error);
  }
  signal.throwIfAborted();
  if (!data || typeof data !== "object" || !("connected" in data) || data.connected !== true)
    throw new PanelApiError("Backend chưa xác nhận kết nối.");
}

export async function connectAccountPanel(signal: AbortSignal) {
  return withinConnectionDeadline(signal, async (checkSignal) => {
    const target = { base: panelApiPath, headers: {}, local: false };
    const mode = await panelHttp(target).get<{ configured?: boolean; auth_mode?: string }>(
      panelApiPath + "/capabilities",
      {
        signal: checkSignal,
        silentUnauthorized: true,
      },
    );
    if (!mode?.configured || mode.auth_mode !== "account-cookie") return false;
    try {
      await verifyAccess(target, checkSignal);
    } catch (error) {
      if (error instanceof PanelApiError && error.status === 403) return false;
      throw error;
    }
    return true;
  });
}

export const canConnectLocalPanel = () =>
  import.meta.env.DEV && import.meta.env.VITE_PANEL_LOCAL_AUTO_CONNECT === "true";

async function withinConnectionDeadline<T>(signal: AbortSignal, check: (signal: AbortSignal) => Promise<T>) {
  signal.throwIfAborted();
  const deadline = new AbortController();
  const checkSignal = AbortSignal.any([signal, deadline.signal]);
  const timer = window.setTimeout(() => deadline.abort(), connectionTimeoutMs);
  let onAbort: (() => void) | undefined;
  try {
    const aborted = new Promise<never>((_, reject) => {
      onAbort = () => reject(checkSignal.reason);
      checkSignal.addEventListener("abort", onAbort, { once: true });
    });
    return await Promise.race([aborted, check(checkSignal)]);
  } finally {
    window.clearTimeout(timer);
    if (onAbort) checkSignal.removeEventListener("abort", onAbort);
  }
}

function waitForRetry(delay: number, signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      window.clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = window.setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, delay);
    signal.addEventListener("abort", abort, { once: true });
  });
}

export async function connectLocalPanel(signal: AbortSignal): Promise<void> {
  await withinConnectionDeadline(signal, async (checkSignal) => {
    const delays = [0, 350, 750, 1500, 2000];
    for (const [index, delay] of delays.entries()) {
      if (delay) await waitForRetry(delay, checkSignal);
      try {
        await verifyAccess({ base: localPanelPath, headers: localPanelHeaders, local: true }, checkSignal);
        return;
      } catch (error) {
        checkSignal.throwIfAborted();
        const retryable =
          error instanceof TypeError ||
          (error instanceof PanelApiError && (error.status >= 500 || error.code === NETWORK_ERROR));
        if (!retryable || index === delays.length - 1) throw error;
      }
    }
  });
  signal.throwIfAborted();
  if (!window.ieltsPanelHost) setLocalPanelConnected(true);
}

function verifyPanelCredential(value: string, signal: AbortSignal) {
  return verifyAccess({ base: panelApiPath, headers: { Authorization: `Bearer ${value}` }, local: false }, signal);
}

export function checkPanelHostCredential(
  credential: ReturnType<PanelHostAdapter["getCredential"]>,
  verify: boolean,
  signal: AbortSignal,
) {
  return withinConnectionDeadline(signal, async (checkSignal) => {
    const value = await credential;
    checkSignal.throwIfAborted();
    if (!value?.trim()) return false;
    if (verify) await verifyPanelCredential(value, checkSignal);
    return true;
  });
}

export async function connectPanelCredential(value: string, signal: AbortSignal): Promise<void> {
  if (window.ieltsPanelHost && window.ieltsPanelHost !== owned)
    throw new PanelApiError("Host hiện tại đang quản lý kết nối.");
  await withinConnectionDeadline(signal, (checkSignal) => verifyPanelCredential(value, checkSignal));
  signal.throwIfAborted();
  // Another host may have arrived while verification was in flight.
  if (window.ieltsPanelHost && window.ieltsPanelHost !== owned)
    throw new PanelApiError("Host hiện tại đang quản lý kết nối.");
  secret = value;
  owned = {
    getCredential: (s) => {
      s.throwIfAborted();
      return secret;
    },
  };
  window.ieltsPanelHost = owned;
  window.dispatchEvent(new Event("ielts-panel-host-change"));
}

export function disconnectPanelCredential(notify = true) {
  const wasOwned = owned && window.ieltsPanelHost === owned;
  secret = null;
  if (wasOwned) delete window.ieltsPanelHost;
  owned = undefined;
  if (wasOwned && notify) window.dispatchEvent(new Event("ielts-panel-host-change"));
}

export const ownsPanelCredential = () => Boolean(owned && window.ieltsPanelHost === owned);
