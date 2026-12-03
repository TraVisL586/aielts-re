import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { AieltsLogo } from "../../brand";
import { Button, GlassSurface } from "../../design-system";
import styles from "./FocusBar.module.css";

export interface FocusBarProps {
  title?: string;
  /** Không có → chỉ hiện logo (trang /login). */
  onExit?: () => void;
}

/** Thanh gọn của shell focus: Thoát (Esc) · tên phòng. Đồng hồ/EstimateNotice do module đặt trong nội dung. */
export function FocusBar({ title, onExit }: FocusBarProps) {
  return (
    <GlassSurface as="header" tier="chrome" radius="pill" padding="none" className={styles.bar}>
      {onExit ? (
        <Button variant="ghost" size="sm" onClick={onExit} iconStart={<ArrowLeft size={16} aria-hidden="true" />}>
          Thoát <kbd className={styles.kbd}>Esc</kbd>
        </Button>
      ) : (
        <Link to="/" className={styles.logo} aria-label="AIELTS — về trang chủ">
          <AieltsLogo alt="" />
        </Link>
      )}
      {title ? <p className={styles.title}>{title}</p> : null}
    </GlassSurface>
  );
}
