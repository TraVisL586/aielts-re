import { useEffect, useRef, useState } from "react";
import styles from "./AceTerminalHud.module.css";

/** Nhịp HUD ACE: mở nhanh khi rê chuột, gõ gọn, và giữ câu hiển thị sau khi rời chuột khỏi mascot. */
export const HUD_TIMING = {
  dwellOpenMs: 120,
  dwellCycleMs: 280,
  typeIntervalMs: 10,
  charsPerTick: 2,
} as const;

export interface AceTerminalHudProps {
  /** Người dùng đang rê chuột/focus vào ACE. */
  engaged: boolean;
  /** Đổi giá trị = mở ngay câu kế tiếp (bấm hoặc Enter vào ACE), không chờ dwell. */
  advanceKey: number;
  prompts: readonly string[];
  /** Câu tự giới thiệu cho lần đầu trên thiết bị; null nếu đã giới thiệu. */
  intro: string | null;
  onIntroduced: () => void;
  reduced: boolean;
  /** Báo cho trang biết HUD đang gõ (để ACE chuyển sang state speaking). */
  onTypingChange?: (typing: boolean) => void;
}

/** Câu nhắc `> …` hiện trên đầu ACE, gõ nhanh và giữ nguyên sau khi rời chuột khỏi ACE. */
export function AceTerminalHud({
  engaged,
  advanceKey,
  prompts,
  intro,
  onIntroduced,
  reduced,
  onTypingChange,
}: AceTerminalHudProps) {
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState("");
  const [typed, setTyped] = useState(0);
  const nextIndex = useRef(0);
  const introRef = useRef(intro);
  introRef.current = intro;
  const onIntroducedRef = useRef(onIntroduced);
  onIntroducedRef.current = onIntroduced;
  const leftAfterShowRef = useRef(false);

  const showNext = useRef(() => undefined as void);
  showNext.current = () => {
    let next: string;
    if (introRef.current) {
      next = introRef.current;
      onIntroducedRef.current();
    } else {
      next = prompts[nextIndex.current % Math.max(1, prompts.length)] ?? "";
      nextIndex.current += 1;
    }
    setMessage(next);
    setTyped(reduced ? next.length : 0);
    setVisible(true);
  };

  // Rê chuột/focus: mở nhanh (120ms); khi rời khỏi ACE giữ nguyên câu đã hiện và đổi sang câu kế khi rê lại (280ms).
  useEffect(() => {
    if (!engaged) {
      if (visible) leftAfterShowRef.current = true;
      return undefined;
    }

    if (visible && !leftAfterShowRef.current) {
      return undefined;
    }

    const delay = visible ? HUD_TIMING.dwellCycleMs : HUD_TIMING.dwellOpenMs;
    const timer = window.setTimeout(() => {
      leftAfterShowRef.current = false;
      showNext.current();
    }, delay);

    return () => window.clearTimeout(timer);
  }, [engaged, visible]);

  // Bấm/Enter: mở câu kế tiếp ngay.
  useEffect(() => {
    if (advanceKey <= 0) return;
    leftAfterShowRef.current = false;
    showNext.current();
  }, [advanceKey]);

  useEffect(() => {
    if (!visible || !message) return undefined;
    const total = message.length;
    if (reduced) {
      setTyped(total);
      return undefined;
    }

    const timer = window.setInterval(() => {
      setTyped((count) => {
        if (count >= total) {
          window.clearInterval(timer);
          return count;
        }
        const next = Math.min(total, count + HUD_TIMING.charsPerTick);
        if (next >= total) {
          window.clearInterval(timer);
        }
        return next;
      });
    }, HUD_TIMING.typeIntervalMs);
    return () => window.clearInterval(timer);
  }, [visible, message, reduced]);

  const typing = visible && typed < message.length;
  useEffect(() => onTypingChange?.(typing), [typing, onTypingChange]);

  return (
    <div className={styles.hud} data-visible={visible} role="status" aria-live="polite">
      {/* Giữ chữ để đọc tiếp sau khi rời chuột; trình đọc màn hình chỉ nhận khi đang hiện. */}
      {message ? (
        <>
          <span className={styles.prompt} aria-hidden="true">
            &gt;
          </span>
          <span className={styles.text}>
            {/* Trình đọc màn hình nhận cả câu một lần, không nhận từng ký tự. */}
            {visible ? <span className="ds-visually-hidden">{message}</span> : null}
            <span aria-hidden="true">{message.slice(0, typed)}</span>
            <span className={styles.cursor} data-typing={typing} aria-hidden="true" />
          </span>
        </>
      ) : null}
    </div>
  );
}
