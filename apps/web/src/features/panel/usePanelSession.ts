import { useCallback, useEffect, useState } from "react";
import { useSession } from "../auth";
import {
  canConnectLocalPanel,
  checkPanelHostCredential,
  connectAccountPanel,
  connectLocalPanel,
} from "../../services/panelConnection";
import { setAccountPanelConnected, setLocalPanelConnected, usesLocalPanel } from "../../services/panelService";

export type PanelConnectionStatus = "missing" | "checking" | "connected" | "unavailable";

/** Khoảng chờ giữa các lần tự kết nối lại: 1s, 2s, 4s, 8s rồi giữ 15s. */
export const PANEL_RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 15000] as const;
/** Sau ngần này lần thất bại liên tiếp mới báo cho người học (vẫn tiếp tục tự thử lại). */
export const PANEL_NOTICE_AFTER_FAILURES = 3;

/**
 * Kết nối hội đồng UC07 cho phòng Writing. Hội đồng là đường chấm mặc định:
 * - Có host cấp credential (window.ieltsPanelHost) hoặc dev bật VITE_PANEL_LOCAL_AUTO_CONNECT → hội đồng "được kỳ vọng".
 *   Khi đó mọi lỗi kết nối được tự thử lại vô thời hạn; bài không bao giờ rơi sang chấm thường UC02.
 * - Không có cấu hình hội đồng nào → "missing": môi trường này chỉ có chấm thường.
 * Credential không bao giờ vào state của trang.
 */
export function usePanelSession() {
  const account = useSession();
  const actorId = account.status === "learner" ? account.identity?.actorId : undefined;
  const [status, setStatus] = useState<PanelConnectionStatus>("missing");
  const [failures, setFailures] = useState(0);
  const [check, setCheck] = useState(0);

  useEffect(() => {
    let session: AbortController | undefined;
    let retryTimer: number | undefined;
    let attempt = 0;

    const prepare = (verifyHost: boolean) => {
      session?.abort();
      window.clearTimeout(retryTimer);
      setLocalPanelConnected(false);
      const controller = new AbortController();
      session = controller;
      const { signal } = controller;
      const settle = (connected: boolean) => {
        if (signal.aborted) return;
        if (connected) {
          attempt = 0;
          setFailures(0);
          setStatus("connected");
          return;
        }
        // Lỗi tạm (backend đang khởi động, mạng chập chờn…): giữ trạng thái chờ và tự thử lại.
        setStatus("unavailable");
        setFailures((value) => value + 1);
        const delay = PANEL_RETRY_DELAYS_MS[Math.min(attempt, PANEL_RETRY_DELAYS_MS.length - 1)];
        attempt += 1;
        retryTimer = window.setTimeout(() => prepare(true), delay);
      };
      setAccountPanelConnected(false);
      if (actorId) {
        setStatus("checking");
        connectAccountPanel(signal)
          .then((connected) => {
            if (signal.aborted) return;
            if (!connected) {
              setFailures(0);
              setStatus("missing");
              return;
            }
            setAccountPanelConnected(true);
            settle(true);
          })
          .catch(() => settle(false));
        return;
      }
      const host = window.ieltsPanelHost;
      if (!host) {
        if (!canConnectLocalPanel()) {
          setStatus("missing");
          return;
        }
        setStatus("checking");
        connectLocalPanel(signal)
          .then(() => settle(usesLocalPanel()))
          .catch(() => settle(false));
        return;
      }
      try {
        const credential = host.getCredential(signal);
        if (!verifyHost && (typeof credential === "string" || credential === null)) {
          settle(Boolean(credential?.trim()));
          return;
        }
        setStatus("checking");
        checkPanelHostCredential(credential, verifyHost, signal)
          .then(settle)
          .catch(() => settle(false));
      } catch {
        settle(false);
      }
    };

    const onHostChange = () => {
      attempt = 0;
      setFailures(0);
      prepare(false);
    };
    const onOnline = () => {
      attempt = 0;
      prepare(true);
    };
    prepare(check > 0);
    window.addEventListener("ielts-panel-host-change", onHostChange);
    window.addEventListener("online", onOnline);
    return () => {
      session?.abort();
      window.clearTimeout(retryTimer);
      setLocalPanelConnected(false);
      window.removeEventListener("ielts-panel-host-change", onHostChange);
      window.removeEventListener("online", onOnline);
      setAccountPanelConnected(false);
    };
  }, [actorId, check]);

  const retry = useCallback(() => setCheck((value) => value + 1), []);
  const expected = status !== "missing";
  return {
    status,
    connected: status === "connected",
    /** Môi trường có cấu hình hội đồng: bài chỉ được chấm qua hội đồng, không rơi về UC02. */
    expected,
    /** Lỗi kéo dài: báo người học, vẫn tiếp tục tự thử lại. */
    struggling: expected && status !== "connected" && failures >= PANEL_NOTICE_AFTER_FAILURES,
    retry,
  };
}
