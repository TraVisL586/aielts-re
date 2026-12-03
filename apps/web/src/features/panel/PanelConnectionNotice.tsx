import { Users } from "lucide-react";
import { Button, GlassSurface, StatusBadge } from "../../design-system";
import styles from "./Panel.module.css";

export interface PanelConnectionNoticeProps {
  /** Lỗi kết nối kéo dài (usePanelSession().struggling). */
  struggling: boolean;
  onRetry: () => void;
}

/**
 * Hội đồng tự kết nối và tự thử lại; người học không phải thao tác gì.
 * Chỉ hiện khi kết nối lỗi kéo dài, nói rõ bài được giữ và sẽ chấm qua hội đồng ngay khi nối lại được.
 */
export function PanelConnectionNotice({ struggling, onRetry }: PanelConnectionNoticeProps) {
  if (!struggling) return null;
  return (
    <GlassSurface
      as="section"
      tier="panel"
      padding="sm"
      radius="lg"
      className={styles.connection}
      aria-label="Kết nối hội đồng"
    >
      <Users size={18} aria-hidden="true" className={styles.connectionIcon} />
      <StatusBadge tone="warning">Đang nối lại hội đồng</StatusBadge>
      <span className={styles.muted}>
        Chưa kết nối được dịch vụ chấm. Hệ thống tự thử lại; bài của bạn vẫn được giữ và sẽ chấm qua hội đồng khi nối
        lại được.
      </span>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        Thử lại ngay
      </Button>
    </GlassSurface>
  );
}
