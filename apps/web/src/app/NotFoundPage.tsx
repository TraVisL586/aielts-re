import { ClayButton, GlassSurface } from "../design-system";
import styles from "./NotFoundPage.module.css";

/** Route "*": không tự chuyển sang module nào (sitemap). */
export function NotFoundPage() {
  return (
    <GlassSurface tier="panel" padding="lg" className={styles.card}>
      <h1>Không tìm thấy trang</h1>
      <p>Đường dẫn này không tồn tại hoặc đã được đổi. Bạn có thể quay về Hub để chọn phần muốn luyện.</p>
      <ClayButton to="/">Về Hub</ClayButton>
    </GlassSurface>
  );
}
