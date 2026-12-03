import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import styles from "./PageHeader.module.css";

export interface PageHeaderProps {
  /** Mục cha hoặc nhóm, ví dụ "Lộ trình học". Không dùng mã nội bộ (UC…). */
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Hành động bên phải (tối đa một ClayButton). */
  actions?: ReactNode;
  /** Hàng điều khiển đặt ngay dưới tiêu đề trong dải đầu trang (vd chuyển chế độ). */
  bottom?: ReactNode;
  back?: { to: string; label: string };
}

/** Đầu trang workspace, đặt trên dải cobalt của nền spatial. Chỉ có một h1 mỗi trang. */
export function PageHeader({ eyebrow, title, description, actions, bottom, back }: PageHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.text}>
        {back ? (
          <Link to={back.to} className={styles.back}>
            <ArrowLeft size={16} aria-hidden="true" />
            {back.label}
          </Link>
        ) : null}
        {eyebrow ? <p className={styles.eyebrow}>{eyebrow}</p> : null}
        <h1 className={styles.title}>{title}</h1>
        {description ? <p className={styles.description}>{description}</p> : null}
      </div>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
      {bottom ? <div className={styles.bottom}>{bottom}</div> : null}
    </header>
  );
}
