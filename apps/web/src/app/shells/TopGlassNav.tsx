import { Menu } from "lucide-react";
import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { AieltsLogo } from "../../brand";
import { Button, GlassSurface, IconButton, Sheet } from "../../design-system";
import { AccountMenu, useSession } from "../../features/auth";
import styles from "./TopGlassNav.module.css";

interface NavItem {
  to: string;
  label: string;
}

/** docs/ux/sitemap.md mục Nav. Không có mục "Trang chủ": logo đảm nhiệm. */
export const LEARNER_NAV: NavItem[] = [
  { to: "/study", label: "Kế hoạch" },
  { to: "/writing", label: "Writing" },
  { to: "/speaking", label: "Speaking" },
  { to: "/vocabulary", label: "Từ vựng" },
  { to: "/reports", label: "Báo cáo" },
];

export const TEACHER_NAV: NavItem[] = [
  { to: "/teacher/approval", label: "Duyệt điểm" },
  { to: "/teacher/audit", label: "Nhật ký" },
];

export interface TopGlassNavProps {
  audience: "learner" | "teacher";
  /** immersive: nổi trên Hub · workspace: dính đầu trang. */
  placement: "floating" | "sticky";
}

export function TopGlassNav({ audience, placement }: TopGlassNavProps) {
  const session = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const items = audience === "teacher" ? TEACHER_NAV : LEARNER_NAV;
  const home = audience === "teacher" ? "/teacher" : "/";
  const navLabel = audience === "teacher" ? "Điều hướng cổng giáo viên" : "Điều hướng chính";

  const links = (onNavigate?: () => void) =>
    items.map((item) => (
      <li key={item.to}>
        <NavLink
          to={item.to}
          className={({ isActive }) => (isActive ? `${styles.link} ${styles.active}` : styles.link)}
          onClick={onNavigate}
        >
          {item.label}
        </NavLink>
      </li>
    ));

  return (
    <div className={styles.wrap} data-placement={placement}>
      <GlassSurface as="header" tier="chrome" radius="pill" padding="none" className={styles.bar}>
        <Link to={home} className={styles.logo} aria-label="AIELTS — về trang chủ">
          <AieltsLogo alt="" />
        </Link>

        <nav aria-label={navLabel} className={styles.desktopNav}>
          <ul className={styles.list}>{links()}</ul>
        </nav>

        <div className={styles.right}>
          {session.status === "guest" ? (
            <Button to="/login" size="sm">
              Đăng nhập
            </Button>
          ) : session.status === "loading" ? null : (
            <AccountMenu />
          )}
          <IconButton
            className={styles.menuButton}
            label="Mở menu điều hướng"
            icon={<Menu size={20} />}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          />
        </div>
      </GlassSurface>

      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title="Điều hướng" side="right">
        <nav aria-label={navLabel}>
          <ul className={styles.sheetList}>{links(() => setMenuOpen(false))}</ul>
        </nav>
      </Sheet>
    </div>
  );
}
