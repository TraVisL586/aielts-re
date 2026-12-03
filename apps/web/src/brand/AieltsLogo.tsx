import styles from "./AieltsLogo.module.css";

/** Logo AIELTS (ảnh trong suốt). Bọc trong Link ở nơi dùng; alt mô tả đích đến do Link cung cấp. */
export function AieltsLogo({ alt = "AIELTS" }: { alt?: string }) {
  // WebP 314×112 (gấp 3 lần chiều cao hiển thị); width/height giữ tỉ lệ để không nhảy bố cục khi ảnh tải xong.
  return (
    <img
      src="/assets/branding/aielts-logo.webp"
      width={314}
      height={112}
      alt={alt}
      className={styles.logo}
      draggable={false}
      decoding="async"
    />
  );
}
